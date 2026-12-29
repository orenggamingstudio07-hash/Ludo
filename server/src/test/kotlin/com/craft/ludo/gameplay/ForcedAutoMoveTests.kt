package com.craft.ludo.gameplay

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class ForcedAutoMoveTests {
    @Test
    fun `forces move when only one token is selectable`() {
        assertThat(resolveForcedAutoMoveToken(listOf(0), listOf(4, -1, -1, -1))).isEqualTo(0)
    }

    @Test
    fun `forces move on six when all pawns are inside base`() {
        assertThat(
            resolveForcedAutoMoveToken(listOf(0, 1, 2, 3), listOf(-1, -1, -1, -1)),
        ).isEqualTo(0)
    }

    @Test
    fun `forces move on six when every movable pawn is inside base`() {
        assertThat(
            resolveForcedAutoMoveToken(listOf(1, 2, 3), listOf(56, -1, -1, -1)),
        ).isEqualTo(1)
    }

    @Test
    fun `does not force a move on six when an outside token can also move`() {
        assertThat(
            resolveForcedAutoMoveToken(listOf(0, 1, 2, 3), listOf(5, -1, -1, -1)),
        ).isNull()
    }

    @Test
    fun `does not force a move when multiple tokens are already outside`() {
        assertThat(
            resolveForcedAutoMoveToken(listOf(0, 1), listOf(5, 12, -1, -1)),
        ).isNull()
    }

    @Test
    fun `does not force a move when no token is selectable`() {
        assertThat(
            resolveForcedAutoMoveToken(emptyList(), listOf(-1, -1, -1, -1)),
        ).isNull()
    }
}
