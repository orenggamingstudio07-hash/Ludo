package com.craft.ludo.session

import com.craft.ludo.gameplay.RoomDocument
import com.craft.ludo.gameplay.MatchDocument
import com.craft.ludo.provider.ProviderGameSdkClient
import com.craft.ludo.wallet.IdempotencyKeyDocument
import com.craft.ludo.wallet.IdempotencyKeyRepository
import org.slf4j.LoggerFactory
import org.springframework.dao.DuplicateKeyException
import org.springframework.data.annotation.Id
import org.springframework.data.mongodb.core.mapping.Document
import org.springframework.data.mongodb.repository.ReactiveMongoRepository
import org.springframework.stereotype.Repository
import org.springframework.stereotype.Service
import reactor.core.publisher.Flux
import reactor.core.publisher.Mono
import java.math.BigDecimal
import java.time.Clock
import java.time.Duration
import java.time.Instant

object SessionGameEvents {
    const val TABLE_CREATED = "TABLE_CREATED"
    const val ROUND_CREATED = "ROUND_CREATED"
    const val ROUND_STARTED = "ROUND_STARTED"
    const val ROUND_ENDED = "ROUND_ENDED"
    const val ROUND_CANCELLED = "ROUND_CANCELLED"
}

data class ValidatedSession(
    val sessionToken: String,
    val userId: String,
    val displayName: String,
    val balance: BigDecimal = BigDecimal.ZERO,
    val currency: String = "INR",
    val operatorUserId: String? = null,
    val operatorId: String? = null,
    val gameId: Int? = null,
)

@Document("external_session_bindings")
data class ExternalSessionBindingDocument(
    @Id
    val sessionToken: String,
    val userId: String,
    val displayName: String,
    val operatorUserId: String? = null,
    val operatorId: String? = null,
    val operatorGameId: Int? = null,
    val partnerCode: String? = null,
    val gid: String? = null,
    val gameCode: String? = null,
    val currency: String = "INR",
    val lang: String = "en",
    val extsess: String? = null,
    val closeUrl: String? = null,
    val validatedAt: Instant,
)

@Repository
interface ExternalSessionBindingRepository : ReactiveMongoRepository<ExternalSessionBindingDocument, String> {
    fun findFirstByUserIdOrderByValidatedAtDesc(userId: String): Mono<ExternalSessionBindingDocument>
}

@Service
class SessionBindingService(
    private val providerGameSdkClient: ProviderGameSdkClient,
    private val bindingRepository: ExternalSessionBindingRepository,
    private val clock: Clock,
) {
    fun isEnabled(): Boolean = providerGameSdkClient.isEnabled()

    fun validateAndBind(sessionToken: String, fallbackGameId: Int? = null): Mono<ValidatedSession> {
        return providerGameSdkClient.validateSession(sessionToken)
            .flatMap { validated ->
                val binding = ExternalSessionBindingDocument(
                    sessionToken = validated.sessionToken,
                    userId = validated.userId,
                    displayName = validated.displayName,
                    operatorUserId = validated.operatorUserId ?: validated.userId,
                    operatorId = validated.operatorId,
                    operatorGameId = validated.gameId ?: fallbackGameId,
                    validatedAt = Instant.now(clock),
                )
                bindingRepository.save(binding).thenReturn(validated)
            }
    }

    fun bindLaunchSession(
        sessionToken: String,
        userId: String,
        displayName: String,
        partnerCode: String?,
        gid: String?,
        gameCode: String?,
        operatorUserId: String?,
        currency: String,
        lang: String,
        extsess: String?,
        closeUrl: String?,
    ): Mono<ExternalSessionBindingDocument> {
        val binding = ExternalSessionBindingDocument(
            sessionToken = sessionToken.trim(),
            userId = userId,
            displayName = displayName,
            operatorUserId = operatorUserId ?: userId,
            operatorId = partnerCode,
            operatorGameId = gid?.toIntOrNull(),
            partnerCode = partnerCode,
            gid = gid,
            gameCode = gameCode,
            currency = currency,
            lang = lang,
            extsess = extsess,
            closeUrl = closeUrl,
            validatedAt = Instant.now(clock),
        )
        return bindingRepository.save(binding)
    }

    fun findBindingBySessionToken(sessionToken: String): Mono<ExternalSessionBindingDocument> {
        return bindingRepository.findById(sessionToken.trim())
    }

    fun findBindingByUserId(userId: String): Mono<ExternalSessionBindingDocument> {
        return bindingRepository.findFirstByUserIdOrderByValidatedAtDesc(userId)
    }
}

