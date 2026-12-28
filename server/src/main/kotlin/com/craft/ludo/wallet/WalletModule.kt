package com.craft.ludo.wallet

import com.craft.ludo.identity.SessionPrincipalResolver
import com.craft.ludo.identity.GuestSessionDocument
import com.craft.ludo.identity.GuestSessionRepository
import com.craft.ludo.operator.OperationsWalletClient
import com.craft.ludo.operator.OperatorCreditQueueMessage
import com.craft.ludo.operator.OperatorDebitRequest
import com.craft.ludo.operator.OperatorGatewayClient
import com.craft.ludo.provider.ProviderGameSdkClient
import com.craft.ludo.session.ExternalSessionBindingDocument
import com.craft.ludo.session.SessionBindingService
import com.craft.ludo.session.ValidatedSession
import com.craft.ludo.shared.api.DomainException
import com.craft.ludo.shared.config.AppProperties
import com.craft.ludo.shared.support.newId
import org.springframework.data.annotation.Id
import org.springframework.data.annotation.Version
import org.springframework.dao.DuplicateKeyException
import org.springframework.data.domain.Sort
import org.springframework.data.mongodb.core.FindAndModifyOptions
import org.springframework.data.mongodb.core.ReactiveMongoTemplate
import org.springframework.data.mongodb.core.mapping.Document
import org.springframework.data.mongodb.core.query.Criteria
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.data.mongodb.repository.ReactiveMongoRepository
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.transaction.reactive.TransactionalOperator
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PatchMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.slf4j.LoggerFactory
import reactor.core.publisher.Flux
import reactor.core.publisher.Mono
import java.math.BigDecimal
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit

enum class WalletTransactionType {
    GUEST_STARTING_BALANCE,
    ADMIN_CREDIT,
    ROOM_RESERVATION,
    ROOM_REFUND,
    MATCH_PAYOUT,
    HOUSE_RAKE,
    HOUSE_WIN,
}

@Document("wallet_accounts")
data class WalletAccountDocument(
    @Id
    val id: String = newId("wal"),
    val userId: String,
    val currency: String = "INR",
    val availableBalance: Long = 0,
    val reservedBalance: Long = 0,
    val updatedAt: Instant,
    @Version
    val version: Long? = null,
)

@Document("wallet_transactions")
data class WalletTransactionDocument(
    @Id
    val id: String = newId("txn"),
    val userId: String,
    val type: WalletTransactionType,
    val amount: Long,
    val currency: String,
    val referenceId: String,
    val roundId: String? = null,
    val description: String,
    val idempotencyKey: String?,
    val createdAt: Instant,
)

@Document("wallet_entries")
data class WalletEntryDocument(
    @Id
    val id: String = newId("entry"),
    val transactionId: String,
    val userId: String,
    val accountSide: String,
    val amount: Long,
    val createdAt: Instant,
)

@Document("idempotency_keys")
data class IdempotencyKeyDocument(
    @Id
    val id: String = newId("idem"),
    val scope: String,
    val key: String,
    val createdAt: Instant,
)

data class GameLevelConfig(
    val id: String = "",
    val name: String = "",
    val entryFee: Long = 100,
    val prizePool2p: Long? = null,
    val prizePool4p: Long? = null,
    val playerModes: List<Int> = listOf(2, 4),
    val enabled: Boolean = true,
    val sortOrder: Int = 0,
)

data class ResolvedPlatformSettings(
    val currency: String,
    val platformFeePerPlayer: Long,
    val platformFeePercent: Long = DEFAULT_PLATFORM_FEE_PERCENT,
    val gameLevels: List<GameLevelConfig>,
)

const val DEFAULT_PLATFORM_FEE_PERCENT = 10L

val DEFAULT_GAME_LEVELS: List<GameLevelConfig> = listOf(
    GameLevelConfig(id = "level_1", name = "LEVEL 1", entryFee = 100, playerModes = listOf(2, 4), enabled = true, sortOrder = 1),
    GameLevelConfig(id = "level_2", name = "LEVEL 2", entryFee = 200, playerModes = listOf(2, 4), enabled = true, sortOrder = 2),
    GameLevelConfig(id = "level_3", name = "LEVEL 3", entryFee = 500, playerModes = listOf(2, 4), enabled = true, sortOrder = 3),
    GameLevelConfig(id = "level_4", name = "LEVEL 4", entryFee = 1000, playerModes = listOf(2, 4), enabled = true, sortOrder = 4),
    GameLevelConfig(id = "level_5", name = "LEVEL 5", entryFee = 2000, playerModes = listOf(2, 4), enabled = true, sortOrder = 5),
    GameLevelConfig(id = "level_6", name = "LEVEL 6", entryFee = 3000, playerModes = listOf(2, 4), enabled = true, sortOrder = 6),
    GameLevelConfig(id = "level_7", name = "LEVEL 7", entryFee = 5000, playerModes = listOf(2, 4), enabled = true, sortOrder = 7),
)

fun calculateLevelPrizePool(
    entryFee: Long,
    maxPlayers: Int,
    platformFeePercent: Long = DEFAULT_PLATFORM_FEE_PERCENT,
): Long {
    val safeEntry = entryFee.coerceAtLeast(0L)
    val safePlayers = maxPlayers.coerceAtLeast(0)
    val safePercent = platformFeePercent.coerceIn(0L, 100L)
    val grossPot = safeEntry * safePlayers
    val totalFee = ((grossPot * safePercent) + 50L) / 100L
    return (grossPot - totalFee).coerceAtLeast(0L)
}

fun resolveLevelPrizePool(
    level: GameLevelConfig,
    maxPlayers: Int,
    platformFeePercent: Long = DEFAULT_PLATFORM_FEE_PERCENT,
): Long {
    val custom = when (maxPlayers) {
        2 -> level.prizePool2p
        4 -> level.prizePool4p
        else -> null
    }
    if (custom != null && custom >= 0L) {
        return custom
    }
    return calculateLevelPrizePool(level.entryFee, maxPlayers, platformFeePercent)
}

fun normalizeGameLevels(levels: List<GameLevelConfig>?): List<GameLevelConfig> {
    if (levels.isNullOrEmpty()) {
        return DEFAULT_GAME_LEVELS
    }
    return levels
        .mapIndexed { index, level ->
            val safeModes = level.playerModes.filter { it == 2 || it == 4 }.distinct().sorted()
            val safeEntry = if (level.entryFee > 0) level.entryFee else 100L
            val safeName = level.name.trim().ifEmpty { "LEVEL ${index + 1}" }
            val safeId = level.id.trim().ifEmpty { "level_${index + 1}" }
            val safeOrder = if (level.sortOrder > 0) level.sortOrder else index + 1
            GameLevelConfig(
                id = safeId,
                name = safeName,
                entryFee = safeEntry,
                prizePool2p = level.prizePool2p?.takeIf { it >= 0L },
                prizePool4p = level.prizePool4p?.takeIf { it >= 0L },
                playerModes = if (safeModes.isEmpty()) listOf(2, 4) else safeModes,
                enabled = level.enabled,
                sortOrder = safeOrder,
            )
        }
        .sortedBy { it.sortOrder }
}

