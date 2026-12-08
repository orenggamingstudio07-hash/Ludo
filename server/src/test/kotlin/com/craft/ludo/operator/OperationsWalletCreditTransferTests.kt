package com.craft.ludo.operator

import com.craft.ludo.identity.GuestSessionDocument
import com.craft.ludo.identity.GuestSessionRepository
import com.craft.ludo.provider.ProviderGameSdkClient
import com.craft.ludo.session.SessionBindingService
import com.craft.ludo.shared.config.AppProperties
import com.craft.ludo.shared.config.OperationsWalletProperties
import com.craft.ludo.shared.config.OperatorProperties
import com.craft.ludo.wallet.GLOBAL_PLATFORM_SETTINGS_ID
import com.craft.ludo.wallet.IdempotencyKeyDocument
import com.craft.ludo.wallet.IdempotencyKeyRepository
import com.craft.ludo.wallet.PlatformSettingsDocument
import com.craft.ludo.wallet.WalletAccountDocument
import com.craft.ludo.wallet.WalletAccountRepository
import com.craft.ludo.wallet.WalletEntryDocument
import com.craft.ludo.wallet.WalletEntryRepository
import com.craft.ludo.wallet.WalletReservation
import com.craft.ludo.wallet.WalletService
import com.craft.ludo.wallet.WalletTransactionDocument
import com.craft.ludo.wallet.WalletTransactionRepository
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.amqp.rabbit.core.RabbitTemplate
import org.springframework.core.io.buffer.DataBufferUtils
import org.springframework.data.mongodb.core.FindAndModifyOptions
import org.springframework.data.mongodb.core.ReactiveMongoTemplate
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.client.reactive.ClientHttpRequest
import org.springframework.mock.http.client.reactive.MockClientHttpRequest
import org.springframework.transaction.reactive.TransactionalOperator
import org.springframework.web.reactive.function.BodyInserter
import org.springframework.web.reactive.function.client.ClientResponse
import org.springframework.web.reactive.function.client.ExchangeFunction
import org.springframework.web.reactive.function.client.ExchangeStrategies
import org.springframework.web.reactive.function.client.WebClient
import reactor.core.publisher.Flux
import reactor.core.publisher.Mono
import reactor.test.StepVerifier
import java.nio.charset.StandardCharsets
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class OperationsWalletCreditTransferTests {
    private val mapper = jacksonObjectMapper()
    private val fixedNow = Instant.parse("2026-12-08T10:00:00Z")
    private val fixedClock = Clock.fixed(fixedNow, ZoneOffset.UTC)

    private data class RecordedHttpCall(
        val path: String,
        val internalKey: String?,
        val payload: JsonNode,
    )

    private fun capturingOperationsClient(recorded: MutableList<RecordedHttpCall>): OperationsWalletClient {
        val strategies = ExchangeStrategies.withDefaults()
        val exchange = ExchangeFunction { request ->
            val mockRequest = MockClientHttpRequest(request.method(), request.url())
            var bodyText = ""
            mockRequest.setWriteHandler { body ->
                DataBufferUtils.join(body)
                    .doOnNext { buffer ->
                        val bytes = ByteArray(buffer.readableByteCount())
                        buffer.read(bytes)
                        DataBufferUtils.release(buffer)
                        bodyText = String(bytes, StandardCharsets.UTF_8)
                    }
                    .then()
            }
            val context = object : BodyInserter.Context {
                override fun messageWriters() = strategies.messageWriters()
                override fun serverRequest() = java.util.Optional.empty<org.springframework.http.server.reactive.ServerHttpRequest>()
                override fun hints() = emptyMap<String, Any>()
            }
            @Suppress("UNCHECKED_CAST")
            val inserter = request.body() as BodyInserter<Any, ClientHttpRequest>
            inserter.insert(mockRequest, context).then(
                Mono.fromCallable {
                    recorded += RecordedHttpCall(
                        path = request.url().path,
                        internalKey = request.headers().getFirst("X-Internal-Key"),
                        payload = mapper.readTree(bodyText),
                    )
                    ClientResponse.create(HttpStatus.OK)
                        .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                        .body("""{"status":true,"message":1000}""")
                        .build()
                },
            )
        }

        val props = AppProperties(
            operator = OperatorProperties(gameId = 1001),
            operationsWallet = OperationsWalletProperties(
                enabled = true,
                baseUrl = "https://operations.oreng.in",
                internalKey = "INTERNAL_SERVICE_KEY",
            ),
        )
        return OperationsWalletClient(
            webClientBuilder = WebClient.builder().exchangeFunction(exchange),
            appProperties = props,
        )
    }

    private fun anyIdem(): IdempotencyKeyDocument {
        Mockito.any(IdempotencyKeyDocument::class.java)
        return IdempotencyKeyDocument("id", "scope", "key", fixedNow)
    }

    private fun anyTxn(): WalletTransactionDocument {
        Mockito.any(WalletTransactionDocument::class.java)
        return WalletTransactionDocument(
            id = "t",
            userId = "u",
            type = com.craft.ludo.wallet.WalletTransactionType.ROOM_RESERVATION,
            amount = 100L,
            currency = "INR",
            referenceId = "ref",
            roundId = "match_1",
            description = "d",
            idempotencyKey = "k",
            createdAt = fixedNow,
        )
    }

    private fun anyEntries(): List<WalletEntryDocument> {
        Mockito.anyList<WalletEntryDocument>()
        return emptyList()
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

    private fun eqWalletClass(): Class<WalletAccountDocument> {
        Mockito.eq(WalletAccountDocument::class.java)
        return WalletAccountDocument::class.java
    }

    @Test
    fun `operations wallet 2052 sends roundid plus bet and win on debit credit and refund`() {
        val recordedCalls = mutableListOf<RecordedHttpCall>()
        val operationsWalletClient = capturingOperationsClient(recordedCalls)

        val gatewayClient = OperatorGatewayClient(
            webClientBuilder = WebClient.builder(),
            operatorGatewayLogStream = OperatorGatewayLogStream(),
            providerGameSdkClient = mock(ProviderGameSdkClient::class.java),
            operationsWalletClient = operationsWalletClient,
            rabbitTemplate = mock(RabbitTemplate::class.java),
            appProperties = AppProperties(operator = OperatorProperties(gameId = 1001)),
        )

        val walletAccountRepo = mock(WalletAccountRepository::class.java)
        val walletTxnRepo = mock(WalletTransactionRepository::class.java)
        val walletEntryRepo = mock(WalletEntryRepository::class.java)
        val idemRepo = mock(IdempotencyKeyRepository::class.java)
        val guestSessionRepo = mock(GuestSessionRepository::class.java)
        val sessionBindingService = mock(SessionBindingService::class.java)
        val providerSdkClient = mock(ProviderGameSdkClient::class.java)
        val mongoTemplate = mock(ReactiveMongoTemplate::class.java)
        val txOperator = mock(TransactionalOperator::class.java)

        val session = GuestSessionDocument(
            sessionToken = "tok-alpha",
            userId = "alpha-test:u1",
            displayName = "Player A",
            operatorToken = "1e5e5ad8-a2b09164-b240b1f1-e1ef5c62",
            operatorUserId = "u1",
            operatorId = "ALPHA-TEST",
            partnerCode = "ALPHA-TEST",
            operatorCurrency = "INR",
            operatorGameId = 1001,
            createdAt = fixedNow,
            updatedAt = fixedNow,
            expiresAt = fixedNow.plusSeconds(3600),
        )

        `when`(sessionBindingService.isEnabled()).thenReturn(false)
        `when`(mongoTemplate.insert(anyIdem())).thenAnswer { inv -> Mono.just(inv.getArgument<IdempotencyKeyDocument>(0)) }
        `when`(mongoTemplate.findById(GLOBAL_PLATFORM_SETTINGS_ID, PlatformSettingsDocument::class.java))
            .thenReturn(Mono.just(PlatformSettingsDocument(platformFeePerPlayer = 10L)))
        `when`(
            mongoTemplate.findAndModify(
                anyQuery(),
                anyUpdate(),
                anyFindAndModify(),
                eqWalletClass(),
            ),
        ).thenReturn(
            Mono.just(WalletAccountDocument(userId = "house", availableBalance = 20L, updatedAt = fixedNow)),
        )
        `when`(guestSessionRepo.findBySessionToken("tok-alpha")).thenReturn(Mono.just(session))
        `when`(guestSessionRepo.findFirstByUserIdOrderByUpdatedAtDesc("alpha-test:u1")).thenReturn(Mono.just(session))
        `when`(walletTxnRepo.save(anyTxn())).thenAnswer { inv -> Mono.just(inv.getArgument<WalletTransactionDocument>(0)) }
        `when`(walletEntryRepo.saveAll(anyEntries())).thenReturn(Flux.empty())
        `when`(walletTxnRepo.existsById(Mockito.anyString())).thenReturn(Mono.just(false))
        `when`(txOperator.transactional(Mockito.any<Mono<Void>>())).thenAnswer { inv -> inv.getArgument<Mono<Void>>(0) }

        val walletService = WalletService(
            walletAccountRepository = walletAccountRepo,
            walletTransactionRepository = walletTxnRepo,
            walletEntryRepository = walletEntryRepo,
            idempotencyKeyRepository = idemRepo,
            guestSessionRepository = guestSessionRepo,
            sessionBindingService = sessionBindingService,
            providerGameSdkClient = providerSdkClient,
            operatorGatewayClient = gatewayClient,
            operationsWalletClient = operationsWalletClient,
            mongoTemplate = mongoTemplate,
            transactionalOperator = txOperator,
            clock = fixedClock,
            appProperties = AppProperties(
                operator = OperatorProperties(gameId = 1001),
                operationsWallet = OperationsWalletProperties(enabled = true, internalKey = "INTERNAL_SERVICE_KEY"),
            ),
        )

        val matchId = "match_8841"
        lateinit var reservation: WalletReservation
        StepVerifier.create(
            walletService.reserveEntryFee(
                userId = "alpha-test:u1",
                roomId = "room_1",
                amount = 100L,
                ipAddress = "127.0.0.1",
                startAttemptId = "attempt_1",
                roundId = matchId,
                platformSessionToken = "tok-alpha",
            ),
        )
            .assertNext { res ->
                reservation = res
                assertThat(res.roundId).isEqualTo(matchId)
            }
            .verifyComplete()

        // 1. Entry fee bet (opType 2052)
        assertThat(recordedCalls).hasSize(1)
        val betCall = recordedCalls[0]
        assertThat(betCall.path).isEqualTo("/api/v1/wallet/credit-transfer")
        assertThat(betCall.internalKey).isEqualTo("INTERNAL_SERVICE_KEY")
        assertThat(betCall.payload.get("roundid").asText()).isEqualTo(matchId)
        assertThat(betCall.payload.has("round_id")).isFalse()
        assertThat(betCall.payload.get("bet").asLong()).isEqualTo(100L)
        assertThat(betCall.payload.get("win").asLong()).isEqualTo(0L)
        assertThat(betCall.payload.get("game_type").asText()).isEqualTo("spin")
        assertThat(betCall.payload.get("ttype").asInt()).isEqualTo(1)
        assertThat(betCall.payload.get("gid").asInt()).isEqualTo(1001)
        assertThat(betCall.payload.get("partner_code").asText()).isEqualTo("ALPHA-TEST")

        // 2. Winner credit transfer (opType 2052): sends matchId in roundid, stake in bet, payout in win, game_type="spin".
        val botReservation = WalletReservation(
            userId = "bot_1",
            transactionId = "botfee_1",
            amount = 100L,
            synthetic = true,
        )
        StepVerifier.create(
            walletService.payoutWinner(
                matchId = matchId,
                winnerUserId = "alpha-test:u1",
                reservations = listOf(reservation, botReservation),
                roomId = "room_1",
            ),
        ).verifyComplete()

        assertThat(recordedCalls).hasSize(2)
        val winCall = recordedCalls[1]
        assertThat(winCall.path).isEqualTo("/api/v1/wallet/credit-transfer")
        assertThat(winCall.payload.get("roundid").asText()).isEqualTo(matchId)
        assertThat(winCall.payload.has("round_id")).isFalse()
        assertThat(winCall.payload.get("bet").asLong()).isEqualTo(100L)
        assertThat(winCall.payload.get("win").asLong()).isEqualTo(180L)
        assertThat(winCall.payload.get("game_type").asText()).isEqualTo("spin")
        assertThat(winCall.payload.get("ttype").asInt()).isEqualTo(1)

        // 3. Refund (opType 2052): sends stored matchId in roundid instead of room_1.
        StepVerifier.create(walletService.refundReservation(reservation, "room_1")).verifyComplete()

        assertThat(recordedCalls).hasSize(3)
        val refundCall = recordedCalls[2]
        assertThat(refundCall.payload.get("roundid").asText()).isEqualTo(matchId)
        assertThat(refundCall.payload.has("round_id")).isFalse()
        assertThat(refundCall.payload.get("bet").asLong()).isEqualTo(100L)
        assertThat(refundCall.payload.get("win").asLong()).isEqualTo(0L)
        assertThat(refundCall.payload.get("game_type").asText()).isEqualTo("refund")
        assertThat(refundCall.payload.get("ttype").asInt()).isEqualTo(2)

        // 4. Win-only fallback when bet_amount is absent uses game_type="bonus" and bet=0.
        StepVerifier.create(
            gatewayClient.enqueueCredit(
                OperatorCreditQueueMessage(
                    txn_id = "txn_bonus_fallback",
                    txn_ref_id = "roomfee_bonus",
                    amount = "180.00",
                    user_id = "u1",
                    game_id = "1001",
                    description = "Amount 180.00 credited for Ludo game round match_bonus winner payout",
                    ip = "127.0.0.1",
                    operatorId = "ALPHA-TEST",
                    token = "1e5e5ad8-a2b09164-b240b1f1-e1ef5c62",
                    round_id = "match_bonus",
                    bet_amount = null,
                ),
            ),
        ).verifyComplete()

        assertThat(recordedCalls).hasSize(4)
        val bonusFallbackCall = recordedCalls[3]
        assertThat(bonusFallbackCall.payload.get("roundid").asText()).isEqualTo("match_bonus")
        assertThat(bonusFallbackCall.payload.get("bet").asLong()).isEqualTo(0L)
        assertThat(bonusFallbackCall.payload.get("win").asLong()).isEqualTo(180L)
        assertThat(bonusFallbackCall.payload.get("game_type").asText()).isEqualTo("bonus")
        assertThat(bonusFallbackCall.payload.get("ttype").asInt()).isEqualTo(1)
    }
}