@Service
class SessionLifecyclePublisher(
    private val providerGameSdkClient: ProviderGameSdkClient,
    private val idempotencyKeyRepository: IdempotencyKeyRepository,
    private val clock: Clock,
) {
    private val log = LoggerFactory.getLogger(SessionLifecyclePublisher::class.java)
    /**
     * Provider expects table + round to exist before wallet debit / round start.
     * Best-effort per token; failures are logged but do not block match start.
     */
    fun publishMatchLifecycleBeforeStart(
        matchId: String,
        roomId: String,
        roomCode: String,
        entryFee: Long,
        sessionTokens: List<String>,
    ): Mono<Void> {
        val distinctTokens = sessionTokens.distinct()
        if (!providerGameSdkClient.isEnabled() || distinctTokens.isEmpty()) {
            return Mono.empty()
        }

        val tablePayload = mapOf(
            "roomId" to roomId,
            "roomCode" to roomCode,
        )
        val roundPayload = mapOf(
            "entryFee" to entryFee,
            "roomId" to roomId,
            "roomCode" to roomCode,
        )

        val publishFlow = Flux.fromIterable(distinctTokens)
            .flatMap { token ->
                publishOnce(
                    sessionToken = token,
                    event = SessionGameEvents.TABLE_CREATED,
                    tableId = roomId,
                    payload = tablePayload,
                )
            }
            .then(
                Flux.fromIterable(distinctTokens)
                    .flatMap { token ->
                        publishOnce(
                            sessionToken = token,
                            event = SessionGameEvents.ROUND_CREATED,
                            roundId = matchId,
                            tableId = roomId,
                            payload = roundPayload,
                        )
                    }
                    .then(),
            )
            .timeout(Duration.ofSeconds(2))
            .onErrorResume { error ->
                log.warn(
                    "Timed out or failed publishing pre-start lifecycle events roomId={} matchId={} reason={}",
                    roomId,
                    matchId,
                    error.message ?: error.javaClass.simpleName,
                )
                Mono.empty()
            }

        // Only block debit when the provider wallet SDK requires pre-created table/round events.
        if (!providerGameSdkClient.hasWalletAccess()) {
            publishFlow.subscribe({}, {})
            return Mono.empty()
        }

        return publishFlow
    }

    fun publishRoundStarted(
        matchId: String,
        entryFee: Long,
        roomId: String,
        roomCode: String,
        sessionTokens: List<String>,
    ): Mono<Void> {
        val distinctTokens = sessionTokens.distinct()
        if (!providerGameSdkClient.isEnabled() || distinctTokens.isEmpty()) {
            return Mono.empty()
        }

        val payload = mapOf(
            "betAmount" to entryFee,
            "roomId" to roomId,
            "roomCode" to roomCode,
        )

        return Flux.fromIterable(distinctTokens)
            .flatMap { token ->
                publishOnce(
                    sessionToken = token,
                    event = SessionGameEvents.ROUND_STARTED,
                    roundId = matchId,
                    tableId = roomId,
                    payload = payload,
                )
            }
            .then()
            .timeout(Duration.ofSeconds(2), Mono.empty())
    }

    fun publishRoundFinishedForRoom(room: RoomDocument, match: MatchDocument): Mono<Void> {
        return publishRoundFinished(
            matchId = match.id,
            entryFee = room.entryFee,
            potAmount = match.potAmount,
            winnerUserId = match.winnerUserId,
            winnerDisplayName = match.winnerDisplayName,
            roomId = room.id,
            roomCode = room.code,
            sessionTokens = providerSessionTokens(room),
        )
    }

    fun publishRoundFinished(
        matchId: String,
        entryFee: Long,
        potAmount: Long,
        winnerUserId: String?,
        winnerDisplayName: String?,
        roomId: String,
        roomCode: String,
        sessionTokens: List<String>,
    ): Mono<Void> {
        if (!providerGameSdkClient.isEnabled()) {
            return Mono.empty()
        }
        if (sessionTokens.isEmpty()) {
            log.warn(
                "Skipping ROUND_ENDED publish: no session tokens matchId={} roomId={} roomCode={}",
                matchId,
                roomId,
                roomCode,
            )
            return Mono.empty()
        }

        val payload = mapOf(
            "betAmount" to entryFee,
            "potAmount" to potAmount,
            "winnerUserId" to winnerUserId,
            "winnerDisplayName" to winnerDisplayName,
            "roomId" to roomId,
            "roomCode" to roomCode,
        )

        return Flux.fromIterable(sessionTokens.distinct())
            .flatMap { token ->
                publishOnce(
                    sessionToken = token,
                    event = SessionGameEvents.ROUND_ENDED,
                    roundId = matchId,
                    tableId = roomId,
                    payload = payload,
                )
            }
            .then()
            .timeout(Duration.ofSeconds(2), Mono.empty())
    }

    fun publishRoundCancelled(
        roundId: String,
        reason: String,
        sessionTokens: List<String>,
    ): Mono<Void> {
        if (!providerGameSdkClient.isEnabled() || sessionTokens.isEmpty()) {
            return Mono.empty()
        }

        val payload = mapOf(
            "reason" to reason,
        )

        return Flux.fromIterable(sessionTokens.distinct())
            .flatMap { token ->
                publishOnce(
                    sessionToken = token,
                    event = SessionGameEvents.ROUND_CANCELLED,
                    roundId = roundId,
                    payload = payload,
                )
            }
            .then()
            .timeout(Duration.ofSeconds(2), Mono.empty())
    }

    private fun providerSessionTokens(room: RoomDocument): List<String> =
        room.seats
            .filter { seat -> !seat.isBot }
            .mapNotNull { seat -> seat.sessionToken?.trim()?.takeIf { token -> token.isNotEmpty() } }
            .distinct()

    private fun publishOnce(
        sessionToken: String,
        event: String,
        roundId: String? = null,
        tableId: String? = null,
        payload: Map<String, Any?> = emptyMap(),
    ): Mono<Void> {
        val normalizedToken = sessionToken.trim()
        if (normalizedToken.isBlank()) {
            return Mono.empty()
        }

        val dedupeKey = listOf(
            event,
            tableId.orEmpty(),
            roundId.orEmpty(),
        ).joinToString(":")
        val scope = "session-event:$normalizedToken"

        return claimSessionEvent(scope, dedupeKey)
            .flatMap { claimed ->
                if (!claimed) {
                    return@flatMap Mono.empty()
                }
                providerGameSdkClient.publishEvent(
                    sessionToken = normalizedToken,
                    event = event,
                    roundId = roundId,
                    tableId = tableId,
                    payload = payload,
                )
            }
    }

    /** @return true when this process should publish; false when another attempt already did. */
    private fun claimSessionEvent(scope: String, dedupeKey: String): Mono<Boolean> {
        return idempotencyKeyRepository.save(
            IdempotencyKeyDocument(
                id = "$scope:$dedupeKey",
                scope = scope,
                key = dedupeKey,
                createdAt = Instant.now(clock),
            ),
        )
            .thenReturn(true)
            .onErrorReturn(DuplicateKeyException::class.java, false)
    }
}