@Document("platform_settings")
data class PlatformSettingsDocument(
    @Id
    val id: String = GLOBAL_PLATFORM_SETTINGS_ID,
    val platformFeePerPlayer: Long = 10,
    val platformFeePercent: Long? = null,
    val gameLevels: List<GameLevelConfig>? = null,
    val updatedAt: Instant = Instant.EPOCH,
) {
    fun effectiveFeePercent(defaultPercent: Long = DEFAULT_PLATFORM_FEE_PERCENT): Long =
        (platformFeePercent ?: defaultPercent).coerceIn(0L, 100L)
}

const val GLOBAL_PLATFORM_SETTINGS_ID = "global"

interface WalletAccountRepository : ReactiveMongoRepository<WalletAccountDocument, String> {
    fun findByUserId(userId: String): Mono<WalletAccountDocument>
}

interface WalletTransactionRepository : ReactiveMongoRepository<WalletTransactionDocument, String> {
    fun findByUserId(userId: String, sort: Sort): Flux<WalletTransactionDocument>
    fun findByUserIdAndCreatedAtGreaterThanEqual(
        userId: String,
        since: Instant,
        sort: Sort,
    ): Flux<WalletTransactionDocument>
    fun existsByUserId(userId: String): Mono<Boolean>
    fun findFirstByUserIdAndTypeAndReferenceIdOrderByCreatedAtDesc(
        userId: String,
        type: WalletTransactionType,
        referenceId: String,
    ): Mono<WalletTransactionDocument>
}

interface WalletEntryRepository : ReactiveMongoRepository<WalletEntryDocument, String>

interface IdempotencyKeyRepository : ReactiveMongoRepository<IdempotencyKeyDocument, String> {
    fun existsByScopeAndKey(scope: String, key: String): Mono<Boolean>
}

data class WalletOverviewResponse(
    val userId: String,
    val currency: String,
    val availableBalance: Long,
    val reservedBalance: Long,
    val transactions: List<WalletTransactionDocument>,
)

data class AdminCreditRequest(
    val userId: String,
    val amount: Long,
    val reason: String,
    val idempotencyKey: String? = null,
)

data class WalletReservation(
    val userId: String,
    val transactionId: String,
    val amount: Long,
    val synthetic: Boolean = false,
    val externalDebitTransactionId: String? = null,
    val externalDebitConfirmed: Boolean = false,
    val operatorToken: String? = null,
    val operatorUserId: String? = null,
    val operatorId: String? = null,
    val ipAddress: String? = null,
    val gameId: Int? = null,
    val roundId: String? = null,
)

internal fun calculateWinnerLedgerPayoutAmount(
    winnerUserId: String,
    paidReservations: List<WalletReservation>,
    platformFeePercent: Long,
): Long {
    val potAmount = paidReservations.sumOf { it.amount }
    val rakeAmount = calculatePlatformFeeAmount(paidReservations, platformFeePercent)
    val winnerPayoutAmount = potAmount - rakeAmount
    val winnerReservation = paidReservations.lastOrNull { it.userId == winnerUserId }
    val winnerUsesOperatorWallet = winnerReservation?.operatorUserId != null ||
        winnerReservation?.operatorToken != null ||
        winnerReservation?.operatorId != null
    val winnerHasConfirmedExternalDebit = winnerReservation?.externalDebitTransactionId != null &&
        winnerReservation.externalDebitConfirmed

    return if (winnerUsesOperatorWallet && !winnerHasConfirmedExternalDebit) {
        0L
    } else if (winnerHasConfirmedExternalDebit) {
        winnerPayoutAmount
    } else {
        winnerPayoutAmount
    }
}

internal fun calculatePlatformFeeAmount(
    reservations: List<WalletReservation>,
    platformFeePercent: Long,
): Long {
    val safePercent = platformFeePercent.coerceIn(0L, 100L)
    if (safePercent <= 0) {
        return 0L
    }

    val potAmount = reservations
        .filter { it.amount > 0 }
        .sumOf { it.amount }
    if (potAmount <= 0L) {
        return 0L
    }

    // Percentage cut applies across every seat in the pot, including synthetic bot entries.
    val requestedFee = ((potAmount * safePercent) + 50L) / 100L

    return minOf(requestedFee, potAmount)
}

internal fun calculateHouseWinAmount(reservations: List<WalletReservation>): Long {
    return reservations
        .filter { reservation -> reservation.amount > 0 && !reservation.synthetic }
        .sumOf { it.amount }
}

internal fun calculateRakeAmount(
    potAmount: Long,
    payoutRakeBasisPoints: Int,
): Long {
    if (payoutRakeBasisPoints == 0) return 0

    return (potAmount * payoutRakeBasisPoints) / 10_000
}

