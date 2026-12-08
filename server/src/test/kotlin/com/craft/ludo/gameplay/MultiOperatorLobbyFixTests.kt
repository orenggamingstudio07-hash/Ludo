package com.craft.ludo.gameplay

import com.craft.ludo.identity.GuestSessionDocument
import com.craft.ludo.identity.GuestSessionRepository
import com.craft.ludo.operator.OperationsWalletClient
import com.craft.ludo.operator.OperatorCreditQueueMessage
import com.craft.ludo.operator.OperatorGatewayClient
import com.craft.ludo.provider.ProviderGameSdkClient
import com.craft.ludo.session.SessionBindingService
import com.craft.ludo.session.SessionLifecyclePublisher
import com.craft.ludo.shared.api.DomainException
import com.craft.ludo.shared.config.AppProperties
import com.craft.ludo.shared.config.GameplayProperties
import com.craft.ludo.shared.config.OperationsWalletProperties
import com.craft.ludo.wallet.IdempotencyKeyDocument
import com.craft.ludo.wallet.IdempotencyKeyRepository
import com.craft.ludo.wallet.WalletAccountDocument
import com.craft.ludo.wallet.WalletAccountRepository
import com.craft.ludo.wallet.WalletEntryRepository
import com.craft.ludo.wallet.WalletReservation
import com.craft.ludo.wallet.WalletService
import com.craft.ludo.wallet.WalletTransactionDocument
import com.craft.ludo.wallet.WalletTransactionRepository
import com.craft.ludo.wallet.WalletTransactionType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito
import org.mockito.Mockito.mock
import org.mockito.Mockito.never
import org.mockito.Mockito.times
import org.mockito.Mockito.verify
import org.mockito.Mockito.`when`
import org.springframework.data.mongodb.core.FindAndModifyOptions
import org.springframework.data.mongodb.core.ReactiveMongoTemplate
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.http.HttpStatus
import org.springframework.transaction.reactive.TransactionalOperator
import reactor.core.publisher.Flux
import reactor.core.publisher.Mono
import reactor.test.StepVerifier
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class MultiOperatorLobbyFixTests {
    private val fixedNow = Instant.parse("2026-12-04T12:00:00Z")
    private val fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC)

    private fun anyStr(): String {
        Mockito.anyString()
        return ""
    }

    private fun nullableStr(): String? {
        Mockito.nullable(String::class.java)
        return null
    }

    private fun eqStr(value: String): String {
        Mockito.eq(value)
        return value
    }

    private fun eqLong(value: Long): Long {
        Mockito.eq(value)
        return value
    }

    private fun anyStrList(): List<String> {
        Mockito.anyList<String>()
        return emptyList()
    }

    private fun <T> anyIterableOf(): List<T> {
        Mockito.anyIterable<T>()
        return emptyList()
    }

    private fun anyWalletAccount(): WalletAccountDocument {
        Mockito.any(WalletAccountDocument::class.java)
        return WalletAccountDocument(userId = "u", updatedAt = fixedNow)
    }

    private fun anyIdem(): IdempotencyKeyDocument {
        Mockito.any(IdempotencyKeyDocument::class.java)
        return IdempotencyKeyDocument(scope = "s", key = "k", createdAt = fixedNow)
    }

    private fun anyCreditMsg(): OperatorCreditQueueMessage {
        Mockito.any(OperatorCreditQueueMessage::class.java)
        return OperatorCreditQueueMessage(
            txn_id = "t",
            txn_ref_id = "r",
            amount = "100.00",
            user_id = "u",
            game_id = "2",
            description = "d",
            ip = "0.0.0.0",
            operatorId = "OP",
            token = "tok",
        )
    }

    private fun anyTxnDoc(): WalletTransactionDocument {
        Mockito.any(WalletTransactionDocument::class.java)
        return WalletTransactionDocument(
            userId = "u",
            type = WalletTransactionType.ROOM_REFUND,
            amount = 100L,
            currency = "INR",
            referenceId = "ref",
            description = "d",
            idempotencyKey = "k",
            createdAt = fixedNow,
        )
    }

    private fun anyRoom(): RoomDocument {
        Mockito.any(RoomDocument::class.java)
        return RoomDocument(
            mode = RoomMode.ONLINE_PUBLIC,
            status = RoomStatus.WAITING,
            maxPlayers = 2,
            createdAt = fixedNow,
            updatedAt = fixedNow,
            seats = emptyList(),
        )
    }

    private fun anyMatch(): MatchDocument {
        Mockito.any(MatchDocument::class.java)
        return MatchDocument(
            id = "m",
            roomId = "r",
            roomCode = "C",
            mode = RoomMode.ONLINE_PUBLIC,
            status = MatchStatus.ACTIVE,
            phase = MatchPhase.ROLLING,
            turnTimeoutSeconds = 15,
            currentPlayerIndex = 0,
            currentTurnUserId = "u",
            currentTurnDisplayName = "U",
            players = emptyList(),
            createdAt = fixedNow,
            updatedAt = fixedNow,
        )
    }

    private fun anyReservation(): WalletReservation {
        Mockito.any(WalletReservation::class.java)
        return WalletReservation(userId = "u", transactionId = "t", amount = 100L)
    }

    private fun anyQuery(): Query {
        Mockito.any(Query::class.java)
        return Query()
    }

    private fun anyUpdate(): Update {
        Mockito.any(Update::class.java)
        return Update()
    }

    private fun anyFindAndModify(): FindAndModifyOptions {
        Mockito.any(FindAndModifyOptions::class.java)
        return FindAndModifyOptions.options()
    }

    private fun eqRoomClass(): Class<RoomDocument> {
        Mockito.eq(RoomDocument::class.java)
        return RoomDocument::class.java
    }

    private fun anyMonoObj(): Mono<Any> {
        @Suppress("UNCHECKED_CAST")
        Mockito.any(Mono::class.java) as Mono<Any>?
        return Mono.empty()
    }

    @Test
    fun `operator balance failure rejects join without seeding guest balance`() {
        val walletAccountRepo = mock(WalletAccountRepository::class.java)
        val walletTxnRepo = mock(WalletTransactionRepository::class.java)
        val walletEntryRepo = mock(WalletEntryRepository::class.java)
        val idemRepo = mock(IdempotencyKeyRepository::class.java)
        val guestSessionRepo = mock(GuestSessionRepository::class.java)
        val sessionBindingService = mock(SessionBindingService::class.java)
        val providerSdkClient = mock(ProviderGameSdkClient::class.java)
        val operatorGatewayClient = mock(OperatorGatewayClient::class.java)
        val operationsWalletClient = mock(OperationsWalletClient::class.java)
        val mongoTemplate = mock(ReactiveMongoTemplate::class.java)
        val txOperator = mock(TransactionalOperator::class.java)

        val aakdaSession = GuestSessionDocument(
            sessionToken = "tok-aakda",
            userId = "aakda-001:user2",
            displayName = "Player B",
            operatorToken = "tok-aakda",
            operatorUserId = "user2",
            operatorId = "AAKDA-001",
            partnerCode = "AAKDA-001",
            operatorCurrency = "INR",
            operatorGameId = 2,
            createdAt = fixedNow,
            updatedAt = fixedNow,
            expiresAt = fixedNow.plusSeconds(3600),
        )

        `when`(sessionBindingService.isEnabled()).thenReturn(false)
        `when`(operationsWalletClient.isEnabled()).thenReturn(true)
        `when`(guestSessionRepo.findBySessionToken("tok-aakda")).thenReturn(Mono.just(aakdaSession))
        `when`(guestSessionRepo.findFirstByUserIdOrderByUpdatedAtDesc("aakda-001:user2"))
            .thenReturn(Mono.just(aakdaSession))
        `when`(operationsWalletClient.getBalance("tok-aakda", "AAKDA-001"))
            .thenReturn(Mono.error(DomainException(HttpStatus.BAD_GATEWAY, "AAKDA balance failed")))
        `when`(walletAccountRepo.findByUserId("aakda-001:user2")).thenReturn(Mono.empty())

        val walletService = WalletService(
            walletAccountRepository = walletAccountRepo,
            walletTransactionRepository = walletTxnRepo,
            walletEntryRepository = walletEntryRepo,
            idempotencyKeyRepository = idemRepo,
            guestSessionRepository = guestSessionRepo,
            sessionBindingService = sessionBindingService,
            providerGameSdkClient = providerSdkClient,
            operatorGatewayClient = operatorGatewayClient,
            operationsWalletClient = operationsWalletClient,
            mongoTemplate = mongoTemplate,
            transactionalOperator = txOperator,
            clock = fixedClock,
            appProperties = AppProperties(
                operationsWallet = OperationsWalletProperties(enabled = true, internalKey = "key"),
            ),
        )

        StepVerifier.create(walletService.requireSufficientBalance("aakda-001:user2", 100L, "tok-aakda"))
            .expectErrorSatisfies { err ->
                assertThat(err).isInstanceOf(DomainException::class.java)
                assertThat((err as DomainException).status).isEqualTo(HttpStatus.BAD_GATEWAY)
            }
            .verify()

        verify(walletAccountRepo, never()).save(anyWalletAccount())
    }

    @Test
    fun `external refund executes idempotently outside mongo transaction`() {
        val walletAccountRepo = mock(WalletAccountRepository::class.java)
        val walletTxnRepo = mock(WalletTransactionRepository::class.java)
        val walletEntryRepo = mock(WalletEntryRepository::class.java)
        val idemRepo = mock(IdempotencyKeyRepository::class.java)
        val guestSessionRepo = mock(GuestSessionRepository::class.java)
        val sessionBindingService = mock(SessionBindingService::class.java)
        val providerSdkClient = mock(ProviderGameSdkClient::class.java)
        val operatorGatewayClient = mock(OperatorGatewayClient::class.java)
        val operationsWalletClient = mock(OperationsWalletClient::class.java)
        val mongoTemplate = mock(ReactiveMongoTemplate::class.java)
        val txOperator = mock(TransactionalOperator::class.java)

        val reservation = WalletReservation(
            userId = "123games-001:u1",
            transactionId = "roomfee_abc",
            amount = 100L,
            externalDebitTransactionId = "roomfee_abc",
            externalDebitConfirmed = true,
            operatorToken = "tok-123",
            operatorUserId = "u1",
            operatorId = "123GAMES-001",
            gameId = 2,
        )

        `when`(walletTxnRepo.existsById("rfd_roomfee_abc"))
            .thenReturn(Mono.just(false), Mono.just(true))
        `when`(mongoTemplate.insert(anyIdem()))
            .thenAnswer { inv -> Mono.just(inv.getArgument<IdempotencyKeyDocument>(0)) }
        `when`(operatorGatewayClient.enqueueCredit(anyCreditMsg()))
            .thenReturn(Mono.empty())
        `when`(walletTxnRepo.save(anyTxnDoc()))
            .thenAnswer { inv -> Mono.just(inv.getArgument<WalletTransactionDocument>(0)) }
        `when`(walletEntryRepo.saveAll(anyIterableOf())).thenReturn(Flux.empty())

        val walletService = WalletService(
            walletAccountRepository = walletAccountRepo,
            walletTransactionRepository = walletTxnRepo,
            walletEntryRepository = walletEntryRepo,
            idempotencyKeyRepository = idemRepo,
            guestSessionRepository = guestSessionRepo,
            sessionBindingService = sessionBindingService,
            providerGameSdkClient = providerSdkClient,
            operatorGatewayClient = operatorGatewayClient,
            operationsWalletClient = operationsWalletClient,
            mongoTemplate = mongoTemplate,
            transactionalOperator = txOperator,
            clock = fixedClock,
            appProperties = AppProperties(),
        )

        StepVerifier.create(walletService.refundReservation(reservation, "room_1"))
            .verifyComplete()
        StepVerifier.create(walletService.refundReservation(reservation, "room_1"))
            .verifyComplete()

        verify(operatorGatewayClient, times(1)).enqueueCredit(anyCreditMsg())
        verify(txOperator, never()).transactional(anyMonoObj())
    }

    @Test
    fun `non-retryable second operator debit failure refunds first operator once and closes room`() {
        val fixture = createMatchmakingFixture(
            secondOperatorDebitError = DomainException(HttpStatus.BAD_REQUEST, "AAKDA refused debit"),
        )

        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .expectErrorSatisfies { err ->
                assertThat(err).isInstanceOf(DomainException::class.java)
                assertThat(err.message).contains("AAKDA refused debit")
            }
            .verify()

        assertThat(fixture.savedRoom.status).isEqualTo(RoomStatus.FINISHED)
        assertThat(fixture.savedRoom.walletReservations).isEmpty()
        assertThat(fixture.savedRoom.lastStartFailureMessage).contains("AAKDA refused debit")
        assertThat(fixture.debitCalls).containsExactly("123games-001:u1", "aakda-001:u2")
        assertThat(fixture.refundCalls).containsExactly("123games-001:u1")

        // Subsequent start attempt on the closed room must not debit again.
        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .assertNext { room -> assertThat(room.status).isEqualTo(RoomStatus.FINISHED) }
            .verifyComplete()

        assertThat(fixture.debitCalls).hasSize(2)
    }

    @Test
    fun `retryable operator debit failure backs off once then closes after retry exhaustion`() {
        val fixture = createMatchmakingFixture(
            secondOperatorDebitError = DomainException(HttpStatus.BAD_GATEWAY, "AAKDA gateway timeout"),
        )

        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .expectError(DomainException::class.java)
            .verify()

        assertThat(fixture.savedRoom.status).isEqualTo(RoomStatus.WAITING)
        assertThat(fixture.savedRoom.startFailureCount).isEqualTo(1)
        assertThat(fixture.savedRoom.startRetryAt).isEqualTo(fixedNow.plusMillis(5_000L))
        assertThat(shouldStartOnlineWaitingRoom(fixture.savedRoom, fixedNow)).isFalse()
        assertThat(canProcessOnlineWaitingRoom(fixture.savedRoom, fixedNow, "inst-1")).isFalse()

        // Calling startPublicRoom during active backoff must no-op cleanly without charging.
        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .assertNext { room -> assertThat(room.status).isEqualTo(RoomStatus.WAITING) }
            .verifyComplete()
        assertThat(fixture.debitCalls).hasSize(2)

        // Advance past backoff and fail a second time -> room transitions cleanly to FINISHED.
        fixture.savedRoom = fixture.savedRoom.copy(startRetryAt = fixedNow.minusMillis(1))
        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .expectError(DomainException::class.java)
            .verify()

        assertThat(fixture.savedRoom.status).isEqualTo(RoomStatus.FINISHED)
        assertThat(fixture.savedRoom.startFailureCount).isEqualTo(2)
        assertThat(fixture.savedRoom.lastStartFailureMessage).contains("AAKDA gateway timeout")
        assertThat(fixture.refundCalls).hasSize(2)
    }

    @Test
    fun `multi-operator match starts cleanly even when stale room save would reject version`() {
        val fixture = createMatchmakingFixture(secondOperatorDebitError = null, bumpVersionBeforeFeesSave = true)

        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .assertNext { room ->
                assertThat(room.status).isEqualTo(RoomStatus.ACTIVE)
                assertThat(room.matchId).isNotBlank()
                assertThat(room.walletReservations).hasSize(2)
            }
            .verifyComplete()

        assertThat(fixture.debitCalls).containsExactly("123games-001:u1", "aakda-001:u2")
        assertThat(fixture.refundCalls).isEmpty()
    }

    @Test
    fun `caller cancellation mid-start still finishes refunds for both operators`() {
        val refundLatch = CountDownLatch(2)
        val closedLatch = CountDownLatch(1)
        val fixture = createMatchmakingFixture(
            secondOperatorDebitError = null,
            debitDelayMillis = 50L,
            failCreateStartedMatch = DomainException(HttpStatus.BAD_REQUEST, "Match creation rejected"),
            onRefundCalled = { refundLatch.countDown() },
            onRoomSaved = { room ->
                if (room.status == RoomStatus.FINISHED) {
                    closedLatch.countDown()
                }
            },
        )

        StepVerifier.create(fixture.service.startPublicRoom("room_multi"))
            .thenAwait(Duration.ofMillis(20))
            .thenCancel()
            .verify()

        assertThat(refundLatch.await(3, TimeUnit.SECONDS)).isTrue()
        assertThat(closedLatch.await(3, TimeUnit.SECONDS)).isTrue()
        assertThat(fixture.refundCalls).containsExactly("123games-001:u1", "aakda-001:u2")
        assertThat(fixture.savedRoom.status).isEqualTo(RoomStatus.FINISHED)
    }

    @Test
    fun `publishMatchLifecycleBeforeStart does not block operations wallet start when provider sdk events hang`() {
        val providerSdkClient = mock(ProviderGameSdkClient::class.java)
        val idemRepo = mock(IdempotencyKeyRepository::class.java)
        val subscriberCount = AtomicInteger(0)

        `when`(providerSdkClient.isEnabled()).thenReturn(true)
        `when`(providerSdkClient.hasWalletAccess()).thenReturn(false)
        `when`(idemRepo.save(anyIdem())).thenAnswer { inv -> Mono.just(inv.getArgument<IdempotencyKeyDocument>(0)) }
        `when`(
            providerSdkClient.publishEvent(
                sessionToken = anyStr(),
                event = anyStr(),
                roundId = nullableStr(),
                tableId = nullableStr(),
                payload = Mockito.anyMap(),
            ),
        ).thenAnswer {
            subscriberCount.incrementAndGet()
            Mono.delay(Duration.ofSeconds(10)).then()
        }

        val publisher = SessionLifecyclePublisher(providerSdkClient, idemRepo, fixedClock)

        StepVerifier.create(
            publisher.publishMatchLifecycleBeforeStart(
                matchId = "match_1",
                roomId = "room_1",
                roomCode = "DCAE2D",
                entryFee = 100L,
                sessionTokens = listOf("tok1", "tok2"),
            ),
        )
            .expectComplete()
            .verify(Duration.ofMillis(500))

        assertThat(subscriberCount.get()).isGreaterThanOrEqualTo(1)
    }

    @Test
    fun `matchService activates starting room atomically without hitting stale version save`() {
        val matchRepo = mock(MatchRepository::class.java)
        val roomRepo = mock(RoomRepository::class.java)
        val walletService = mock(WalletService::class.java)
        val realtimeService = mock(MatchRealtimeService::class.java)
        val instanceCoordinator = mock(AppInstanceCoordinator::class.java)
        val lifecyclePublisher = mock(SessionLifecyclePublisher::class.java)
        val mongoTemplate = mock(ReactiveMongoTemplate::class.java)

        val seat1 = RoomSeat(
            userId = "123games-001:u1",
            displayName = "Vinay",
            color = "red",
            isBot = false,
            joinedAt = fixedNow.minusSeconds(10),
            operatorUserId = "u1",
            operatorId = "123GAMES-001",
            sessionToken = "tok-123",
        )
        val seat2 = RoomSeat(
            userId = "aakda-001:u2",
            displayName = "Test B",
            color = "yellow",
            isBot = false,
            joinedAt = fixedNow.minusSeconds(2),
            operatorUserId = "u2",
            operatorId = "AAKDA-001",
            sessionToken = "tok-aakda",
        )
        val startingRoom = RoomDocument(
            id = "room_atomic",
            code = "DCAE2D",
            mode = RoomMode.ONLINE_PUBLIC,
            status = RoomStatus.STARTING,
            startAttemptId = "roomstart_1",
            maxPlayers = 2,
            entryFee = 100L,
            ownerInstanceId = "inst-1",
            createdAt = fixedNow.minusSeconds(10),
            updatedAt = fixedNow,
            seats = listOf(seat1, seat2),
            walletReservations = listOf(
                WalletReservation(userId = seat1.userId, transactionId = "roomfee_1", amount = 100L),
                WalletReservation(userId = seat2.userId, transactionId = "roomfee_2", amount = 100L),
            ),
            version = 3L,
        )
        val activeRoom = startingRoom.copy(
            status = RoomStatus.ACTIVE,
            matchId = "match_atomic",
            startAttemptId = null,
            version = 4L,
        )

        `when`(instanceCoordinator.instanceId).thenReturn("inst-1")
        `when`(roomRepo.save(anyRoom())).thenReturn(
            Mono.error(org.springframework.dao.OptimisticLockingFailureException("stale version")),
        )
        `when`(
            mongoTemplate.findAndModify(
                anyQuery(),
                anyUpdate(),
                anyFindAndModify(),
                eqRoomClass(),
            ),
        ).thenReturn(Mono.just(activeRoom))
        `when`(roomRepo.findById("room_atomic")).thenReturn(Mono.just(activeRoom))
        `when`(matchRepo.save(anyMatch())).thenAnswer { inv -> Mono.just(inv.getArgument<MatchDocument>(0)) }
        `when`(
            lifecyclePublisher.publishRoundStarted(
                anyStr(),
                eqLong(100L),
                anyStr(),
                anyStr(),
                anyStrList(),
            ),
        ).thenReturn(Mono.empty())
        `when`(realtimeService.publishMatchSnapshot(anyMatch())).thenReturn(Mono.empty())

        val matchService = MatchService(
            matchRepository = matchRepo,
            roomRepository = roomRepo,
            walletService = walletService,
            realtimeService = realtimeService,
            instanceCoordinator = instanceCoordinator,
            sessionLifecyclePublisher = lifecyclePublisher,
            clock = fixedClock,
            appProperties = AppProperties(gameplay = GameplayProperties()),
            mongoTemplate = mongoTemplate,
        )

        StepVerifier.create(matchService.createStartedMatch(startingRoom, "match_atomic"))
            .assertNext { match ->
                assertThat(match.id).isEqualTo("match_atomic")
                assertThat(match.status).isEqualTo(MatchStatus.ACTIVE)
                assertThat(match.potAmount).isEqualTo(200L)
                assertThat(match.players).hasSize(2)
            }
            .verifyComplete()

        verify(roomRepo, never()).save(anyRoom())
        verify(mongoTemplate, times(1)).findAndModify(anyQuery(), anyUpdate(), anyFindAndModify(), eqRoomClass())
    }

    private data class MatchmakingFixture(
        val service: OnlineMatchmakingService,
        @Volatile var savedRoom: RoomDocument,
        val debitCalls: MutableList<String>,
        val refundCalls: MutableList<String>,
    )

    private fun createMatchmakingFixture(
        secondOperatorDebitError: Throwable?,
        bumpVersionBeforeFeesSave: Boolean = false,
        debitDelayMillis: Long = 0L,
        failCreateStartedMatch: Throwable? = null,
        onRefundCalled: (() -> Unit)? = null,
        onRoomSaved: ((RoomDocument) -> Unit)? = null,
    ): MatchmakingFixture {
        val roomRepo = mock(RoomRepository::class.java)
        val matchRepo = mock(MatchRepository::class.java)
        val matchService = mock(MatchService::class.java)
        val walletService = mock(WalletService::class.java)
        val lifecyclePublisher = mock(SessionLifecyclePublisher::class.java)
        val instanceCoordinator = mock(AppInstanceCoordinator::class.java)
        val mongoTemplate = mock(ReactiveMongoTemplate::class.java)

        val seat1 = RoomSeat(
            userId = "123games-001:u1",
            displayName = "Vinay",
            color = "red",
            isBot = false,
            joinedAt = fixedNow.minusSeconds(10),
            operatorUserId = "u1",
            operatorId = "123GAMES-001",
            sessionToken = "tok-123",
        )
        val seat2 = RoomSeat(
            userId = "aakda-001:u2",
            displayName = "Test B",
            color = "yellow",
            isBot = false,
            joinedAt = fixedNow.minusSeconds(2),
            operatorUserId = "u2",
            operatorId = "AAKDA-001",
            sessionToken = "tok-aakda",
        )
        val initialRoom = RoomDocument(
            id = "room_multi",
            code = "MULTI1",
            mode = RoomMode.ONLINE_PUBLIC,
            status = RoomStatus.WAITING,
            maxPlayers = 2,
            entryFee = 100L,
            ownerInstanceId = "inst-1",
            createdAt = fixedNow.minusSeconds(10),
            updatedAt = fixedNow.minusSeconds(2),
            waitingDeadlineAt = fixedNow.plusSeconds(20),
            ownedWaitingDeadlineAt = fixedNow.plusSeconds(20),
            seats = listOf(seat1, seat2),
            version = 1L,
        )

        val debitCalls = Collections.synchronizedList(mutableListOf<String>())
        val refundCalls = Collections.synchronizedList(mutableListOf<String>())
        lateinit var fixture: MatchmakingFixture

        `when`(instanceCoordinator.instanceId).thenReturn("inst-1")
        `when`(lifecyclePublisher.publishMatchLifecycleBeforeStart(anyStr(), anyStr(), anyStr(), eqLong(100L), anyStrList()))
            .thenReturn(Mono.empty())
        `when`(roomRepo.findById("room_multi")).thenAnswer { Mono.just(fixture.savedRoom) }
        `when`(roomRepo.save(anyRoom())).thenAnswer { inv ->
            val updated = inv.getArgument<RoomDocument>(0)
            if (bumpVersionBeforeFeesSave && updated.walletReservations.isNotEmpty()) {
                return@thenAnswer Mono.error<RoomDocument>(
                    org.springframework.dao.OptimisticLockingFailureException("stale version"),
                )
            }
            fixture.savedRoom = updated
            onRoomSaved?.invoke(updated)
            Mono.just(updated)
        }
        `when`(matchService.createStartedMatch(anyRoom(), nullableStr())).thenAnswer { inv ->
            if (failCreateStartedMatch != null) {
                return@thenAnswer Mono.error<MatchDocument>(failCreateStartedMatch)
            }
            val roomArg = inv.getArgument<RoomDocument>(0)
            val matchId = inv.getArgument<String?>(1) ?: "match_started"
            fixture.savedRoom = roomArg.copy(
                status = RoomStatus.ACTIVE,
                matchId = matchId,
                startAttemptId = null,
            )
            Mono.just(
                MatchDocument(
                    id = matchId,
                    roomId = roomArg.id,
                    roomCode = roomArg.code,
                    mode = roomArg.mode,
                    status = MatchStatus.ACTIVE,
                    phase = MatchPhase.ROLLING,
                    turnTimeoutSeconds = 15,
                    currentPlayerIndex = 0,
                    currentTurnUserId = roomArg.seats.first().userId,
                    currentTurnDisplayName = roomArg.seats.first().displayName,
                    players = emptyList(),
                    createdAt = fixedNow,
                    updatedAt = fixedNow,
                ),
            )
        }
        `when`(
            mongoTemplate.findAndModify(
                anyQuery(),
                anyUpdate(),
                anyFindAndModify(),
                eqRoomClass(),
            ),
        ).thenAnswer { inv ->
            val update = inv.getArgument<Update>(1)
            val updateObj = update.updateObject.get("\$set") as org.bson.Document
            val hasStatus = updateObj.containsKey("status")
            @Suppress("UNCHECKED_CAST")
            val nextReservations = updateObj["walletReservations"] as? List<WalletReservation>
                ?: fixture.savedRoom.walletReservations
            val next = fixture.savedRoom.copy(
                status = if (hasStatus) updateObj["status"] as RoomStatus else fixture.savedRoom.status,
                startAttemptId = if (updateObj.containsKey("startAttemptId")) updateObj["startAttemptId"] as String? else fixture.savedRoom.startAttemptId,
                providerRoundId = if (updateObj.containsKey("providerRoundId")) updateObj["providerRoundId"] as String? else fixture.savedRoom.providerRoundId,
                startRetryAt = if (updateObj.containsKey("startRetryAt")) updateObj["startRetryAt"] as Instant? else fixture.savedRoom.startRetryAt,
                walletReservations = nextReservations,
                updatedAt = updateObj["updatedAt"] as Instant,
                version = (fixture.savedRoom.version ?: 0L) + 1L,
            )
            fixture.savedRoom = next
            onRoomSaved?.invoke(next)
            Mono.just(next)
        }

        `when`(walletService.requireSufficientBalance(anyStr(), eqLong(100L), nullableStr())).thenAnswer { inv ->
            val uid = inv.getArgument<String>(0)
            Mono.just(WalletAccountDocument(userId = uid, availableBalance = 1000L, updatedAt = fixedNow))
        }
        var feeSeq = 0
        `when`(
            walletService.reserveEntryFee(
                anyStr(),
                eqStr("room_multi"),
                eqLong(100L),
                nullableStr(),
                nullableStr(),
                nullableStr(),
                nullableStr(),
            ),
        ).thenAnswer { inv ->
            val uid = inv.getArgument<String>(0)
            debitCalls += uid
            val resMono = if (uid == "aakda-001:u2" && secondOperatorDebitError != null) {
                Mono.error<WalletReservation>(secondOperatorDebitError)
            } else {
                feeSeq += 1
                Mono.just(
                    WalletReservation(
                        userId = uid,
                        transactionId = "roomfee_$feeSeq",
                        amount = 100L,
                        externalDebitTransactionId = "roomfee_$feeSeq",
                        externalDebitConfirmed = true,
                        operatorToken = "tok-123",
                        operatorUserId = "u$feeSeq",
                        operatorId = if (uid.startsWith("123")) "123GAMES-001" else "AAKDA-001",
                    ),
                )
            }
            if (debitDelayMillis > 0 && uid == "aakda-001:u2") {
                Mono.delay(Duration.ofMillis(debitDelayMillis)).then(resMono)
            } else {
                resMono
            }
        }
        `when`(walletService.refundReservation(anyReservation(), eqStr("room_multi")))
            .thenAnswer { inv ->
                val res = inv.getArgument<WalletReservation>(0)
                refundCalls += res.userId
                onRefundCalled?.invoke()
                Mono.empty<Void>()
            }

        val service = OnlineMatchmakingService(
            roomRepository = roomRepo,
            matchRepository = matchRepo,
            matchService = matchService,
            walletService = walletService,
            sessionLifecyclePublisher = lifecyclePublisher,
            instanceCoordinator = instanceCoordinator,
            mongoTemplate = mongoTemplate,
            clock = fixedClock,
            appProperties = AppProperties(gameplay = GameplayProperties()),
        )

        fixture = MatchmakingFixture(service, initialRoom, debitCalls, refundCalls)
        return fixture
    }
}
