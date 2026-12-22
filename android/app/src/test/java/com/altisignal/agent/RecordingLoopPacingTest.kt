package com.altisignal.agent

import com.altisignal.agent.service.RecordingService.Companion.computeRemainingDelayMs
import org.junit.Assert.assertEquals
import org.junit.Test

class RecordingLoopPacingTest {

    @Test
    fun slowRefreshDoesNotStretchOneHzPeriod() {
        var fakeNowMs = 10_000L
        val delays = mutableListOf<Long>()

        // Simulate 3 iterations: fast (15 ms), slow timeout (650 ms), overrun (1200 ms)
        val durations = listOf(15L, 650L, 1200L)
        for (workDuration in durations) {
            val start = fakeNowMs
            fakeNowMs += workDuration
            val delayMs = computeRemainingDelayMs(start, fakeNowMs, periodMs = 1000L)
            delays.add(delayMs)
            fakeNowMs += delayMs
        }

        assertEquals(listOf(985L, 350L, 0L), delays)
        // First two iterations each completed in exactly 1000 ms; third overran by 200 ms -> 3200 ms total
        assertEquals(13_200L, fakeNowMs)
    }
}
