package com.craft.ludo.gameplay

import com.craft.ludo.identity.SessionPrincipal
import com.craft.ludo.session.SessionLifecyclePublisher
import com.craft.ludo.shared.api.DomainException
import com.craft.ludo.shared.config.AppProperties
import com.craft.ludo.shared.support.newId
import com.craft.ludo.wallet.WalletReservation
import com.craft.ludo.wallet.WalletService
import com.craft.ludo.wallet.resolveLevelPrizePool
import org.slf4j.LoggerFactory
import org.springframework.dao.OptimisticLockingFailureException
import org.springframework.data.mongodb.core.FindAndModifyOptions
import org.springframework.data.mongodb.core.ReactiveMongoTemplate
import org.springframework.data.mongodb.core.query.Criteria
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import reactor.core.publisher.Flux
import reactor.core.publisher.Mono
import reactor.core.publisher.Sinks
import reactor.util.retry.Retry
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Production public online matchmaking.
 *
 * Invariants:
 * - Bots never persist in WAITING rooms.
 * - Failed STARTING claims roll back to WAITING (humans only) — do not finish+recreate
 *   on every client poll (that caused the lobby room-code loop).
 * - Lobby join never debits; players need sufficient balance to enter WAITING.
 * - Fees are reserved only after an atomic WAITING -> STARTING claim, then
 *   persisted on the room before the match becomes ACTIVE so hung starts can refund.
 */
