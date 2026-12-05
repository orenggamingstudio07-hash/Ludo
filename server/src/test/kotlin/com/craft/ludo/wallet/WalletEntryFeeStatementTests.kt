package com.craft.ludo.wallet

import com.craft.ludo.identity.GuestSessionDocument
import com.craft.ludo.identity.GuestSessionRepository
import com.craft.ludo.operator.OperationsWalletClient
import com.craft.ludo.operator.OperatorDebitRequest
import com.craft.ludo.operator.OperatorGatewayClient
import com.craft.ludo.provider.ProviderGameSdkClient
import com.craft.ludo.session.SessionBindingService
import com.craft.ludo.shared.config.AppProperties
import com.craft.ludo.shared.config.OperationsWalletProperties
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.dao.DuplicateKeyException
import org.springframework.data.mongodb.core.ReactiveMongoTemplate
import org.springframework.transaction.reactive.TransactionalOperator
import reactor.core.publisher.Flux
import reactor.core.publisher.Mono
import reactor.test.StepVerifier
import java.math.BigDecimal
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class WalletEntryFeeStatementTests {
    private val fixedNow = Instant.parse("2026-12-05T15:30:00Z")
    private val fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC)

    private fun anyIdem(): IdempotencyKeyDocument {
        Mockito.any<IdempotencyKeyDocument>()
        return IdempotencyKeyDocument("id", "scope", "key", fixedNow)
    }

    private fun anyTxn(): WalletTransactionDocument {
        Mockito.any<WalletTransactionDocument>()
        return WalletTransactionDocument("id", "u", WalletTransactionType.ROOM_RESERVATION, 100L, "INR", "ref", null, "desc", null, fixedNow)
    }

    private fun anyEntries(): List<WalletEntryDocument> {
        Mockito.any<List<WalletEntryDocument>>()
        return emptyList()
    }

    private fun anyDebitRequest(): OperatorDebitRequest {
        Mockito.any<OperatorDebitRequest>()
        return OperatorDebitRequest("u", "txn", BigDecimal.TEN, "d", "127.0.0.1", 2, "opU", "op", "tok", "bet")
    }

    private fun anyStr(): String = Mockito.anyString() ?: ""

    private fun nullableStr(): String? = Mockito.any()

    private fun anyAmount(): BigDecimal {
        Mockito.any<BigDecimal>()
        return BigDecimal.ZERO
    }

    private fun nullableInt(): Int? {
        Mockito.any<Int?>()
        return null
    }

    @Test
    fun `operator entry fee debit sends match roundId in description instead of roomfee id`() {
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

        val session = GuestSessionDocument(
            sessionToken = "tok-op",
            userId = "123games:u1",
            displayName = "Player A",
            operatorToken = "tok-op",
            operatorUserId = "u1",
            operatorId = "123GAMES",
            partnerCode = "123GAMES",
            operatorCurrency = "INR",
            operatorGameId = 2,
            createdAt = fixedNow,
            updatedAt = fixedNow,
            expiresAt = fixedNow.plusSeconds(3600),
        )

        val capturedDebit = mutableListOf<OperatorDebitRequest>()
        val capturedTxns = mutableListOf<WalletTransactionDocument>()

        `when`(sessionBindingService.isEnabled()).thenReturn(false)
        `when`(mongoTemplate.insert(anyIdem())).thenAnswer { inv -> Mono.just(inv.getArgument<IdempotencyKeyDocument>(0)) }
        `when`(guestSessionRepo.findBySessionToken("tok-op")).thenReturn(Mono.just(session))
        `when`(guestSessionRepo.findFirstByUserIdOrderByUpdatedAtDesc("123games:u1")).thenReturn(Mono.just(session))
        `when`(operatorGatewayClient.gameId()).thenReturn(2)
        `when`(operatorGatewayClient.debit(anyDebitRequest())).thenAnswer { inv ->
            val req = inv.getArgument<OperatorDebitRequest>(0)
            capturedDebit += req
            Mono.just(req.txnId)
        }
        `when`(walletTxnRepo.save(anyTxn())).thenAnswer { inv ->
            val txn = inv.getArgument<WalletTransactionDocument>(0)
            capturedTxns += txn
            Mono.just(txn)
        }
        `when`(walletEntryRepo.saveAll(anyEntries())).thenReturn(Flux.empty())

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

        StepVerifier.create(
            walletService.reserveEntryFee(
                userId = "123games:u1",
                roomId = "room_1",
                amount = 100L,
                ipAddress = "127.0.0.1",
                startAttemptId = "attempt_1",
                roundId = "match_0bcde528d4f3454787ea",
                platformSessionToken = "tok-op",
            ),
        )
            .assertNext { reservation ->
                assertThat(reservation.transactionId).startsWith("roomfee_")
            }
            .verifyComplete()

        assertThat(capturedDebit).hasSize(1)
        assertThat(capturedDebit.first().roundId).isEqualTo("match_0bcde528d4f3454787ea")
        assertThat(capturedDebit.first().description)
            .isEqualTo("Amount 100.00 debited for Ludo game round match_0bcde528d4f3454787ea lobby room_1")
        assertThat(capturedDebit.first().description).doesNotContain("roomfee_")

        assertThat(capturedTxns).hasSize(1)
        assertThat(capturedTxns.first().roundId).isEqualTo("match_0bcde528d4f3454787ea")
        assertThat(capturedTxns.first().description)
            .isEqualTo("Amount 100.00 debited for Ludo game round match_0bcde528d4f3454787ea lobby room_1")
    }

    @Test
    fun `reused reservation log uses stored match roundId in description instead of roomfee id`() {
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

        val session = GuestSessionDocument(
            sessionToken = "tok-op",
            userId = "123games:u1",
            displayName = "Player A",
            operatorToken = "tok-op",
            operatorUserId = "u1",
            operatorId = "123GAMES",
            partnerCode = "123GAMES",
            operatorCurrency = "INR",
            operatorGameId = 2,
            createdAt = fixedNow,
            updatedAt = fixedNow,
            expiresAt = fixedNow.plusSeconds(3600),
        )

        val existingTxn = WalletTransactionDocument(
            id = "roomfee_b9d1873c588c4dc886ba",
            userId = "123games:u1",
            type = WalletTransactionType.ROOM_RESERVATION,
            amount = 100L,
            currency = "INR",
            referenceId = "room_1",
            roundId = "match_0bcde528d4f3454787ea",
            description = "Amount 100.00 debited for Ludo game round match_0bcde528d4f3454787ea lobby room_1",
            idempotencyKey = "amount:100",
            createdAt = fixedNow,
        )

        val capturedDescriptions = mutableListOf<String>()

        `when`(sessionBindingService.isEnabled()).thenReturn(false)
        `when`(mongoTemplate.insert(anyIdem())).thenReturn(Mono.error(DuplicateKeyException("dup")))
        `when`(
            walletTxnRepo.findFirstByUserIdAndTypeAndReferenceIdOrderByCreatedAtDesc(
                "123games:u1",
                WalletTransactionType.ROOM_RESERVATION,
                "room_1",
            ),
        ).thenReturn(Mono.just(existingTxn))
        `when`(guestSessionRepo.findBySessionToken("tok-op")).thenReturn(Mono.just(session))
        `when`(guestSessionRepo.findFirstByUserIdOrderByUpdatedAtDesc("123games:u1")).thenReturn(Mono.just(session))
        `when`(operatorGatewayClient.gameId()).thenReturn(2)
        Mockito.doAnswer { inv ->
            capturedDescriptions += inv.getArgument<String>(5)
            Unit
        }.`when`(operatorGatewayClient).publishExistingDebitReservation(
            gameUserId = anyStr(),
            operatorUserId = anyStr(),
            operatorId = anyStr(),
            txnId = anyStr(),
            amount = anyAmount(),
            description = anyStr(),
            ip = nullableStr(),
            gameId = nullableInt(),
        )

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

        StepVerifier.create(
            walletService.reserveEntryFee(
                userId = "123games:u1",
                roomId = "room_1",
                amount = 100L,
                ipAddress = "127.0.0.1",
                startAttemptId = "attempt_1",
                roundId = "match_0bcde528d4f3454787ea",
                platformSessionToken = "tok-op",
            ),
        )
            .assertNext { reservation ->
                assertThat(reservation.transactionId).isEqualTo("roomfee_b9d1873c588c4dc886ba")
            }
            .verifyComplete()

        assertThat(capturedDescriptions).containsExactly(
            "Amount 100.00 debited for Ludo game round match_0bcde528d4f3454787ea lobby room_1",
        )
    }
}