@org.springframework.stereotype.Service
class WalletService(
    private val walletAccountRepository: WalletAccountRepository,
    private val walletTransactionRepository: WalletTransactionRepository,
    private val walletEntryRepository: WalletEntryRepository,
    private val idempotencyKeyRepository: IdempotencyKeyRepository,
    private val guestSessionRepository: GuestSessionRepository,
    private val sessionBindingService: SessionBindingService,
    private val providerGameSdkClient: ProviderGameSdkClient,
    private val operatorGatewayClient: OperatorGatewayClient,
    private val operationsWalletClient: OperationsWalletClient,
    private val mongoTemplate: ReactiveMongoTemplate,
    private val transactionalOperator: TransactionalOperator,
    private val clock: Clock,
    appProperties: AppProperties,
) {
    private val log = LoggerFactory.getLogger(WalletService::class.java)
    private val walletCurrency = appProperties.wallet.currency.trim().uppercase()
    private val guestStartingBalance = appProperties.wallet.guestStartingBalance
    private val defaultPlatformFeePerPlayer = appProperties.wallet.platformFeePerPlayer
    private val defaultPlatformFeePercent = appProperties.wallet.platformFeePercent.coerceIn(0L, 100L)
    private val houseUserId = appProperties.wallet.houseUserId.trim()

    init {
        require(walletCurrency.isNotBlank()) { "app.wallet.currency must not be blank." }
        require(guestStartingBalance >= 0) { "app.wallet.guest-starting-balance must not be negative." }
        require(defaultPlatformFeePerPlayer >= 0) {
            "app.wallet.platform-fee-per-player must not be negative."
        }
        require(houseUserId.isNotBlank()) { "app.wallet.house-user-id must not be blank." }
    }

    fun initializeGuestWallet(userId: String): Mono<WalletAccountDocument> {
        val now = Instant.now(clock)
        return walletAccountRepository.findByUserId(userId)
            .switchIfEmpty(
                Mono.defer {
                    val newAccount = WalletAccountDocument(
                        userId = userId,
                        currency = walletCurrency,
                        availableBalance = guestStartingBalance,
                        reservedBalance = 0L,
                        updatedAt = now,
                    )

                    walletAccountRepository.save(newAccount)
                        .flatMap { createdAccount ->
                            if (guestStartingBalance <= 0) {
                                Mono.just(createdAccount)
                            } else {
                                persistLedger(
                                    userId = userId,
                                    amount = guestStartingBalance,
                                    type = WalletTransactionType.GUEST_STARTING_BALANCE,
                                    referenceId = userId,
                                    description = "Guest starting balance",
                                    idempotencyKey = "seed:$userId",
                                ).thenReturn(createdAccount)
                            }
                        }
                },
            )
    }

    fun ensureAccount(userId: String): Mono<WalletAccountDocument> {
        val now = Instant.now(clock)
        val query = Query.query(Criteria.where("userId").`is`(userId))
        val update = Update()
            .setOnInsert("id", newId("wal"))
            .setOnInsert("userId", userId)
            .setOnInsert("currency", walletCurrency)
            .setOnInsert("availableBalance", 0L)
            .setOnInsert("reservedBalance", 0L)
            .setOnInsert("updatedAt", now)

        return mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().upsert(true).returnNew(true),
            WalletAccountDocument::class.java,
        )
    }

    fun initializeOperatorWallet(
        userId: String,
        balance: BigDecimal,
        currency: String,
    ): Mono<WalletAccountDocument> {
        val now = Instant.now(clock)
        val query = Query.query(Criteria.where("userId").`is`(userId))
        val update = Update()
            .setOnInsert("id", newId("wal"))
            .setOnInsert("userId", userId)
            .set("currency", currency.trim().uppercase().ifBlank { walletCurrency })
            .set("availableBalance", balance.toWalletAmount())
            .set("reservedBalance", 0L)
            .set("updatedAt", now)

        return mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().upsert(true).returnNew(true),
            WalletAccountDocument::class.java,
        )
    }

    fun getOverview(userId: String, platformSessionToken: String? = null): Mono<WalletOverviewResponse> {
        val historyCutoff = Instant.now(clock).minus(Duration.ofDays(7))
        return refreshOperatorWalletBalance(userId, platformSessionToken)
            .onErrorResume { error -> recoverWalletOverviewAccount(userId, error) }
            .switchIfEmpty(recoverWalletOverviewAccount(userId))
            .flatMap { account ->
                walletTransactionRepository.findByUserIdAndCreatedAtGreaterThanEqual(
                    userId,
                    historyCutoff,
                    Sort.by(Sort.Direction.DESC, "createdAt"),
                )
                    .collectList()
                    .map { transactions ->
                        WalletOverviewResponse(
                            userId = userId,
                            currency = account.currency,
                            availableBalance = account.availableBalance,
                            reservedBalance = account.reservedBalance,
                            transactions = transactions,
                        )
                    }
            }
    }

    /**
     * Soft balance gate used before seating a player in a lobby.
     * Refreshes operator balance when available; never debits.
     */
    fun requireSufficientBalance(
        userId: String,
        amount: Long,
        platformSessionToken: String? = null,
    ): Mono<WalletAccountDocument> {
        require(amount > 0) { "Required balance amount must be positive." }

        return isOperatorIdentityUser(userId, platformSessionToken)
            .flatMap { isOperator ->
                if (isOperator && (operationsWalletClient.isEnabled() || sessionBindingService.isEnabled())) {
                    refreshOperatorWalletBalance(userId, platformSessionToken)
                        .switchIfEmpty(
                            Mono.error(
                                DomainException(
                                    HttpStatus.UNAUTHORIZED,
                                    "Operator wallet session is invalid or expired. Please re-launch from the operator.",
                                ),
                            ),
                        )
                } else {
                    refreshOperatorWalletBalance(userId, platformSessionToken)
                        .onErrorResume { error -> recoverWalletOverviewAccount(userId, error) }
                        .switchIfEmpty(recoverWalletOverviewAccount(userId))
                }
            }
            .flatMap { account ->
                if (account.availableBalance < amount) {
                    Mono.error(
                        DomainException(
                            HttpStatus.PAYMENT_REQUIRED,
                            "Insufficient wallet balance. You need $amount coins to join. Current balance: ${account.availableBalance}.",
                        ),
                    )
                } else {
                    Mono.just(account)
                }
            }
    }

    private fun ensureGuestWalletBalance(userId: String): Mono<WalletAccountDocument> {
        return initializeGuestWallet(userId)
            .flatMap { account ->
                if (
                    userId == houseUserId ||
                    guestStartingBalance <= 0 ||
                    account.availableBalance > 0 ||
                    account.reservedBalance > 0
                ) {
                    Mono.just(account)
                } else {
                    walletTransactionRepository.existsByUserId(userId)
                        .flatMap { hasTransactions ->
                            if (hasTransactions) {
                                Mono.just(account)
                            } else {
                                val scope = "wallet:guest-reseed:$userId"
                                claimIdempotency(scope, "reseed")
                                    .then(adjustBalances(userId, guestStartingBalance, 0))
                                    .flatMap { updatedAccount ->
                                        persistLedger(
                                            userId = userId,
                                            amount = guestStartingBalance,
                                            type = WalletTransactionType.GUEST_STARTING_BALANCE,
                                            referenceId = userId,
                                            description = "Guest starting balance",
                                            idempotencyKey = "reseed:$userId",
                                        ).thenReturn(updatedAccount)
                                    }
                                    .onErrorResume(DomainException::class.java) { error ->
                                        if (error.status == HttpStatus.CONFLICT) {
                                            ensureAccount(userId)
                                        } else {
                                            Mono.error(error)
                                        }
                                    }
                            }
                        }
                }
            }
    }

    fun adminCredit(request: AdminCreditRequest): Mono<WalletOverviewResponse> {
        require(request.amount > 0) { "Admin credit amount must be positive." }

        val scope = "wallet:admin-credit:${request.userId}"
        val workflow = claimIdempotency(scope, request.idempotencyKey)
            .then(adjustBalances(request.userId, request.amount, 0))
            .flatMap { account ->
                persistLedger(
                    userId = request.userId,
                    amount = request.amount,
                    type = WalletTransactionType.ADMIN_CREDIT,
                    referenceId = newId("admin_credit"),
                    description = request.reason,
                    idempotencyKey = request.idempotencyKey,
                ).thenReturn(account)
            }
            .then(getOverview(request.userId))

        return transactionalOperator.transactional(workflow)
    }

    fun reserveEntryFee(
        userId: String,
        roomId: String,
        amount: Long,
        ipAddress: String?,
        startAttemptId: String? = null,
        roundId: String? = null,
        platformSessionToken: String? = null,
    ): Mono<WalletReservation> {
        require(amount > 0) { "Entry fee amount must be positive." }

        val transactionId = newId("roomfee")
        log.info(
            "Ludo entry fee reservation requested userId={} roomId={} amount={} transactionId={} startAttemptId={} roundId={}",
            userId,
            roomId,
            amount,
            transactionId,
            startAttemptId,
            roundId ?: roomId,
        )
        return createEntryFeeReservation(
            userId = userId,
            roomId = roomId,
            amount = amount,
            ipAddress = ipAddress,
            transactionId = transactionId,
            startAttemptId = startAttemptId,
            roundId = roundId ?: roomId,
            platformSessionToken = platformSessionToken,
        )
    }

    private fun createEntryFeeReservation(
        userId: String,
        roomId: String,
        amount: Long,
        ipAddress: String?,
        transactionId: String,
        startAttemptId: String? = null,
        roundId: String = roomId,
        platformSessionToken: String? = null,
    ): Mono<WalletReservation> {
        // Include startAttemptId so a failed start can retry without getting stuck on a stale idempotency key.
        val attemptKey = startAttemptId?.takeIf { it.isNotBlank() } ?: transactionId
        val idempotencyScope = "wallet:room-reservation:$roomId:$userId:$attemptKey"
        val reservationKey = "amount:$amount"

        return claimIdempotency(idempotencyScope, reservationKey)
            .then(
                resolveOperatorSession(userId, platformSessionToken)
            .flatMap { operatorSession ->
                val operatorUserId = operatorSession.operatorUserId?.trim()?.takeIf { it.isNotEmpty() }
                    ?: operatorSession.userId.trim().takeIf { it.isNotEmpty() }
                val operatorId = operatorSession.operatorId?.trim()?.takeIf { it.isNotEmpty() }
                val operatorToken = operatorSession.operatorToken?.trim()?.takeIf { it.isNotEmpty() }
                    ?: platformSessionToken?.trim()?.takeIf { it.isNotEmpty() }

                if (operatorToken.isNullOrBlank() || operatorUserId.isNullOrBlank() || operatorId.isNullOrBlank()) {
                    return@flatMap Mono.error(
                        DomainException(
                            HttpStatus.UNAUTHORIZED,
                            "Operator wallet session is incomplete. Please re-launch from the operator.",
                        ),
                    )
                }

                val debitTransactionId = transactionId
                val debitDescription = ludoDebitStatement(amount, roundId, roomId)
                log.info(
                    "Ludo operator entry fee debit requested userId={} operatorUserId={} operatorId={} roomId={} roundId={} amount={} transactionId={} description={}",
                    userId,
                    operatorUserId,
                    operatorId,
                    roomId,
                    roundId,
                    amount,
                    debitTransactionId,
                    debitDescription,
                )
                operatorGatewayClient.debit(
                    OperatorDebitRequest(
                        gameUserId = userId,
                        txnId = debitTransactionId,
                        amount = amount.toExternalAmount(),
                        description = debitDescription,
                        ip = ipAddress ?: "0.0.0.0",
                        gameId = operatorSession.operatorGameId ?: operatorGatewayClient.gameId(),
                        userId = operatorUserId,
                        operatorId = operatorId,
                        token = operatorToken,
                        betId = "BT:$debitTransactionId:$operatorUserId:$operatorId",
                        roundId = roundId,
                        tableId = roomId,
                    ),
                )
                    .doOnError { error ->
                        log.error(
                            "Operator entry fee debit failed userId={} operatorUserId={} operatorId={} roomId={} amount={} gameId={} transactionId={} reason={}",
                            userId,
                            operatorSession.operatorUserId,
                            operatorSession.operatorId,
                            roomId,
                            amount,
                            operatorSession.operatorGameId ?: operatorGatewayClient.gameId(),
                            debitTransactionId,
                            error.message ?: error.javaClass.simpleName,
                            error,
                        )
                    }
                    .onErrorResume { error ->
                        releaseIdempotency(idempotencyScope, reservationKey)
                            .then(Mono.error(error))
                    }
                    .then(
                        persistLedger(
                            userId = userId,
                            amount = amount,
                            type = WalletTransactionType.ROOM_RESERVATION,
                            referenceId = roomId,
                            description = debitDescription,
                            idempotencyKey = reservationKey,
                            transactionIdOverride = transactionId,
                            roundId = roundId,
                        ).thenReturn(
                            WalletReservation(
                                userId = userId,
                                transactionId = transactionId,
                                amount = amount,
                                externalDebitTransactionId = debitTransactionId,
                                externalDebitConfirmed = true,
                                operatorToken = operatorToken,
                                operatorUserId = operatorUserId,
                                operatorId = operatorId,
                                ipAddress = ipAddress ?: "0.0.0.0",
                                gameId = operatorSession.operatorGameId ?: operatorGatewayClient.gameId(),
                                roundId = roundId,
                            ),
                        )
                    )
            }
            .switchIfEmpty(
                Mono.defer {
                    isOperatorIdentityUser(userId, platformSessionToken)
                        .flatMap { isOperator ->
                            if (isOperator) {
                                releaseIdempotency(idempotencyScope, reservationKey)
                                    .then(
                                        Mono.error<WalletReservation>(
                                            DomainException(
                                                HttpStatus.UNAUTHORIZED,
                                                "Operator wallet session is invalid or expired. Please re-launch from the operator.",
                                            ),
                                        ),
                                    )
                            } else {
                                val workflow = adjustBalances(userId, -amount, amount)
                                    .switchIfEmpty(Mono.error(DomainException(HttpStatus.CONFLICT, "Insufficient wallet balance.")))
                                    .flatMap {
                                        persistLedger(
                                            userId = userId,
                                            amount = amount,
                                            type = WalletTransactionType.ROOM_RESERVATION,
                                            referenceId = roomId,
                                            description = ludoDebitStatement(amount, roundId, roomId),
                                            idempotencyKey = reservationKey,
                                            transactionIdOverride = transactionId,
                                            roundId = roundId,
                                        ).thenReturn(WalletReservation(userId, transactionId, amount, roundId = roundId))
                                    }

                                transactionalOperator.transactional(workflow)
                                    .onErrorResume { error ->
                                        releaseIdempotency(idempotencyScope, reservationKey)
                                            .then(Mono.error(error))
                                    }
                            }
                        }
                },
            )
            )
            .onErrorResume(DomainException::class.java) { error ->
                if (error.status != HttpStatus.CONFLICT || !error.message.orEmpty().contains("Duplicate idempotency key")) {
                    return@onErrorResume Mono.error(error)
                }

                awaitExistingRoomReservation(userId, roomId, amount, attemptsRemaining = 10)
            }
    }

    private fun awaitExistingRoomReservation(
        userId: String,
        roomId: String,
        amount: Long,
        attemptsRemaining: Int,
    ): Mono<WalletReservation> {
        return findExistingRoomReservation(userId, roomId, amount)
            .switchIfEmpty(
                if (attemptsRemaining <= 0) {
                    Mono.error(
                        DomainException(
                            HttpStatus.CONFLICT,
                            "Entry fee reservation is already in progress for room $roomId.",
                        ),
                    )
                } else {
                    Mono.delay(Duration.ofMillis(100))
                        .then(awaitExistingRoomReservation(userId, roomId, amount, attemptsRemaining - 1))
                },
            )
    }

    private fun findExistingRoomReservation(
        userId: String,
        roomId: String,
        amount: Long,
    ): Mono<WalletReservation> {
        return walletTransactionRepository
            .findFirstByUserIdAndTypeAndReferenceIdOrderByCreatedAtDesc(
                userId,
                WalletTransactionType.ROOM_RESERVATION,
                roomId,
            )
            .filter { transaction -> transaction.amount == amount }
            .flatMap { transaction ->
                operatorSessionForUser(userId)
                    .map { operatorSession ->
                        operatorGatewayClient.publishExistingDebitReservation(
                            gameUserId = userId,
                            operatorUserId = operatorSession.operatorUserId!!,
                            operatorId = operatorSession.operatorId!!,
                            txnId = transaction.id,
                            amount = amount.toExternalAmount(),
                            description = ludoDebitStatement(amount, transaction.roundId ?: roomId, roomId),
                            ip = "0.0.0.0",
                            gameId = operatorSession.operatorGameId ?: operatorGatewayClient.gameId(),
                        )
                        WalletReservation(
                            userId = userId,
                            transactionId = transaction.id,
                            amount = amount,
                            externalDebitTransactionId = transaction.id,
                            externalDebitConfirmed = true,
                            operatorToken = operatorSession.operatorToken,
                            operatorUserId = operatorSession.operatorUserId,
                            operatorId = operatorSession.operatorId,
                            ipAddress = "0.0.0.0",
                            gameId = operatorSession.operatorGameId ?: operatorGatewayClient.gameId(),
                            roundId = transaction.roundId ?: roomId,
                        )
                    }
                    .defaultIfEmpty(WalletReservation(userId, transaction.id, amount, roundId = transaction.roundId ?: roomId))
            }
    }

    fun refundReservation(reservation: WalletReservation, roomId: String): Mono<Void> {
        val hasConfirmedExternalDebit = reservation.externalDebitTransactionId != null &&
            reservation.externalDebitConfirmed
        val resolvedRoundId = reservation.roundId?.trim()?.takeIf { it.isNotEmpty() } ?: roomId
        val refundTxnId = "rfd_${reservation.transactionId}"
        val refundScope = "wallet:room-refund:${reservation.transactionId}"
        val refundKey = "refund"

        return walletTransactionRepository.existsById(refundTxnId)
            .flatMap { alreadyRefunded ->
                if (alreadyRefunded) {
                    return@flatMap Mono.empty()
                }

                claimIdempotency(refundScope, refundKey)
                    .then(
                        if (hasConfirmedExternalDebit) {
                            enqueueExternalCreditIfNeeded(
                                reservation = reservation,
                                amount = reservation.amount,
                                txnId = refundTxnId,
                                description = ludoCreditStatement(reservation.amount, resolvedRoundId, "refund", roomId),
                                roundId = resolvedRoundId,
                            ).then(
                                persistLedger(
                                    userId = reservation.userId,
                                    amount = reservation.amount,
                                    type = WalletTransactionType.ROOM_REFUND,
                                    referenceId = roomId,
                                    description = ludoCreditStatement(reservation.amount, resolvedRoundId, "refund", roomId),
                                    idempotencyKey = reservation.transactionId,
                                    transactionIdOverride = refundTxnId,
                                    roundId = resolvedRoundId,
                                ),
                            )
                        } else {
                            val localWorkflow = adjustBalances(
                                reservation.userId,
                                reservation.amount,
                                -reservation.amount,
                            )
                                .switchIfEmpty(
                                    Mono.error(
                                        DomainException(
                                            HttpStatus.CONFLICT,
                                            "Reserved balance not available for refund.",
                                        ),
                                    ),
                                )
                                .then(
                                    persistLedger(
                                        userId = reservation.userId,
                                        amount = reservation.amount,
                                        type = WalletTransactionType.ROOM_REFUND,
                                        referenceId = roomId,
                                        description = ludoCreditStatement(reservation.amount, resolvedRoundId, "refund", roomId),
                                        idempotencyKey = reservation.transactionId,
                                        transactionIdOverride = refundTxnId,
                                        roundId = resolvedRoundId,
                                    ),
                                )
                            transactionalOperator.transactional(localWorkflow.then())
                        },
                    )
                    .onErrorResume { error ->
                        if (error is DomainException &&
                            error.status == HttpStatus.CONFLICT &&
                            error.message.contains("Duplicate idempotency key")
                        ) {
                            return@onErrorResume walletTransactionRepository.existsById(refundTxnId)
                                .flatMap { exists ->
                                    if (exists) Mono.empty() else Mono.error(error)
                                }
                        }
                        releaseIdempotency(refundScope, refundKey)
                            .then(Mono.error(error))
                    }
            }
    }

    fun payoutWinner(
        matchId: String,
        winnerUserId: String,
        reservations: List<WalletReservation>,
        roomId: String? = null,
        prizePoolOverride: Long? = null,
    ): Mono<Void> {
        return resolvePlatformFeePercent().flatMap { platformFeePercent ->
            payoutWinnerWithFee(matchId, winnerUserId, reservations, platformFeePercent, roomId, prizePoolOverride)
        }
    }

    fun resolvePlatformFeePerPlayer(): Mono<Long> {
        return mongoTemplate.findById(GLOBAL_PLATFORM_SETTINGS_ID, PlatformSettingsDocument::class.java)
            .map { settings -> settings.platformFeePerPlayer.coerceAtLeast(0) }
            .defaultIfEmpty(defaultPlatformFeePerPlayer.coerceAtLeast(0))
    }

    fun resolvePlatformFeePercent(): Mono<Long> {
        return mongoTemplate.findById(GLOBAL_PLATFORM_SETTINGS_ID, PlatformSettingsDocument::class.java)
            .map { settings -> settings.effectiveFeePercent(defaultPlatformFeePercent) }
            .defaultIfEmpty(defaultPlatformFeePercent)
    }

    fun resolvePlatformSettings(): Mono<ResolvedPlatformSettings> {
        return mongoTemplate.findById(GLOBAL_PLATFORM_SETTINGS_ID, PlatformSettingsDocument::class.java)
            .map { settings ->
                ResolvedPlatformSettings(
                    currency = walletCurrency,
                    platformFeePerPlayer = settings.platformFeePerPlayer.coerceAtLeast(0),
                    platformFeePercent = settings.effectiveFeePercent(defaultPlatformFeePercent),
                    gameLevels = normalizeGameLevels(settings.gameLevels),
                )
            }
            .defaultIfEmpty(
                ResolvedPlatformSettings(
                    currency = walletCurrency,
                    platformFeePerPlayer = defaultPlatformFeePerPlayer.coerceAtLeast(0),
                    platformFeePercent = defaultPlatformFeePercent,
                    gameLevels = DEFAULT_GAME_LEVELS,
                ),
            )
    }

    private fun payoutWinnerWithFee(
        matchId: String,
        winnerUserId: String,
        reservations: List<WalletReservation>,
        platformFeePercent: Long,
        roomId: String? = null,
        prizePoolOverride: Long? = null,
    ): Mono<Void> {
        val paidReservations = reservations.filter { it.amount > 0 }
        val realPaidReservations = paidReservations.filterNot { it.synthetic }
        val externallyDebitedReservations = realPaidReservations.filter { reservation ->
            reservation.externalDebitTransactionId != null && reservation.externalDebitConfirmed
        }
        val localPaidReservations = realPaidReservations - externallyDebitedReservations.toSet()
        val potAmount = paidReservations.sumOf { it.amount }
        val confirmedExternalPotAmount = externallyDebitedReservations.sumOf { it.amount }
        if (potAmount <= 0) return Mono.empty()
        val winnerReservation = paidReservations.lastOrNull { it.userId == winnerUserId }
        val winnerIsSynthetic = winnerReservation?.synthetic == true
        // Bot/synthetic winners cannot receive payouts; the platform keeps the pot.
        val isHouseWinner = winnerUserId == houseUserId || winnerIsSynthetic
        val validOverride = prizePoolOverride?.takeIf { it >= 0L }
        val rakeAmount = when {
            isHouseWinner -> 0L
            validOverride != null -> (potAmount - validOverride).coerceAtLeast(0L)
            else -> calculatePlatformFeeAmount(paidReservations, platformFeePercent)
        }
        val winnerUsesOperatorWallet = winnerReservation?.operatorUserId != null ||
            winnerReservation?.operatorToken != null ||
            winnerReservation?.operatorId != null
        val winnerHasConfirmedExternalDebit = winnerReservation?.externalDebitTransactionId != null &&
            winnerReservation.externalDebitConfirmed
        val winnerLedgerPayoutAmount = when {
            isHouseWinner -> calculateHouseWinAmount(paidReservations)
            validOverride != null -> if (winnerUsesOperatorWallet && !winnerHasConfirmedExternalDebit) 0L else validOverride
            else -> calculateWinnerLedgerPayoutAmount(
                winnerUserId = winnerUserId,
                paidReservations = paidReservations,
                platformFeePercent = platformFeePercent,
            )
        }
        log.info(
            "Ludo wallet settlement requested matchId={} winnerUserId={} houseWinner={} platformFeePercent={} rakeAmount={} reservations={} realReservations={} confirmedExternalReservations={} potAmount={} confirmedExternalPotAmount={} winnerUsesOperatorWallet={} winnerHasConfirmedExternalDebit={} payoutAmount={}",
            matchId,
            winnerUserId,
            isHouseWinner,
            platformFeePercent,
            rakeAmount,
            paidReservations.size,
            realPaidReservations.size,
            externallyDebitedReservations.size,
            potAmount,
            confirmedExternalPotAmount,
            winnerUsesOperatorWallet,
            winnerHasConfirmedExternalDebit,
            winnerLedgerPayoutAmount,
        )

        val workflow = claimIdempotency("wallet:settlement:$matchId", matchId)
            .thenMany(
                Flux.fromIterable(localPaidReservations).concatMap { reservation ->
                    adjustBalances(reservation.userId, 0, -reservation.amount)
                        .switchIfEmpty(
                            Mono.error(
                                DomainException(
                                    HttpStatus.CONFLICT,
                                    "Reserved balance release failed for user ${reservation.userId}.",
                                ),
                            ),
                    )
                },
            )
            .then(
                when {
                    isHouseWinner -> persistHouseWin(matchId, winnerLedgerPayoutAmount)
                    winnerLedgerPayoutAmount <= 0 -> Mono.empty()
                    else -> persistWinnerPayout(matchId, winnerUserId, winnerLedgerPayoutAmount, roomId)
                },
            )
            .then(persistHouseRake(matchId, rakeAmount))

        // The operator credit runs only once the ledger has committed. While the
        // credit lived inside the transaction, an unreachable operator API rolled the whole
        // settlement back, so a genuine win never reached wallet history.
        return transactionalOperator.transactional(workflow.then())
            .then(
                Mono.defer {
                    if (isHouseWinner || winnerLedgerPayoutAmount <= 0) {
                        return@defer Mono.empty<Void>()
                    }

                    enqueueWinnerExternalCreditIfNeeded(
                        matchId,
                        winnerUserId,
                        winnerLedgerPayoutAmount,
                        externallyDebitedReservations,
                    ).onErrorResume { error ->
                        log.error(
                            "Operator winner credit API failed after the payout was recorded; " +
                                "manual replay required matchId={} winnerUserId={} amount={} reason={}",
                            matchId,
                            winnerUserId,
                            winnerLedgerPayoutAmount,
                            error.message ?: error.javaClass.simpleName,
                            error,
                        )
                        Mono.empty()
                    }
                },
            )
    }

    private fun adjustBalances(
        userId: String,
        availableDelta: Long,
        reservedDelta: Long,
    ): Mono<WalletAccountDocument> {
        val criteria = Criteria.where("userId").`is`(userId)
        if (availableDelta < 0) {
            criteria.and("availableBalance").gte(-availableDelta)
        }
        if (reservedDelta < 0) {
            criteria.and("reservedBalance").gte(-reservedDelta)
        }

        val update = Update()
            .inc("availableBalance", availableDelta)
            .inc("reservedBalance", reservedDelta)
            .set("updatedAt", Instant.now(clock))
            .setOnInsert("id", newId("wal"))
            .setOnInsert("userId", userId)
            .setOnInsert("currency", walletCurrency)

        return mongoTemplate.findAndModify(
            Query.query(criteria),
            update,
            FindAndModifyOptions.options().upsert(true).returnNew(true),
            WalletAccountDocument::class.java,
        )
    }

    private fun persistLedger(
        userId: String,
        amount: Long,
        type: WalletTransactionType,
        referenceId: String,
        description: String,
        idempotencyKey: String?,
        transactionIdOverride: String? = null,
        roundId: String? = null,
    ): Mono<Void> {
        val now = Instant.now(clock)
        val transactionId = if (
            type == WalletTransactionType.ROOM_RESERVATION &&
            transactionIdOverride?.startsWith("roomfee:") == true
        ) {
            val correctedId = newId("roomfee")
            log.error(
                "Corrected legacy room reservation transaction id userId={} referenceId={} legacyTransactionId={} correctedTransactionId={}",
                userId,
                referenceId,
                transactionIdOverride,
                correctedId,
            )
            correctedId
        } else {
            transactionIdOverride ?: newId("txn")
        }
        val transaction = WalletTransactionDocument(
            id = transactionId,
            userId = userId,
            type = type,
            amount = amount,
            currency = walletCurrency,
            referenceId = referenceId,
            roundId = roundId,
            description = description,
            idempotencyKey = idempotencyKey,
            createdAt = now,
        )

        val entries = listOf(
            WalletEntryDocument(
                transactionId = transaction.id,
                userId = userId,
                accountSide = if (
                    type == WalletTransactionType.MATCH_PAYOUT ||
                    type == WalletTransactionType.ADMIN_CREDIT ||
                    type == WalletTransactionType.HOUSE_RAKE ||
                    type == WalletTransactionType.HOUSE_WIN
                ) {
                    "AVAILABLE_CREDIT"
                } else {
                    "ENTRY"
                },
                amount = amount,
                createdAt = now,
            ),
        )

        return walletTransactionRepository.save(transaction)
            .thenMany(walletEntryRepository.saveAll(entries))
            .then()
    }

    private fun claimIdempotency(scope: String, idempotencyKey: String?): Mono<Void> {
        if (idempotencyKey.isNullOrBlank()) return Mono.empty()

        return mongoTemplate.insert(
            IdempotencyKeyDocument(
                id = "$scope:$idempotencyKey",
                scope = scope,
                key = idempotencyKey,
                createdAt = Instant.now(clock),
            ),
        )
            .then()
            .onErrorMap(DuplicateKeyException::class.java) {
                DomainException(HttpStatus.CONFLICT, "Duplicate idempotency key for scope $scope")
            }
    }

    private fun releaseIdempotency(scope: String, idempotencyKey: String?): Mono<Void> {
        if (idempotencyKey.isNullOrBlank()) return Mono.empty()

        return mongoTemplate.remove(
            Query.query(
                Criteria.where("id").`is`("$scope:$idempotencyKey")
                    .and("scope").`is`(scope)
                    .and("key").`is`(idempotencyKey),
            ),
            IdempotencyKeyDocument::class.java,
        ).then()
    }

    private fun persistWinnerPayout(
        matchId: String,
        winnerUserId: String,
        winnerPayoutAmount: Long,
        roomId: String? = null,
    ): Mono<Void> {
        if (winnerPayoutAmount <= 0) return Mono.empty()
        val payoutReferenceId = roomId?.takeIf { it.isNotBlank() } ?: matchId

        return adjustBalances(winnerUserId, winnerPayoutAmount, 0)
            .flatMap {
                persistLedger(
                    userId = winnerUserId,
                    amount = winnerPayoutAmount,
                    type = WalletTransactionType.MATCH_PAYOUT,
                    referenceId = payoutReferenceId,
                    description = ludoCreditStatement(winnerPayoutAmount, matchId, "winner payout", roomId),
                    idempotencyKey = matchId,
                    roundId = matchId,
                )
            }
    }

    private fun persistHouseRake(
        matchId: String,
        rakeAmount: Long,
    ): Mono<Void> {
        if (rakeAmount <= 0) return Mono.empty()

        return adjustBalances(houseUserId, rakeAmount, 0)
            .flatMap {
                persistLedger(
                    userId = houseUserId,
                    amount = rakeAmount,
                    type = WalletTransactionType.HOUSE_RAKE,
                    referenceId = matchId,
                    description = "House rake for match $matchId",
                    idempotencyKey = "rake:$matchId",
                )
            }
    }

    private fun persistHouseWin(
        matchId: String,
        houseWinAmount: Long,
    ): Mono<Void> {
        if (houseWinAmount <= 0) return Mono.empty()

        return adjustBalances(houseUserId, houseWinAmount, 0)
            .flatMap {
                persistLedger(
                    userId = houseUserId,
                    amount = houseWinAmount,
                    type = WalletTransactionType.HOUSE_WIN,
                    referenceId = matchId,
                    description = "House win for match $matchId after all real players left",
                    idempotencyKey = "house-win:$matchId",
                )
            }
    }

    private fun refreshOperatorWalletBalance(
        userId: String,
        platformSessionToken: String? = null,
    ): Mono<WalletAccountDocument> {
        if (operationsWalletClient.isEnabled()) {
            return resolveOperatorSession(userId, platformSessionToken)
                .flatMap { session ->
                    val token = session.operatorToken?.trim().orEmpty()
                    val partnerCode = (session.partnerCode ?: session.operatorId)?.trim().orEmpty()
                    if (token.isBlank() || partnerCode.isBlank()) {
                        return@flatMap walletAccountRepository.findByUserId(userId)
                    }
                    operationsWalletClient.getBalance(token, partnerCode)
                        .flatMap { balance ->
                            persistOperatorWalletBalance(
                                userId,
                                balance,
                                session.operatorCurrency ?: walletCurrency,
                            )
                        }
                }
        }

        if (sessionBindingService.isEnabled() && !platformSessionToken.isNullOrBlank()) {
            return sessionBindingService.validateAndBind(platformSessionToken.trim())
                .flatMap { validated ->
                    providerGameSdkClient.enrichWithPlatformBalance(validated, platformSessionToken.trim())
                }
                .flatMap { validated -> persistOperatorWalletBalance(userId, validated.balance, validated.currency) }
        }

        return operatorSessionForUser(userId)
            .flatMap { session ->
                if (!sessionBindingService.isEnabled()) {
                    return@flatMap walletAccountRepository.findByUserId(userId)
                }

                val sessionToken = session.operatorToken!!

                val balanceMono = if (providerGameSdkClient.hasWalletAccess()) {
                    providerGameSdkClient.getBalance(sessionToken)
                } else {
                    sessionBindingService.validateAndBind(sessionToken)
                        .flatMap { validated ->
                            providerGameSdkClient.enrichWithPlatformBalance(validated, sessionToken)
                        }
                        .map { it.balance }
                }

                balanceMono.flatMap { balance ->
                    persistOperatorWalletBalance(
                        userId,
                        balance,
                        session.operatorCurrency ?: walletCurrency,
                    )
                }
            }
    }

    private fun persistOperatorWalletBalance(
        userId: String,
        balance: BigDecimal,
        currency: String,
    ): Mono<WalletAccountDocument> {
        val query = Query.query(Criteria.where("userId").`is`(userId))
        val update = Update()
            .setOnInsert("id", newId("wal"))
            .setOnInsert("userId", userId)
            .set("currency", currency.trim().uppercase().ifBlank { walletCurrency })
            .set("availableBalance", balance.toWalletAmount())
            .set("updatedAt", Instant.now(clock))

        return mongoTemplate.findAndModify(
            query,
            update,
            FindAndModifyOptions.options().upsert(true).returnNew(true),
            WalletAccountDocument::class.java,
        )
    }

    private fun recoverWalletOverviewAccount(
        userId: String,
        error: Throwable? = null,
    ): Mono<WalletAccountDocument> {
        if (error != null) {
            log.warn(
                "Wallet refresh failed userId={} reason={}",
                userId,
                error.message ?: error.javaClass.simpleName,
            )
        }

        return isOperatorIdentityUser(userId)
            .flatMap { isOperator ->
                if (isOperator) {
                    walletAccountRepository.findByUserId(userId)
                        .switchIfEmpty(
                            error?.let { Mono.error(it) } ?: ensureAccount(userId),
                        )
                } else {
                    walletAccountRepository.findByUserId(userId)
                        .switchIfEmpty(ensureGuestWalletBalance(userId))
                }
            }
    }

    private fun isOperatorIdentityUser(
        userId: String,
        platformSessionToken: String? = null,
    ): Mono<Boolean> {
        val normalizedToken = platformSessionToken?.trim()?.takeIf { it.isNotEmpty() }
        val tokenSessionHasOperator = if (normalizedToken != null) {
            guestSessionRepository.findBySessionToken(normalizedToken)
                .map { session ->
                    !session.operatorId.isNullOrBlank() ||
                        !session.partnerCode.isNullOrBlank() ||
                        !session.operatorToken.isNullOrBlank()
                }
                .defaultIfEmpty(false)
        } else {
            Mono.just(false)
        }

        return tokenSessionHasOperator.flatMap { fromToken ->
            if (fromToken) {
                Mono.just(true)
            } else {
                sessionBindingService.findBindingByUserId(userId)
                    .map { binding ->
                        !binding.operatorId.isNullOrBlank() || !binding.partnerCode.isNullOrBlank()
                    }
                    .defaultIfEmpty(false)
                    .flatMap { fromBinding ->
                        if (fromBinding) {
                            Mono.just(true)
                        } else {
                            guestSessionRepository.findFirstByUserIdOrderByUpdatedAtDesc(userId)
                                .map { session ->
                                    !session.operatorId.isNullOrBlank() ||
                                        !session.partnerCode.isNullOrBlank() ||
                                        !session.operatorToken.isNullOrBlank()
                                }
                                .defaultIfEmpty(false)
                        }
                    }
            }
        }
    }

    private fun resolveOperatorSession(
        userId: String,
        platformSessionToken: String?,
    ): Mono<GuestSessionDocument> {
        val normalizedToken = platformSessionToken?.trim()?.takeIf { it.isNotEmpty() }
        if (!sessionBindingService.isEnabled()) {
            val byGuestToken = if (normalizedToken != null) {
                guestSessionRepository.findBySessionToken(normalizedToken)
                    .filter { session ->
                        session.expiresAt.isAfter(Instant.now(clock)) &&
                            !session.operatorToken.isNullOrBlank() &&
                            !session.operatorUserId.isNullOrBlank() &&
                            !session.operatorId.isNullOrBlank()
                    }
            } else {
                Mono.empty()
            }
            return byGuestToken.switchIfEmpty(operatorSessionForUser(userId))
        }

        val byToken = if (normalizedToken != null) {
            sessionBindingService.findBindingBySessionToken(normalizedToken)
        } else {
            Mono.empty()
        }

        // Only use persisted operator bindings here. Guest/local tokens must not be sent to
        // provider validate during wallet debit — that fails and rolls the lobby back to WAITING.
        return byToken
            .flatMap(::operatorBindingToSession)
            .switchIfEmpty(
                sessionBindingService.findBindingByUserId(userId)
                    .flatMap(::operatorBindingToSession),
            )
    }

    private fun operatorBindingToSession(
        binding: ExternalSessionBindingDocument,
    ): Mono<GuestSessionDocument> {
        if (binding.operatorId.isNullOrBlank()) {
            log.warn(
                "Skipping operator wallet binding without operatorId userId={} sessionToken={}",
                binding.userId,
                binding.sessionToken.take(4) + "...",
            )
            return Mono.empty()
        }

        return Mono.just(guestSessionFromBinding(binding))
    }

    private fun guestSessionFromBinding(binding: ExternalSessionBindingDocument): GuestSessionDocument {
        val now = Instant.now(clock)
        return GuestSessionDocument(
            userId = binding.userId,
            sessionToken = binding.sessionToken,
            displayName = binding.displayName,
            operatorToken = binding.sessionToken,
            operatorUserId = binding.operatorUserId ?: binding.userId,
            operatorId = binding.operatorId,
            operatorCurrency = null,
            operatorGameId = binding.operatorGameId,
            createdAt = now,
            updatedAt = now,
            expiresAt = now.plus(16, ChronoUnit.HOURS),
        )
    }

    private fun guestSessionFromValidated(validated: ValidatedSession): GuestSessionDocument {
        val now = Instant.now(clock)
        return GuestSessionDocument(
            userId = validated.userId,
            sessionToken = validated.sessionToken,
            displayName = validated.displayName,
            operatorToken = validated.sessionToken,
            operatorUserId = validated.operatorUserId ?: validated.userId,
            operatorId = validated.operatorId,
            operatorCurrency = validated.currency,
            operatorGameId = validated.gameId,
            createdAt = now,
            updatedAt = now,
            expiresAt = now.plus(16, ChronoUnit.HOURS),
        )
    }

    private fun operatorSessionForUser(userId: String): Mono<GuestSessionDocument> {
        if (sessionBindingService.isEnabled()) {
            return sessionBindingService.findBindingByUserId(userId)
                .map(::guestSessionFromBinding)
        }

        return guestSessionRepository.findFirstByUserIdOrderByUpdatedAtDesc(userId)
            .filter { session ->
                session.expiresAt.isAfter(Instant.now(clock)) &&
                    !session.operatorToken.isNullOrBlank() &&
                    !session.operatorUserId.isNullOrBlank() &&
                    !session.operatorId.isNullOrBlank()
            }
    }

    private fun enqueueWinnerExternalCreditIfNeeded(
        matchId: String,
        winnerUserId: String,
        winnerPayoutAmount: Long,
        reservations: List<WalletReservation>,
    ): Mono<Void> {
        if (winnerPayoutAmount <= 0) return Mono.empty()

        val winnerReservation = reservations
            .filter { reservation ->
                reservation.userId == winnerUserId &&
                    reservation.externalDebitTransactionId != null &&
                    reservation.externalDebitConfirmed
            }
            .lastOrNull()
            ?: return Mono.empty()

        return enqueueExternalCreditIfNeeded(
            reservation = winnerReservation,
            amount = winnerPayoutAmount,
            txnId = newId("txn"),
            description = ludoCreditStatement(winnerPayoutAmount, matchId, "winner payout"),
            roundId = matchId,
            betAmount = winnerReservation.amount.takeIf { it > 0L },
        )
    }

    private fun enqueueExternalCreditIfNeeded(
        reservation: WalletReservation,
        amount: Long,
        txnId: String,
        description: String,
        roundId: String? = null,
        betAmount: Long? = null,
    ): Mono<Void> {
        val debitTransactionId = reservation.externalDebitTransactionId ?: return Mono.empty()
        if (!reservation.externalDebitConfirmed) return Mono.empty()
        val operatorToken = reservation.operatorToken ?: return Mono.empty()
        val operatorUserId = reservation.operatorUserId ?: return Mono.empty()
        val operatorId = reservation.operatorId ?: return Mono.empty()

        return operatorGatewayClient.enqueueCredit(
            OperatorCreditQueueMessage(
                txn_id = txnId,
                txn_ref_id = debitTransactionId,
                txn_type = 1,
                amount = amount.toExternalAmount().toPlainString(),
                user_id = operatorUserId,
                game_id = (reservation.gameId ?: operatorGatewayClient.gameId()).toString(),
                description = description,
                ip = reservation.ipAddress ?: "0.0.0.0",
                operatorId = operatorId,
                token = operatorToken,
                round_id = roundId,
                bet_amount = betAmount?.toExternalAmount()?.toPlainString(),
            ),
        )
    }

    private fun BigDecimal.toWalletAmount(): Long = setScale(0, java.math.RoundingMode.DOWN).toLong()

    private fun Long.toExternalAmount(): BigDecimal = BigDecimal.valueOf(this).setScale(2)

    private fun ludoDebitStatement(amount: Long, roundId: String, lobbyId: String): String =
        "Amount ${amount.toExternalAmount()} debited for Ludo game round $roundId lobby $lobbyId"

    private fun ludoCreditStatement(amount: Long, roundId: String, reason: String, lobbyId: String? = null): String {
        val lobbySuffix = lobbyId?.let { " lobby $it" }.orEmpty()
        return "Amount ${amount.toExternalAmount()} credited for Ludo game round $roundId$lobbySuffix $reason"
    }
}

@RestController
@RequestMapping("/api/v1/wallet", produces = [MediaType.APPLICATION_JSON_VALUE])
class WalletController(
    private val sessionPrincipalResolver: SessionPrincipalResolver,
    private val walletService: WalletService,
) {
    @GetMapping
    fun getWallet(
        @RequestHeader("X-Session-Token") sessionToken: String,
    ): Mono<WalletOverviewResponse> {
        return sessionPrincipalResolver.requireUser(sessionToken)
            .flatMap { walletService.getOverview(it.id, sessionToken) }
    }
}

@RestController
@RequestMapping("/api/v1/admin", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminWalletController(
    private val walletService: WalletService,
) {
    @PostMapping("/credit")
    fun creditWallet(
        @RequestBody request: AdminCreditRequest,
    ): Mono<WalletOverviewResponse> = walletService.adminCredit(request)
}