@Service
class OnlineMatchmakingService(
    private val roomRepository: RoomRepository,
    private val matchRepository: MatchRepository,
    private val matchService: MatchService,
    private val walletService: WalletService,
    private val sessionLifecyclePublisher: SessionLifecyclePublisher,
    private val instanceCoordinator: AppInstanceCoordinator,
    private val mongoTemplate: ReactiveMongoTemplate,
    private val clock: Clock,
    appProperties: AppProperties,
) {
    private val log = LoggerFactory.getLogger(OnlineMatchmakingService::class.java)
    private val onlineEntryFee = appProperties.gameplay.onlineEntryFee
    private val lobbyWaitMillis = appProperties.gameplay.lobbyWaitMillis
    private val onlinePvpRealPlayerThreshold = appProperties.gameplay.onlinePvpRealPlayerThreshold

    init {
        require(onlineEntryFee > 0) { "app.gameplay.online-entry-fee must be positive." }
        require(lobbyWaitMillis > 0) { "app.gameplay.lobby-wait-millis must be positive." }
        require(onlinePvpRealPlayerThreshold >= 0) {
            "app.gameplay.online-pvp-real-player-threshold cannot be negative."
        }
    }

    private data class ResolvedOnlineLevel(
        val levelId: String?,
        val levelName: String?,
        val entryFee: Long,
        val prizePool: Long? = null,
    )

    fun joinOnlineMatch(
        principal: SessionPrincipal,
        requestedMaxPlayers: Int?,
        requestedLevelId: String? = null,
    ): Mono<JoinOnlineMatchResponse> {
        val maxPlayers = normalizeOnlineMaxPlayers(requestedMaxPlayers)
        val normalizedLevelId = requestedLevelId?.trim()?.takeIf { it.isNotEmpty() }
        log.info(
            "Ludo online lobby join requested userId={} displayName={} requestedMaxPlayers={} resolvedMaxPlayers={} levelId={}",
            principal.id,
            principal.displayName,
            requestedMaxPlayers,
            maxPlayers,
            normalizedLevelId,
        )
        return resolveOnlineLevel(maxPlayers, normalizedLevelId)
            .flatMap { level ->
                walletService.requireSufficientBalance(principal.id, level.entryFee, principal.sessionToken)
                    .then(
                        instanceCoordinator.withLock("online-join", principal.id) {
                            joinUnlocked(principal, maxPlayers, level)
                        }
                            .switchIfEmpty(
                                Mono.delay(Duration.ofMillis(250))
                                    .then(joinUnlocked(principal, maxPlayers, level)),
                            ),
                    )
            }
    }

    private fun resolveOnlineLevel(
        maxPlayers: Int,
        requestedLevelId: String?,
    ): Mono<ResolvedOnlineLevel> {
        if (requestedLevelId.isNullOrBlank()) {
            return Mono.just(ResolvedOnlineLevel(levelId = null, levelName = null, entryFee = onlineEntryFee))
        }
        return walletService.resolvePlatformSettings().flatMap { settings ->
            val matched = settings.gameLevels.firstOrNull { level ->
                level.enabled &&
                    level.id.equals(requestedLevelId, ignoreCase = true) &&
                    maxPlayers in level.playerModes
            }
            if (matched == null) {
                Mono.error(
                    DomainException(
                        HttpStatus.BAD_REQUEST,
                        "Selected level is not available for $maxPlayers-player matches.",
                    ),
                )
            } else {
                Mono.just(
                    ResolvedOnlineLevel(
                        levelId = matched.id,
                        levelName = matched.name,
                        entryFee = matched.entryFee,
                        prizePool = resolveLevelPrizePool(matched, maxPlayers, settings.platformFeePerPlayer),
                    ),
                )
            }
        }
    }

    fun processDueWaitingRooms(): Mono<Void> {
        val now = Instant.now(clock)
        val currentInstanceId = instanceCoordinator.instanceId

        val dueWaiting = roomRepository.findAllByStatusOrderByCreatedAtAsc(RoomStatus.WAITING)
            .filter { room ->
                room.mode == RoomMode.ONLINE_PUBLIC &&
                    room.matchId == null &&
                    room.seats.none { it.isBot } &&
                    canProcessOnlineWaitingRoom(room, now, currentInstanceId)
            }

        val hungStarting = roomRepository.findAllByStatusOrderByCreatedAtAsc(RoomStatus.STARTING)
            .filter { room ->
                room.mode == RoomMode.ONLINE_PUBLIC &&
                    room.matchId == null &&
                    isOnlineRoomStartingStale(room, now)
            }

        // Mongo WAITING->STARTING claim is the real mutex. Skipping Redis lock avoids
        // missed bot-fills when overlapping scheduler ticks fail to acquire the lock.
        return dueWaiting
            .concatMap { room ->
                startPublicRoom(room.id)
                    .doOnSubscribe {
                        log.info(
                            "Scheduler starting due online lobby roomId={} roomCode={} deadline={} seats={}",
                            room.id,
                            room.code,
                            room.effectiveWaitingDeadlineAt(),
                            room.seats.size,
                        )
                    }
                    .doOnError { error -> logStartFailure(room, error) }
                    .onErrorResume { Mono.empty() }
                    .then()
            }
            .thenMany(
                hungStarting.concatMap { room ->
                    recoverHungStartingRoom(room)
                },
            )
            .then()
    }

    fun leaveOnlineRoom(userId: String): Mono<Void> {
        return findExistingPublicRoomForUser(userId)
            .switchIfEmpty(
                Mono.error(DomainException(HttpStatus.NOT_FOUND, "Online room not found for user.")),
            )
            .flatMap { room ->
                when {
                    room.status == RoomStatus.WAITING && room.matchId == null -> leaveLobby(room, userId)
                    room.status == RoomStatus.STARTING && room.matchId == null -> leaveLobby(room, userId)
                    room.status == RoomStatus.ACTIVE && room.matchId != null ->
                        matchService.leaveActiveMatch(room, userId)
                    else -> Mono.error(
                        DomainException(HttpStatus.CONFLICT, "Online room can no longer be left."),
                    )
                }
            }
    }

    private fun joinUnlocked(
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
    ): Mono<JoinOnlineMatchResponse> {
        return findExistingPublicRoomForUser(principal.id)
            .flatMap { room -> handleExistingRoom(room, principal, maxPlayers, level) }
            .switchIfEmpty(
                consumeRecentFailedStartRoom(principal.id)
                    .map { failedRoom ->
                        JoinOnlineMatchResponse(
                            room = failedRoom.toSummary(),
                            startFailureMessage = failedRoom.lastStartFailureMessage,
                        )
                    }
                    .switchIfEmpty(
                        findJoinablePublicRoom(principal, maxPlayers, level)
                            .flatMap { room -> joinExistingWaitingRoom(room, principal, maxPlayers, level) }
                            .switchIfEmpty(createWaitingRoom(principal, maxPlayers, level)),
                    ),
            )
    }

    private fun handleExistingRoom(
        room: RoomDocument,
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
    ): Mono<JoinOnlineMatchResponse> {
        val now = Instant.now(clock)

        if (room.status == RoomStatus.ACTIVE && room.matchId != null) {
            return respondForActiveRoom(room, principal, maxPlayers, level)
        }

        if (isStuckOnlineLobbyRoom(room, now) || isCorruptOnlineWaitingRoom(room)) {
            log.warn(
                "Abandoning stuck online lobby userId={} roomId={} roomCode={} status={} ownerInstanceId={}",
                principal.id,
                room.id,
                room.code,
                room.status,
                room.ownerInstanceId,
            )
            // Normal wait — never startImmediately here or a failing start will recreate rooms every poll.
            return finishLobbyRoom(room).then(createWaitingRoom(principal, maxPlayers, level, startImmediately = false))
        }

        if (room.status == RoomStatus.STARTING && room.matchId == null) {
            return Mono.just(JoinOnlineMatchResponse(room = room.toSummary()))
        }

        if (room.status == RoomStatus.WAITING && room.matchId == null) {
            val matchesRequestedBucket =
                room.maxPlayers == maxPlayers &&
                    room.entryFee == level.entryFee &&
                    room.levelId == level.levelId
            if (!matchesRequestedBucket) {
                return leaveLobby(room, principal.id)
                    .then(
                        findJoinablePublicRoom(principal, maxPlayers, level)
                            .flatMap { target -> joinExistingWaitingRoom(target, principal, maxPlayers, level) }
                            .switchIfEmpty(createWaitingRoom(principal, maxPlayers, level)),
                    )
            }

            val hydrated = hydrateDeadlineIfNeeded(room, now)
            return hydrated.flatMap { waitingRoom ->
                if (shouldStartOnlineWaitingRoom(waitingRoom, Instant.now(clock))) {
                    startPublicRoom(waitingRoom.id)
                        .flatMap { started -> toJoinResponse(started, principal, maxPlayers, level) }
                        .switchIfEmpty(
                            Mono.defer {
                                // Peer may hold the claim, or start rolled back to WAITING.
                                // Never spawn a replacement room on empty — that is the lobby loop.
                                respondWithCurrentLobby(principal, maxPlayers, level)
                            },
                        )
                        .onErrorResume { error ->
                            logStartFailure(waitingRoom, error)
                            respondWithCurrentLobby(principal, maxPlayers, level, unwrapFailureMessage(error))
                        }
                } else {
                    Mono.just(
                        JoinOnlineMatchResponse(
                            room = waitingRoom.toSummary(),
                            startFailureMessage = waitingRoom.lastStartFailureMessage,
                        ),
                    )
                }
            }
        }

        return finishLobbyRoom(room).then(createWaitingRoom(principal, maxPlayers, level, startImmediately = false))
    }

    /**
     * After a failed/empty start, keep the player on their existing lobby seat when possible.
     * Creating a brand-new room on every poll is what causes the "new room every 2s" loop.
     */
    private fun respondWithCurrentLobby(
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
        startFailureMessage: String? = null,
    ): Mono<JoinOnlineMatchResponse> {
        return findExistingPublicRoomForUser(principal.id)
            .map { current ->
                JoinOnlineMatchResponse(
                    room = current.toSummary(),
                    startFailureMessage = startFailureMessage ?: current.lastStartFailureMessage,
                )
            }
            .switchIfEmpty(
                consumeRecentFailedStartRoom(principal.id)
                    .map { failedRoom ->
                        JoinOnlineMatchResponse(
                            room = failedRoom.toSummary(),
                            startFailureMessage = startFailureMessage ?: failedRoom.lastStartFailureMessage,
                        )
                    }
                    .switchIfEmpty(
                        if (!startFailureMessage.isNullOrBlank()) {
                            Mono.error(
                                DomainException(HttpStatus.BAD_GATEWAY, startFailureMessage),
                            )
                        } else {
                            createWaitingRoom(principal, maxPlayers, level, startImmediately = false)
                        },
                    ),
            )
    }

    private fun hydrateDeadlineIfNeeded(room: RoomDocument, now: Instant): Mono<RoomDocument> {
        if (room.effectiveWaitingDeadlineAt() != null) {
            // Keep legacy + owned fields in sync so every deployed reader sees the same due time.
            if (room.waitingDeadlineAt == null || room.ownedWaitingDeadlineAt == null) {
                val deadline = room.effectiveWaitingDeadlineAt()!!
                return roomRepository.save(
                    room.copy(
                        waitingDeadlineAt = deadline,
                        ownedWaitingDeadlineAt = deadline,
                        updatedAt = now,
                    ),
                )
                    .onErrorResume(OptimisticLockingFailureException::class.java) {
                        roomRepository.findById(room.id).defaultIfEmpty(room)
                    }
            }
            return Mono.just(room)
        }
        // Missing deadline means the room should start ASAP (e.g. rolled back from STARTING).
        return roomRepository.save(
            room.copy(
                ownedWaitingDeadlineAt = now,
                waitingDeadlineAt = now,
                ownerInstanceId = room.ownerInstanceId ?: instanceCoordinator.instanceId,
                updatedAt = now,
            ),
        )
            .onErrorResume(OptimisticLockingFailureException::class.java) {
                roomRepository.findById(room.id).defaultIfEmpty(room)
            }
    }

    private fun joinExistingWaitingRoom(
        room: RoomDocument,
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
    ): Mono<JoinOnlineMatchResponse> {
        rejectSameSourceRealPlayer(room.seats, principal, room.id, room.code)

        val now = Instant.now(clock)
        val updatedSeats = normalizeSeatColors(
            room.seats + RoomSeat(
                userId = principal.id,
                displayName = principal.displayName,
                color = "",
                isBot = false,
                joinedAt = now,
                ipAddress = principal.ipAddress,
                operatorUserId = principal.operatorUserId,
                operatorId = principal.operatorId,
                sessionToken = principal.sessionToken,
            ),
        )

        return roomRepository.save(
            room.copy(
                seats = updatedSeats,
                updatedAt = now,
            ),
        )
            .doOnNext { saved ->
                log.info(
                    "Ludo online lobby joined roomId={} roomCode={} userId={} realSeats={} maxPlayers={} levelId={} entryFee={}",
                    saved.id,
                    saved.code,
                    principal.id,
                    countRealSeats(saved),
                    saved.maxPlayers,
                    saved.levelId,
                    saved.entryFee,
                )
            }
            .flatMap { saved ->
                if (shouldStartOnlineWaitingRoom(saved, Instant.now(clock))) {
                    startPublicRoom(saved.id)
                        .flatMap { started -> toJoinResponse(started, principal, maxPlayers, level) }
                        .switchIfEmpty(respondWithCurrentLobby(principal, maxPlayers, level))
                        .onErrorResume { error ->
                            logStartFailure(saved, error)
                            respondWithCurrentLobby(principal, maxPlayers, level, unwrapFailureMessage(error))
                        }
                } else {
                    Mono.just(JoinOnlineMatchResponse(room = saved.toSummary()))
                }
            }
            .onErrorResume(OptimisticLockingFailureException::class.java) {
                respondWithCurrentLobby(principal, maxPlayers, level)
            }
    }

    private fun createWaitingRoom(
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
        startImmediately: Boolean = false,
    ): Mono<JoinOnlineMatchResponse> {
        val now = Instant.now(clock)
        val deadline = if (startImmediately) now else now.plusMillis(lobbyWaitMillis)
        val room = RoomDocument(
            mode = RoomMode.ONLINE_PUBLIC,
            status = RoomStatus.WAITING,
            maxPlayers = maxPlayers,
            entryFee = level.entryFee,
            levelId = level.levelId,
            levelName = level.levelName,
            prizePool = level.prizePool,
            ownerInstanceId = instanceCoordinator.instanceId,
            createdAt = now,
            updatedAt = now,
            // Dual-write so legacy and current readers agree on the due time.
            waitingDeadlineAt = deadline,
            ownedWaitingDeadlineAt = deadline,
            seats = normalizeSeatColors(
                listOf(
                    RoomSeat(
                        userId = principal.id,
                        displayName = principal.displayName,
                        color = "",
                        isBot = false,
                        joinedAt = now,
                        ipAddress = principal.ipAddress,
                        operatorUserId = principal.operatorUserId,
                        operatorId = principal.operatorId,
                        sessionToken = principal.sessionToken,
                    ),
                ),
            ),
        )

        return roomRepository.save(room)
            .doOnNext { saved ->
                log.info(
                    "Ludo online lobby created roomId={} roomCode={} userId={} maxPlayers={} entryFee={} levelId={} waitingDeadlineAt={} startImmediately={}",
                    saved.id,
                    saved.code,
                    principal.id,
                    saved.maxPlayers,
                    saved.entryFee,
                    saved.levelId,
                    saved.effectiveWaitingDeadlineAt(),
                    startImmediately,
                )
            }
            .flatMap { saved ->
                if (!startImmediately && !shouldStartOnlineWaitingRoom(saved, Instant.now(clock))) {
                    return@flatMap Mono.just(JoinOnlineMatchResponse(room = saved.toSummary()))
                }
                startPublicRoom(saved.id)
                    .flatMap { started -> toJoinResponse(started, principal, maxPlayers, level) }
                    .switchIfEmpty(respondWithCurrentLobby(principal, maxPlayers, level))
                    .onErrorResume { error ->
                        logStartFailure(saved, error)
                        // Prefer the rolled-back WAITING seat over a stale pre-start summary.
                        respondWithCurrentLobby(principal, maxPlayers, level, unwrapFailureMessage(error))
                    }
            }
    }

    /**
     * Atomic WAITING -> STARTING claim with bots, then fees, then match.
     * Fee/match failures roll back to WAITING (no bots) so the same lobby can retry
     * instead of finishing and spawning a new room on every client poll.
     */
    fun startPublicRoom(roomId: String): Mono<RoomDocument> {
        return roomRepository.findById(roomId)
            .flatMap { room ->
                val now = Instant.now(clock)
                when {
                    room.matchId != null || room.status == RoomStatus.ACTIVE -> Mono.just(room)
                    room.status == RoomStatus.STARTING -> {
                        if (isOnlineRoomStartingStale(room, now)) {
                            finishLobbyRoom(room).then(Mono.empty())
                        } else {
                            Mono.just(room)
                        }
                    }
                    room.status != RoomStatus.WAITING -> Mono.just(room)
                    room.seats.any { it.isBot } -> {
                        // Corrupt legacy state — finish instead of healing into WAITING+bots cycles.
                        finishLobbyRoom(room).then(Mono.empty())
                    }
                    room.walletReservations.any { !it.synthetic } -> {
                        // Never start a fresh debit round over un-refunded reservations.
                        finishLobbyRoom(
                            room,
                            failureMessage = room.lastStartFailureMessage ?: "Previous entry fee reservation did not finish cleanly. Please try again.",
                        ).then(Mono.empty())
                    }
                    isOnlineRoomStartBackoffActive(room, now) -> Mono.just(room)
                    else -> claimAndStart(room, now)
                }
            }
    }

    private fun claimAndStart(room: RoomDocument, now: Instant): Mono<RoomDocument> {
        val humans = randomizeSeatColors(room.seats.filter { !it.isBot && !it.isAbandoned })
        if (humans.isEmpty()) {
            return roomRepository.delete(room).then(Mono.empty())
        }

        val seatsToStart = padWithBots(humans, room.maxPlayers, now)
        val startAttemptId = newId("roomstart")
        val providerRoundId = room.providerRoundId ?: newId("match")
        val prepared = room.copy(
            seats = seatsToStart,
            status = RoomStatus.STARTING,
            startAttemptId = startAttemptId,
            providerRoundId = providerRoundId,
            ownerInstanceId = instanceCoordinator.instanceId,
            updatedAt = now,
            waitingDeadlineAt = null,
            ownedWaitingDeadlineAt = null,
            startRetryAt = null,
            walletReservations = emptyList(),
        )

        log.info(
            "Ludo online room start requested roomId={} roomCode={} realSeats={} maxPlayers={} entryFee={}",
            room.id,
            room.code,
            humans.size,
            room.maxPlayers,
            room.entryFee,
        )

        return claimWaitingToStarting(prepared)
            .flatMap { claimed ->
                if (claimed.startAttemptId != startAttemptId) {
                    val claimNow = Instant.now(clock)
                    return@flatMap when {
                        claimed.status == RoomStatus.ACTIVE && claimed.matchId != null ->
                            Mono.just(claimed)
                        claimed.status == RoomStatus.STARTING &&
                            claimed.startAttemptId != null &&
                            !isOnlineRoomStartingStale(claimed, claimNow) -> {
                            log.info(
                                "Ludo online room start claim held by peer roomId={} roomCode={} startAttemptId={}",
                                claimed.id,
                                claimed.code,
                                claimed.startAttemptId,
                            )
                            Mono.just(claimed)
                        }
                        claimed.status == RoomStatus.STARTING &&
                            isOnlineRoomStartingStale(claimed, claimNow) -> {
                            finishLobbyRoom(claimed).then(Mono.empty())
                        }
                        claimed.status == RoomStatus.WAITING && claimed.matchId == null -> {
                            // Another instance either rolled back or reset; do not bypass backoff by retrying immediately.
                            Mono.just(claimed)
                        }
                        else -> Mono.just(claimed)
                    }
                }

                detachStartExecution(continueAfterClaim(claimed, humans))
            }
    }

    /**
     * Keep an already-claimed start (debits, match creation, and refunds) running to completion
     * even if the triggering HTTP request disconnects or is cancelled by the client.
     */
    private fun detachStartExecution(execution: Mono<RoomDocument>): Mono<RoomDocument> {
        val sink = Sinks.one<RoomDocument>()
        val completed = AtomicBoolean(false)
        execution.subscribe(
            { result ->
                completed.set(true)
                sink.tryEmitValue(result)
            },
            { error ->
                completed.set(true)
                sink.tryEmitError(error)
            },
            {
                if (completed.compareAndSet(false, true)) {
                    sink.tryEmitEmpty()
                }
            },
        )
        return sink.asMono()
    }

    private fun continueAfterClaim(
        claimed: RoomDocument,
        humans: List<RoomSeat>,
    ): Mono<RoomDocument> {
        log.info(
            "Ludo online room start claimed roomId={} roomCode={} startAttemptId={} seats={} botSeats={}",
            claimed.id,
            claimed.code,
            claimed.startAttemptId,
            claimed.seats.size,
            claimed.seats.count { it.isBot },
        )

        val matchId = claimed.providerRoundId ?: newId("match")
        val sessionTokens = humanSessionTokens(claimed)

        // Soft re-check before debit so a player who emptied their wallet while waiting
        // is not charged mid-start and left stuck in STARTING.
        return sessionLifecyclePublisher.publishMatchLifecycleBeforeStart(
            matchId = matchId,
            roomId = claimed.id,
            roomCode = claimed.code,
            entryFee = claimed.entryFee,
            sessionTokens = sessionTokens,
        ).then(
            Flux.fromIterable(humans)
                .concatMap { seat ->
                    walletService.requireSufficientBalance(seat.userId, claimed.entryFee, seat.sessionToken)
                }
                .then(
                    reserveEntryFeesForSeats(
                        realSeats = humans,
                        roomId = claimed.id,
                        matchId = matchId,
                        amount = claimed.entryFee,
                        startAttemptId = claimed.startAttemptId,
                    ),
                ),
        )
            .flatMap { humanReservations ->
                val botReservations = syntheticBotFees(
                    claimed.seats.filter { it.isBot },
                    claimed.entryFee,
                )
                val allReservations = humanReservations + botReservations
                val now = Instant.now(clock)
                val claimedWithFees = claimed.copy(
                    walletReservations = allReservations,
                    updatedAt = now,
                )
                // Persist fees on the STARTING room before match creation so hung-start
                // recovery can refund if createStartedMatch never completes. Guarded by
                // startAttemptId so unrelated version bumps don't abort paid debits.
                persistStartingReservations(claimed, allReservations, now)
                    .flatMap { roomWithFees ->
                        matchService.createStartedMatch(roomWithFees, matchId)
                            .then(roomRepository.findById(roomWithFees.id))
                    }
                    .onErrorResume { error ->
                        logStartFailure(claimedWithFees, error)
                        val cause = unwrapStartFailureCause(error)
                        rollbackStartingRoomToWaiting(claimedWithFees, failure = cause)
                            .onErrorResume { rollbackError ->
                                logStartFailure(claimedWithFees, rollbackError)
                                Mono.empty()
                            }
                            .then(Mono.error(HandledStartFailureException(cause)))
                    }
            }
            .onErrorResume { error ->
                if (error is HandledStartFailureException) {
                    return@onErrorResume Mono.error(error.cause ?: error)
                }
                val unrefunded = (error as? PartialReservationFailureException)?.unrefundedReservations.orEmpty()
                val cause = unwrapStartFailureCause(error)
                logStartFailure(claimed, cause)
                rollbackStartingRoomToWaiting(
                    claimed.copy(walletReservations = unrefunded),
                    failure = cause,
                )
                    .onErrorResume { rollbackError ->
                        logStartFailure(claimed, rollbackError)
                        Mono.empty()
                    }
                    .then(Mono.error(cause))
            }
    }

    private fun persistStartingReservations(
        claimed: RoomDocument,
        reservations: List<WalletReservation>,
        now: Instant,
    ): Mono<RoomDocument> {
        val criteria = Criteria.where("id").`is`(claimed.id)
            .and("status").`is`(RoomStatus.STARTING)
            .and("matchId").`is`(null)
        if (claimed.startAttemptId != null) {
            criteria.and("startAttemptId").`is`(claimed.startAttemptId)
        }
        val update = Update()
            .set("walletReservations", reservations)
            .set("updatedAt", now)
        if (claimed.version != null) {
            update.inc("version", 1L)
        }

        return mongoTemplate.findAndModify(
            Query.query(criteria),
            update,
            FindAndModifyOptions.options().returnNew(true),
            RoomDocument::class.java,
        )
            .switchIfEmpty(
                Mono.error(
                    DomainException(
                        HttpStatus.CONFLICT,
                        "Lobby state changed while reserving entry fees.",
                    ),
                ),
            )
    }

    /**
     * Undo a failed STARTING claim: refund any real fees, strip bots, and either
     * back off briefly for a single transient retry or close the room with a failure message.
     */
    private fun rollbackStartingRoomToWaiting(
        room: RoomDocument,
        retryDelayMillis: Long = 5_000L,
        failure: Throwable? = null,
    ): Mono<RoomDocument> {
        val now = Instant.now(clock)
        val humans = normalizeSeatColors(room.seats.filter { seat -> !seat.isBot && !seat.isAbandoned })
        if (humans.isEmpty()) {
            return finishLobbyRoom(room)
        }

        val realReservations = room.walletReservations.filter { reservation -> !reservation.synthetic }
        val nextFailureCount = room.startFailureCount + 1
        val failureMessage = failure?.let(::unwrapFailureMessage) ?: "Unable to start match. Any deducted entry fee has been refunded."

        log.warn(
            "Rolling STARTING lobby back roomId={} roomCode={} startAttemptId={} humans={} reservations={} failureCount={} retryable={}",
            room.id,
            room.code,
            room.startAttemptId,
            humans.size,
            realReservations.size,
            nextFailureCount,
            isRetryableStartFailure(failure),
        )

        return refundReservationsTrackingFailures(realReservations, room.id)
            .flatMap { refundResult ->
                val unrefunded = refundResult.unrefunded
                val shouldClose =
                    unrefunded.isNotEmpty() ||
                        !isRetryableStartFailure(failure) ||
                        room.startFailureCount >= MAX_ONLINE_ROOM_START_RETRIES

                if (shouldClose) {
                    if (unrefunded.isNotEmpty()) {
                        log.error(
                            "Failed to refund {} entry fee reservation(s) while closing roomId={} roomCode={}; retaining unrefunded records",
                            unrefunded.size,
                            room.id,
                            room.code,
                        )
                    }
                    persistRolledBackRoom(room) { current ->
                        current.copy(
                            seats = normalizeSeatColors(current.seats.filter { seat -> !seat.isBot && !seat.isAbandoned })
                                .ifEmpty { humans },
                            status = RoomStatus.FINISHED,
                            startAttemptId = null,
                            providerRoundId = null,
                            matchId = null,
                            walletReservations = unrefunded,
                            waitingDeadlineAt = null,
                            ownedWaitingDeadlineAt = null,
                            startRetryAt = null,
                            startFailureCount = maxOf(current.startFailureCount, nextFailureCount),
                            lastStartFailureMessage = failureMessage,
                            ownerInstanceId = instanceCoordinator.instanceId,
                            updatedAt = now,
                        )
                    }
                } else {
                    val retryAt = now.plusMillis(retryDelayMillis.coerceAtLeast(3_000L))
                    persistRolledBackRoom(room) { current ->
                        current.copy(
                            seats = normalizeSeatColors(current.seats.filter { seat -> !seat.isBot && !seat.isAbandoned })
                                .ifEmpty { humans },
                            status = RoomStatus.WAITING,
                            startAttemptId = null,
                            providerRoundId = null,
                            matchId = null,
                            walletReservations = emptyList(),
                            waitingDeadlineAt = retryAt,
                            ownedWaitingDeadlineAt = retryAt,
                            startRetryAt = retryAt,
                            startFailureCount = maxOf(current.startFailureCount, nextFailureCount),
                            lastStartFailureMessage = null,
                            ownerInstanceId = instanceCoordinator.instanceId,
                            updatedAt = now,
                        )
                    }
                }
            }
    }

    private fun persistRolledBackRoom(
        expected: RoomDocument,
        transform: (RoomDocument) -> RoomDocument,
    ): Mono<RoomDocument> {
        return Mono.defer {
            roomRepository.findById(expected.id)
                .flatMap { current ->
                    when {
                        current.status == RoomStatus.ACTIVE && current.matchId != null -> Mono.just(current)
                        current.status == RoomStatus.FINISHED -> Mono.just(current)
                        expected.startAttemptId != null &&
                            current.startAttemptId != null &&
                            current.startAttemptId != expected.startAttemptId -> Mono.just(current)
                        else -> roomRepository.save(transform(current))
                    }
                }
                .switchIfEmpty(Mono.just(expected))
        }.retryWhen(
            Retry.max(2)
                .filter { it is OptimisticLockingFailureException },
        )
    }

    private fun claimWaitingToStarting(prepared: RoomDocument): Mono<RoomDocument> {
        val criteria = Criteria.where("id").`is`(prepared.id)
            .and("status").`is`(RoomStatus.WAITING)
            .and("matchId").`is`(null)
            .andOperator(
                Criteria().orOperator(
                    Criteria.where("walletReservations").size(0),
                    Criteria.where("walletReservations").exists(false),
                ),
                Criteria().orOperator(
                    Criteria.where("startRetryAt").`is`(null),
                    Criteria.where("startRetryAt").lte(prepared.updatedAt),
                ),
            )
        val update = Update()
            .set("status", RoomStatus.STARTING)
            .set("startAttemptId", prepared.startAttemptId)
            .set("providerRoundId", prepared.providerRoundId)
            .set("ownerInstanceId", prepared.ownerInstanceId)
            .set("seats", prepared.seats)
            .set("walletReservations", emptyList<WalletReservation>())
            .set("updatedAt", prepared.updatedAt)
            .set("waitingDeadlineAt", null)
            .set("ownedWaitingDeadlineAt", null)
            .set("startRetryAt", null)
        if (prepared.version != null) {
            update.inc("version", 1L)
        }

        return mongoTemplate.findAndModify(
            Query.query(criteria),
            update,
            FindAndModifyOptions.options().returnNew(true),
            RoomDocument::class.java,
        )
            .switchIfEmpty(roomRepository.findById(prepared.id))
    }

    private fun padWithBots(humans: List<RoomSeat>, maxPlayers: Int, now: Instant): List<RoomSeat> {
        val seats = humans.toMutableList()
        val remainingColors = if (maxPlayers == 2 && humans.size == 1) {
            listOf(diagonalOppositeColor(humans.first().color))
        } else {
            playerColors
                .filterNot { color -> humans.any { seat -> seat.color == color } }
                .shuffled()
        }
        while (seats.size < maxPlayers) {
            val color = remainingColors[seats.size - humans.size]
            val usedNames = seats.map { seat -> seat.displayName }
            seats.add(
                RoomSeat(
                    userId = newId("bot"),
                    displayName = botDisplayName(usedNames),
                    color = color,
                    isBot = true,
                    joinedAt = now,
                ),
            )
        }
        return seats
    }

    private fun toJoinResponse(
        room: RoomDocument,
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
    ): Mono<JoinOnlineMatchResponse> {
        if (room.status == RoomStatus.ACTIVE && room.matchId != null) {
            return respondForActiveRoom(room, principal, maxPlayers, level)
        }
        if (room.status == RoomStatus.FINISHED && !room.lastStartFailureMessage.isNullOrBlank()) {
            return markUserSeatConsumedInFinishedRoom(room, principal.id)
                .map { updatedRoom ->
                    JoinOnlineMatchResponse(
                        room = updatedRoom.toSummary(),
                        startFailureMessage = updatedRoom.lastStartFailureMessage,
                    )
                }
        }
        if (room.status == RoomStatus.FINISHED || room.matchId == null && room.status != RoomStatus.STARTING &&
            room.status != RoomStatus.WAITING
        ) {
            return createWaitingRoom(principal, maxPlayers, level)
        }
        return Mono.just(
            JoinOnlineMatchResponse(
                room = room.toSummary(),
                startFailureMessage = room.lastStartFailureMessage,
            ),
        )
    }

    private fun respondForActiveRoom(
        room: RoomDocument,
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
    ): Mono<JoinOnlineMatchResponse> {
        val matchId = room.matchId ?: return finishLobbyRoom(room).then(createWaitingRoom(principal, maxPlayers, level))

        return matchRepository.findById(matchId)
            .flatMap { match ->
                val userStillActive = match.players.any { player ->
                    player.userId == principal.id && !player.isBot && !player.isEffectivelyAbandoned()
                }

                when {
                    match.status == MatchStatus.FINISHED || match.phase == MatchPhase.FINISHED -> {
                        settleAndMarkRoomFinished(room, match)
                            .then(createWaitingRoom(principal, maxPlayers, level))
                    }
                    !userStillActive -> {
                        releaseAbandonedUserFromActiveRoom(room, match, principal.id)
                            .then(createWaitingRoom(principal, maxPlayers, level))
                    }
                    else -> Mono.just(
                        JoinOnlineMatchResponse(
                            room = room.toSummary(),
                            match = match.toSnapshot(),
                            websocketPath = "/ws/matches/${match.id}?sessionToken=${principal.sessionToken}",
                        ),
                    )
                }
            }
            .switchIfEmpty(
                Mono.defer {
                    log.warn(
                        "Active online room missing match doc; finishing roomId={} roomCode={} matchId={}",
                        room.id,
                        room.code,
                        matchId,
                    )
                    finishLobbyRoom(room).then(createWaitingRoom(principal, maxPlayers, level))
                },
            )
    }

    private fun findExistingPublicRoomForUser(userId: String): Mono<RoomDocument> {
        val query = Query.query(
            Criteria.where("mode").`is`(RoomMode.ONLINE_PUBLIC)
                .and("status").`in`(RoomStatus.WAITING, RoomStatus.STARTING, RoomStatus.ACTIVE)
                .and("seats").elemMatch(
                    Criteria.where("userId").`is`(userId)
                        .and("isAbandoned").ne(true)
                        .and("isBot").ne(true),
                ),
        )
        return mongoTemplate.findOne(query, RoomDocument::class.java)
    }

    private fun findJoinablePublicRoom(
        principal: SessionPrincipal,
        maxPlayers: Int,
        level: ResolvedOnlineLevel,
    ): Mono<RoomDocument> {
        val now = Instant.now(clock)
        return roomRepository.findAllByStatusOrderByCreatedAtAsc(RoomStatus.WAITING)
            .filter { room ->
                room.mode == RoomMode.ONLINE_PUBLIC &&
                    room.matchId == null &&
                    room.maxPlayers == maxPlayers &&
                    room.entryFee == level.entryFee &&
                    room.levelId == level.levelId &&
                    room.seats.size < room.maxPlayers &&
                    room.seats.none { it.userId == principal.id } &&
                    room.seats.none { it.isBot } &&
                    !hasSameSourceRealPlayer(room.seats, principal) &&
                    (
                        room.ownerInstanceId.isNullOrBlank() ||
                            room.ownerInstanceId == instanceCoordinator.instanceId
                        ) &&
                    (room.effectiveWaitingDeadlineAt() == null || now.isBefore(room.effectiveWaitingDeadlineAt()))
            }
            .collectList()
            .flatMapMany { candidates ->
                val waitingRealPlayerCount = candidates.sumOf { countRealSeats(it) }
                if (
                    !allowsPublicPvpMatchmaking(
                        waitingRealPlayerCount = waitingRealPlayerCount,
                        threshold = onlinePvpRealPlayerThreshold,
                    )
                ) {
                    Flux.empty()
                } else {
                    Flux.fromIterable(candidates)
                }
            }
            .next()
    }

    private fun leaveLobby(room: RoomDocument, userId: String): Mono<Void> {
        val now = Instant.now(clock)
        val remaining = room.seats.filter { it.userId != userId && !it.isBot }
        val wasStarting = room.status == RoomStatus.STARTING
        val realReservations = room.walletReservations.filter { reservation -> !reservation.synthetic }
        // If fees were already taken during STARTING but the match never went ACTIVE, refund.
        val refundBeforeLeave =
            if (wasStarting && realReservations.isNotEmpty() && room.matchId == null) {
                refundReservations(realReservations, room.id)
            } else {
                Mono.empty()
            }

        return refundBeforeLeave.then(
            if (remaining.isEmpty()) {
                roomRepository.delete(room).then()
            } else {
                val existingDeadline = room.effectiveWaitingDeadlineAt()
                // STARTING claims clear the deadline; restore an immediate due so remaining
                // players still get a bot-filled match instead of waiting another full lobby.
                val nextDeadline = when {
                    wasStarting || existingDeadline == null -> now
                    else -> existingDeadline
                }
                roomRepository.save(
                    room.copy(
                        seats = normalizeSeatColors(remaining),
                        status = RoomStatus.WAITING,
                        startAttemptId = null,
                        // Strip any accidental bots when leaving a STARTING claim.
                        walletReservations = emptyList(),
                        waitingDeadlineAt = nextDeadline,
                        ownedWaitingDeadlineAt = nextDeadline,
                        updatedAt = now,
                    ),
                ).then()
            },
        )
    }

    /**
     * Recover a hung STARTING room so the match can still start with bots.
     * Rooms with real wallet debits are refunded then finished (never leave players charged
     * without an ACTIVE match). Hung claims with no real reservations roll back to WAITING
     * and retry start immediately.
     */
    private fun recoverHungStartingRoom(room: RoomDocument): Mono<Void> {
        val now = Instant.now(clock)
        val humans = room.seats.filter { !it.isBot && !it.isAbandoned }
        if (humans.isEmpty()) {
            return roomRepository.delete(room).then()
        }

        val realReservations = room.walletReservations.filter { reservation -> !reservation.synthetic }
        if (realReservations.isNotEmpty()) {
            log.warn(
                "Refunding and finishing hung online STARTING room with reservations roomId={} roomCode={} startAttemptId={} reservations={}",
                room.id,
                room.code,
                room.startAttemptId,
                realReservations.size,
            )
            return finishLobbyRoom(
                room,
                failureMessage = "Match start timed out. Any deducted entry fee has been refunded.",
            ).then()
        }

        if (room.startFailureCount >= MAX_ONLINE_ROOM_START_RETRIES) {
            log.warn(
                "Closing hung online STARTING room after retry limit roomId={} roomCode={} startAttemptId={} failureCount={}",
                room.id,
                room.code,
                room.startAttemptId,
                room.startFailureCount,
            )
            return finishLobbyRoom(
                room,
                failureMessage = room.lastStartFailureMessage ?: "Unable to start match. Please try again.",
            ).then()
        }

        log.warn(
            "Retrying hung online STARTING room with bot fill roomId={} roomCode={} startAttemptId={}",
            room.id,
            room.code,
            room.startAttemptId,
        )

        val retryAt = now.plusMillis(3_000L)
        return roomRepository.save(
            room.copy(
                seats = normalizeSeatColors(humans),
                status = RoomStatus.WAITING,
                startAttemptId = null,
                providerRoundId = null,
                walletReservations = emptyList(),
                waitingDeadlineAt = retryAt,
                ownedWaitingDeadlineAt = retryAt,
                startRetryAt = retryAt,
                startFailureCount = room.startFailureCount + 1,
                ownerInstanceId = instanceCoordinator.instanceId,
                updatedAt = now,
            ),
        ).then()
    }

    private fun finishLobbyRoom(
        room: RoomDocument,
        failureMessage: String? = room.lastStartFailureMessage,
    ): Mono<RoomDocument> {
        if (room.status == RoomStatus.FINISHED) {
            return Mono.just(room)
        }
        if (room.matchId != null && room.status == RoomStatus.ACTIVE) {
            return Mono.just(room)
        }
        val realReservations = room.walletReservations.filter { reservation -> !reservation.synthetic }
        return refundReservationsTrackingFailures(realReservations, room.id)
            .flatMap { refundResult ->
                if (refundResult.unrefunded.isNotEmpty()) {
                    log.error(
                        "Failed to refund {} reservation(s) while finishing roomId={} roomCode={}; retaining unrefunded records",
                        refundResult.unrefunded.size,
                        room.id,
                        room.code,
                    )
                }
                roomRepository.save(
                    room.copy(
                        status = RoomStatus.FINISHED,
                        startAttemptId = null,
                        providerRoundId = null,
                        seats = normalizeSeatColors(room.seats.filter { !it.isBot && !it.isAbandoned }),
                        walletReservations = refundResult.unrefunded,
                        startRetryAt = null,
                        lastStartFailureMessage = failureMessage ?: room.lastStartFailureMessage,
                        updatedAt = Instant.now(clock),
                    ),
                )
            }
    }

    private fun settleAndMarkRoomFinished(room: RoomDocument, match: MatchDocument): Mono<RoomDocument> {
        log.info(
            "Ludo online room settlement requested roomId={} roomCode={} matchId={} winnerUserId={} roomStatus={}",
            room.id,
            room.code,
            match.id,
            match.winnerUserId,
            room.status,
        )

        val settlement = if (room.status == RoomStatus.FINISHED) {
            Mono.empty()
        } else {
            match.winnerUserId
                ?.let { winnerUserId ->
                    walletService.payoutWinner(
                        matchId = match.id,
                        winnerUserId = winnerUserId,
                        reservations = room.walletReservations,
                        roomId = room.id,
                        prizePoolOverride = room.prizePool,
                    )
                }
                ?: Mono.empty()
        }

        return settlement
            .onErrorResume { error ->
                log.error(
                    "Ludo winner payout failed; room will finish without a payout ledger row " +
                        "roomId={} roomCode={} matchId={} winnerUserId={} reservations={} reason={}",
                    room.id,
                    room.code,
                    match.id,
                    match.winnerUserId,
                    room.walletReservations.size,
                    error.message ?: error.javaClass.simpleName,
                    error,
                )
                Mono.empty()
            }
            .then(sessionLifecyclePublisher.publishRoundFinishedForRoom(room, match))
            .then(
                if (room.status == RoomStatus.FINISHED) {
                    Mono.just(room)
                } else {
                    roomRepository.save(
                        room.copy(
                            status = RoomStatus.FINISHED,
                            startAttemptId = null,
                            updatedAt = Instant.now(clock),
                        ),
                    )
                },
            )
    }

    private fun releaseAbandonedUserFromActiveRoom(
        room: RoomDocument,
        match: MatchDocument,
        userId: String,
    ): Mono<RoomDocument> {
        val now = Instant.now(clock)
        val abandonedId = newId("abandoned")
        val updatedSeats = room.seats.map { seat ->
            if (seat.userId == userId && !seat.isBot && !seat.isAbandoned) {
                seat.copy(userId = abandonedId, isAbandoned = true, joinedAt = now)
            } else {
                seat
            }
        }
        val shouldFinishRoom = match.players.size == 2

        return roomRepository.save(
            room.copy(
                seats = updatedSeats,
                status = if (shouldFinishRoom) RoomStatus.FINISHED else room.status,
                updatedAt = now,
            ),
        ).flatMap { savedRoom ->
            if (!shouldFinishRoom) {
                return@flatMap Mono.just(savedRoom)
            }
            if (match.status == MatchStatus.FINISHED || match.phase == MatchPhase.FINISHED) {
                return@flatMap settleAndMarkRoomFinished(savedRoom, match)
            }

            val winner = match.players.firstOrNull { player ->
                player.userId != userId && !player.isEffectivelyAbandoned()
            }
            val finishedMatch = match.copy(
                status = MatchStatus.FINISHED,
                phase = MatchPhase.FINISHED,
                players = match.players.map { player ->
                    if (player.userId == userId && !player.isBot && !player.isEffectivelyAbandoned()) {
                        player.asAbandoned(abandonedId)
                    } else {
                        player
                    }
                },
                winnerUserId = winner?.userId ?: match.winnerUserId,
                winnerDisplayName = winner?.displayName ?: match.winnerDisplayName,
                selectableTokenIndexes = emptyList(),
                pendingNextPlayerIndex = null,
                phaseDeadlineAt = null,
                turnDeadlineAt = null,
                updatedAt = now,
                sequence = match.sequence + 1,
            ).withFinishedBoard(WinnerReason.FORFEIT)
            matchRepository.save(finishedMatch)
                .flatMap { savedMatch -> settleAndMarkRoomFinished(savedRoom, savedMatch) }
        }
    }

    private class HandledStartFailureException(cause: Throwable) : RuntimeException(cause.message, cause)

    private class PartialReservationFailureException(
        val unrefundedReservations: List<WalletReservation>,
        cause: Throwable,
    ) : RuntimeException(cause.message, cause)

    private data class RefundBatchResult(
        val refunded: List<WalletReservation>,
        val unrefunded: List<WalletReservation>,
    )

    private fun reserveEntryFeesForSeats(
        realSeats: List<RoomSeat>,
        roomId: String,
        matchId: String,
        amount: Long,
        startAttemptId: String?,
    ): Mono<List<WalletReservation>> {
        val completed = mutableListOf<WalletReservation>()
        return Flux.fromIterable(realSeats)
            .concatMap { seat ->
                walletService.reserveEntryFee(
                    userId = seat.userId,
                    roomId = roomId,
                    amount = amount,
                    ipAddress = seat.ipAddress,
                    startAttemptId = startAttemptId,
                    roundId = matchId,
                    platformSessionToken = seat.sessionToken,
                ).doOnNext { completed.add(it) }
            }
            .collectList()
            .onErrorResume { error ->
                refundReservationsTrackingFailures(completed, roomId)
                    .flatMap { refundResult ->
                        Mono.error(PartialReservationFailureException(refundResult.unrefunded, error))
                    }
            }
    }

    private fun refundReservations(reservations: List<WalletReservation>, roomId: String): Mono<Void> {
        return refundReservationsTrackingFailures(reservations, roomId).then()
    }

    private fun refundReservationsTrackingFailures(
        reservations: List<WalletReservation>,
        roomId: String,
    ): Mono<RefundBatchResult> {
        if (reservations.isEmpty()) {
            return Mono.just(RefundBatchResult(emptyList(), emptyList()))
        }
        val refunded = mutableListOf<WalletReservation>()
        val unrefunded = mutableListOf<WalletReservation>()
        return Flux.fromIterable(reservations)
            .concatMap { reservation ->
                walletService.refundReservation(reservation, roomId)
                    .then(Mono.fromRunnable<Unit> { refunded.add(reservation) })
                    .onErrorResume { error ->
                        log.error(
                            "Entry fee refund failed during lobby rollback roomId={} userId={} transactionId={} reason={}",
                            roomId,
                            reservation.userId,
                            reservation.transactionId,
                            error.message ?: error.javaClass.simpleName,
                            error,
                        )
                        unrefunded.add(reservation)
                        Mono.empty()
                    }
            }
            .then(Mono.fromCallable { RefundBatchResult(refunded.toList(), unrefunded.toList()) })
    }

    private fun consumeRecentFailedStartRoom(userId: String): Mono<RoomDocument> {
        val cutoff = Instant.now(clock).minusSeconds(30)
        val query = Query.query(
            Criteria.where("mode").`is`(RoomMode.ONLINE_PUBLIC)
                .and("status").`is`(RoomStatus.FINISHED)
                .and("lastStartFailureMessage").`ne`(null)
                .and("updatedAt").gte(cutoff)
                .and("seats").elemMatch(
                    Criteria.where("userId").`is`(userId)
                        .and("isAbandoned").ne(true)
                        .and("isBot").ne(true),
                ),
        )
        return mongoTemplate.findAndModify(
            query,
            Update().set("seats.$.isAbandoned", true).inc("version", 1L),
            FindAndModifyOptions.options().returnNew(true),
            RoomDocument::class.java,
        )
    }

    private fun markUserSeatConsumedInFinishedRoom(room: RoomDocument, userId: String): Mono<RoomDocument> {
        val query = Query.query(
            Criteria.where("id").`is`(room.id)
                .and("status").`is`(RoomStatus.FINISHED)
                .and("seats").elemMatch(
                    Criteria.where("userId").`is`(userId)
                        .and("isAbandoned").ne(true)
                        .and("isBot").ne(true),
                ),
        )
        val update = Update().set("seats.$.isAbandoned", true)
        if (room.version != null) {
            update.inc("version", 1L)
        }
        return mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().returnNew(true),
            RoomDocument::class.java,
        ).defaultIfEmpty(room)
    }

    private fun unwrapStartFailureCause(error: Throwable): Throwable {
        var current: Throwable = error
        while (current is HandledStartFailureException || current is PartialReservationFailureException) {
            current = current.cause ?: break
        }
        return current
    }

    private fun unwrapFailureMessage(error: Throwable): String {
        val cause = unwrapStartFailureCause(error)
        return cause.message?.takeIf { it.isNotBlank() }
            ?: "Unable to start match. Any deducted entry fee has been refunded."
    }

    private fun isRetryableStartFailure(error: Throwable?): Boolean {
        val cause = error?.let(::unwrapStartFailureCause) ?: return false
        if (cause is OptimisticLockingFailureException) {
            return true
        }
        if (cause is DomainException) {
            if (cause.message.contains("incomplete", ignoreCase = true) ||
                cause.message.contains("expired", ignoreCase = true)
            ) {
                return false
            }
            return cause.status == HttpStatus.BAD_GATEWAY ||
                cause.status == HttpStatus.GATEWAY_TIMEOUT ||
                cause.status == HttpStatus.SERVICE_UNAVAILABLE
        }
        return false
    }

    private fun syntheticBotFees(botSeats: List<RoomSeat>, amount: Long): List<WalletReservation> {
        if (amount <= 0) return emptyList()
        return botSeats.map { seat ->
            WalletReservation(
                userId = seat.userId,
                transactionId = newId("botfee"),
                amount = amount,
                synthetic = true,
                ipAddress = seat.ipAddress,
            )
        }
    }

    private fun rejectSameSourceRealPlayer(
        existingSeats: List<RoomSeat>,
        principal: SessionPrincipal,
        roomId: String,
        roomCode: String,
    ) {
        val conflict = existingSeats.firstOrNull { seat -> isSameSourceRealPlayerSeat(seat, principal) } ?: return
        log.warn(
            "Blocked Ludo same-source room join roomId={} roomCode={} userId={} existingUserId={} reason={}",
            roomId,
            roomCode,
            principal.id,
            conflict.userId,
            sameSourceReasonForSeat(conflict, principal),
        )
        throw DomainException(
            HttpStatus.CONFLICT,
            "This Ludo room already has a player from the same source. Please join another Ludo room.",
        )
    }

    private fun hasSameSourceRealPlayer(existingSeats: List<RoomSeat>, principal: SessionPrincipal): Boolean =
        existingSeats.any { seat -> isSameSourceRealPlayerSeat(seat, principal) }

    private fun logStartFailure(room: RoomDocument, error: Throwable) {
        log.error(
            "Failed to start online room roomId={} roomCode={} entryFee={} realSeats={} botSeats={} reason={}",
            room.id,
            room.code,
            room.entryFee,
            room.seats.count { !it.isBot },
            room.seats.count { it.isBot },
            error.message ?: error.javaClass.simpleName,
            error,
        )
    }
}
