package com.craft.ludo.gameplay

import com.craft.ludo.wallet.DEFAULT_GAME_LEVELS
import com.craft.ludo.wallet.GameLevelConfig
import com.craft.ludo.wallet.calculateLevelPrizePool
import com.craft.ludo.wallet.normalizeGameLevels
import com.craft.ludo.wallet.resolveLevelPrizePool
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class GameLevelMatchmakingTests {
    @Test
    fun `default game levels include seven tiers supporting 2p and 4p`() {
        val levels = normalizeGameLevels(null)
        assertEquals(7, levels.size)
        assertEquals(listOf(100L, 200L, 500L, 1000L, 2000L, 3000L, 5000L), levels.map { it.entryFee })
        assertTrue(levels.all { it.playerModes == listOf(2, 4) && it.enabled })
    }

    @Test
    fun `prize pool deducts percentage fee from entry pot for both 2p and 4p`() {
        assertEquals(180L, calculateLevelPrizePool(entryFee = 100L, maxPlayers = 2, platformFeePercent = 10L))
        assertEquals(360L, calculateLevelPrizePool(entryFee = 100L, maxPlayers = 4, platformFeePercent = 10L))
        assertEquals(900L, calculateLevelPrizePool(entryFee = 500L, maxPlayers = 2, platformFeePercent = 10L))
        assertEquals(1800L, calculateLevelPrizePool(entryFee = 500L, maxPlayers = 4, platformFeePercent = 10L))
        assertEquals(1800L, calculateLevelPrizePool(entryFee = 1000L, maxPlayers = 2, platformFeePercent = 10L))
        assertEquals(3600L, calculateLevelPrizePool(entryFee = 1000L, maxPlayers = 4, platformFeePercent = 10L))
        assertEquals(9L, calculateLevelPrizePool(entryFee = 5L, maxPlayers = 2, platformFeePercent = 10L))
    }

    @Test
    fun `normalizeGameLevels sorts by sortOrder and filters invalid modes`() {
        val normalized = normalizeGameLevels(
            listOf(
                GameLevelConfig(id = "high", name = "High", entryFee = 500, playerModes = listOf(4, 99), sortOrder = 2),
                GameLevelConfig(id = "low", name = "Low", entryFee = 50, playerModes = listOf(2), sortOrder = 1),
            ),
        )
        assertEquals(listOf("low", "high"), normalized.map { it.id })
        assertEquals(listOf(2), normalized[0].playerModes)
        assertEquals(listOf(4), normalized[1].playerModes)
        assertEquals(DEFAULT_GAME_LEVELS.size, normalizeGameLevels(emptyList()).size)
    }

    @Test
    fun `resolveLevelPrizePool prefers admin custom prize pool and falls back to 10 percent cut`() {
        val customLevel = GameLevelConfig(
            id = "level_1",
            name = "LEVEL 1",
            entryFee = 100L,
            prizePool2p = 190L,
            prizePool4p = 380L,
        )
        assertEquals(190L, resolveLevelPrizePool(customLevel, maxPlayers = 2, platformFeePercent = 10L))
        assertEquals(380L, resolveLevelPrizePool(customLevel, maxPlayers = 4, platformFeePercent = 10L))

        val autoLevel = GameLevelConfig(
            id = "level_2",
            name = "LEVEL 2",
            entryFee = 1000L,
            prizePool2p = null,
            prizePool4p = null,
        )
        assertEquals(1800L, resolveLevelPrizePool(autoLevel, maxPlayers = 2, platformFeePercent = 10L))
        assertEquals(3600L, resolveLevelPrizePool(autoLevel, maxPlayers = 4, platformFeePercent = 10L))
    }
}
