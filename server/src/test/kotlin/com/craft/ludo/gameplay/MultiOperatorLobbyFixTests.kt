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
import java.time.Instant
import java.time.ZoneOffset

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

    private data class MatchmakingFixture(
        val service: OnlineMatchmakingService,
        var savedRoom: RoomDocument,
        val debitCalls: MutableList<String>,
        val refundCalls: MutableList<String>,
    )

    private fun createMatchmakingFixture(secondOperatorDebitError: Throwable): MatchmakingFixture {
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
        )

        val debitCalls = mutableListOf<String>()
        val refundCalls = mutableListOf<String>()
        lateinit var fixture: MatchmakingFixture

        `when`(instanceCoordinator.instanceId).thenReturn("inst-1")
        `when`(lifecyclePublisher.publishMatchLifecycleBeforeStart(anyStr(), anyStr(), anyStr(), eqLong(100L), anyStrList()))
            .thenReturn(Mono.empty())
        `when`(roomRepo.findById("room_multi")).thenAnswer { Mono.just(fixture.savedRoom) }
        `when`(roomRepo.save(anyRoom())).thenAnswer { inv ->
            val updated = inv.getArgument<RoomDocument>(0)
            fixture.savedRoom = updated
            Mono.just(updated)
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
            val next = fixture.savedRoom.copy(
                status = updateObj["status"] as RoomStatus,
                startAttemptId = updateObj["startAttemptId"] as String?,
                providerRoundId = updateObj["providerRoundId"] as String?,
                startRetryAt = updateObj["startRetryAt"] as Instant?,
                walletReservations = emptyList(),
                updatedAt = updateObj["updatedAt"] as Instant,
            )
            fixture.savedRoom = next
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
            if (uid == "aakda-001:u2") {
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
                        operatorUserId = "u1",
                        operatorId = "123GAMES-001",
                    ),
                )
            }
        }
        `when`(walletService.refundReservation(anyReservation(), eqStr("room_multi")))
            .thenAnswer { inv ->
                val res = inv.getArgument<WalletReservation>(0)
                refundCalls += res.userId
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
