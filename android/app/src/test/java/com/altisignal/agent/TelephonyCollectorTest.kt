package com.altisignal.agent

import com.altisignal.agent.collector.CellInfoSource
import com.altisignal.agent.collector.RfMetrics
import com.altisignal.agent.collector.TelephonyCollector
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicInteger

class TelephonyCollectorTest {

    private class FakeCellInfoSource(
        override val sdkInt: Int,
        var fallbackCells: List<RfMetrics> = emptyList(),
        var throwSecurityOnFallback: Boolean = false,
        var onRequestUpdate: ((Executor, (List<RfMetrics>) -> Unit, (Int, Throwable?) -> Unit) -> Unit)? = null
    ) : CellInfoSource {
        val requestUpdateCallCount = AtomicInteger(0)
        val fallbackCallCount = AtomicInteger(0)

        override fun getOperatorName(): String = "TestCarrier"

        override fun getAllCellMetrics(operatorName: String): List<RfMetrics> {
            fallbackCallCount.incrementAndGet()
            if (throwSecurityOnFallback) throw SecurityException("denied")
            return fallbackCells
        }

        override fun requestCellInfoUpdate(
            executor: Executor,
            operatorName: String,
            onSuccess: (List<RfMetrics>) -> Unit,
            onError: (Int, Throwable?) -> Unit
        ) {
            requestUpdateCallCount.incrementAndGet()
            onRequestUpdate?.invoke(executor, onSuccess, onError)
        }
    }

    private fun sampleMetric(
        rsrp: Double = -85.0,
        cellId: String = "1001",
        isRegistered: Boolean? = true,
        timestampMs: Long? = 123456L
    ) = RfMetrics(
        rsrp = rsrp,
        rsrq = -10.0,
        sinr = 12.0,
        cellId = cellId,
        pci = 42,
        band = "B40",
        networkType = "LTE",
        operator = "TestCarrier",
        cellInfoTimestampMs = timestampMs,
        wasRefreshed = false,
        isRegistered = isRegistered
    )

    @Test
    fun api29Plus_successCallback_marksWasRefreshedTrueAndPreferRegisteredCell() {
        val neighbour = sampleMetric(rsrp = -75.0, cellId = "9999", isRegistered = false, timestampMs = 100L)
        val serving = sampleMetric(rsrp = -88.0, cellId = "1001", isRegistered = true, timestampMs = 200L)
        val fake = FakeCellInfoSource(
            sdkInt = 34,
            fallbackCells = listOf(sampleMetric(rsrp = -99.0)),
            onRequestUpdate = { exec, onSuccess, _ ->
                exec.execute { onSuccess(listOf(neighbour, serving)) }
            }
        )

        val collector = TelephonyCollector(
            source = fake,
            refreshTimeoutMs = 500L,
            executor = Executor { it.run() },
            logFn = {}
        )

        val result = collector.collect()
        assertNotNull(result)
        assertEquals("1001", result!!.cellId)
        assertEquals(-88.0, result.rsrp, 0.001)
        assertEquals(200L, result.cellInfoTimestampMs)
        assertTrue(result.wasRefreshed)
        assertEquals(true, result.isRegistered)
        assertEquals(1, fake.requestUpdateCallCount.get())
        assertEquals(0, fake.fallbackCallCount.get())
        assertEquals(1L, collector.stats().refreshedCount)
        assertEquals(0L, collector.stats().fallbackCount)
    }

    @Test
    fun api29Plus_timeout_fallsBackToAllCellInfo() {
        val cached = sampleMetric(rsrp = -95.0, cellId = "2002", isRegistered = false, timestampMs = 50L)
        val fake = FakeCellInfoSource(
            sdkInt = 33,
            fallbackCells = listOf(cached),
            onRequestUpdate = { _, _, _ ->
                // Never invoke callback to trigger timeout
            }
        )

        val collector = TelephonyCollector(
            source = fake,
            refreshTimeoutMs = 60L,
            executor = Executor { it.run() },
            logFn = {}
        )

        val result = collector.collect()
        assertNotNull(result)
        assertEquals("2002", result!!.cellId)
        assertFalse(result.wasRefreshed)
        assertEquals(false, result.isRegistered)
        assertEquals(1, fake.requestUpdateCallCount.get())
        assertEquals(1, fake.fallbackCallCount.get())
        assertEquals(0L, collector.stats().refreshedCount)
        assertEquals(1L, collector.stats().fallbackCount)

        // Second immediate call while previous update is still in flight must NOT stack another request
        val second = collector.collect()
        assertNotNull(second)
        assertEquals(1, fake.requestUpdateCallCount.get())
        assertEquals(2, fake.fallbackCallCount.get())
        assertEquals(1L, collector.stats().identicalConsecutiveCount)
    }

    @Test
    fun api29Plus_errorCallback_fallsBackToAllCellInfo() {
        val cached = sampleMetric(rsrp = -92.0, cellId = "3003", isRegistered = true, timestampMs = 75L)
        val fake = FakeCellInfoSource(
            sdkInt = 30,
            fallbackCells = listOf(cached),
            onRequestUpdate = { exec, _, onError ->
                exec.execute { onError(1, RuntimeException("modem busy")) }
            }
        )

        val collector = TelephonyCollector(
            source = fake,
            refreshTimeoutMs = 500L,
            executor = Executor { it.run() },
            logFn = {}
        )

        val result = collector.collect()
        assertNotNull(result)
        assertEquals("3003", result!!.cellId)
        assertFalse(result.wasRefreshed)
        assertEquals(1L, collector.stats().fallbackCount)
        assertEquals(0L, collector.stats().refreshedCount)
    }

    @Test
    fun apiBelow29_skipsRequestCellInfoUpdateAndUsesFallback() {
        val cached = sampleMetric(rsrp = -87.0, cellId = "4004", isRegistered = true, timestampMs = 88L)
        val fake = FakeCellInfoSource(
            sdkInt = 28,
            fallbackCells = listOf(cached)
        )

        val collector = TelephonyCollector(
            source = fake,
            refreshTimeoutMs = 500L,
            executor = Executor { it.run() },
            logFn = {}
        )

        val result = collector.collect()
        assertNotNull(result)
        assertEquals("4004", result!!.cellId)
        assertFalse(result.wasRefreshed)
        assertEquals(0, fake.requestUpdateCallCount.get())
        assertEquals(1, fake.fallbackCallCount.get())
    }

    @Test
    fun missingPermission_returnsNullWithoutCrashing() {
        val fake = FakeCellInfoSource(
            sdkInt = 28,
            throwSecurityOnFallback = true
        )

        val collector = TelephonyCollector(
            source = fake,
            refreshTimeoutMs = 500L,
            executor = Executor { it.run() },
            logFn = {}
        )

        assertNull(collector.collect())
    }

    @Test
    fun lteOnly_setsConnectionModeLteAndLeavesNrNull() {
        val lte = sampleMetric(rsrp = -86.0, cellId = "5001", isRegistered = true)
        val fake = FakeCellInfoSource(
            sdkInt = 34,
            onRequestUpdate = { exec, onSuccess, _ -> exec.execute { onSuccess(listOf(lte)) } }
        )
        val collector = TelephonyCollector(fake, 500L, Executor { it.run() }, {})
        val result = collector.collect()!!
        assertEquals("LTE", result.connectionMode)
        assertEquals("LTE", result.networkType)
        assertNull(result.nrRsrp)
        assertNull(result.nrBand)
    }

    @Test
    fun nsa_bothLteAndNrPresent_keepsLteAnchorAndPopulatesNrSecondary() {
        val lteAnchor = sampleMetric(rsrp = -89.0, cellId = "6001", isRegistered = true)
        val nrSecondary = RfMetrics(
            rsrp = -96.0,
            rsrq = -11.0,
            sinr = 8.0,
            cellId = "77001",
            pci = 311,
            band = "n78",
            networkType = "NR",
            operator = "TestCarrier",
            cellInfoTimestampMs = 500L,
            isRegistered = false
        )
        val fake = FakeCellInfoSource(
            sdkInt = 34,
            onRequestUpdate = { exec, onSuccess, _ ->
                exec.execute { onSuccess(listOf(nrSecondary, lteAnchor)) }
            }
        )
        val collector = TelephonyCollector(fake, 500L, Executor { it.run() }, {})
        val result = collector.collect()!!
        assertEquals("NSA", result.connectionMode)
        assertEquals("LTE", result.networkType)
        assertEquals("6001", result.cellId)
        assertEquals(-89.0, result.rsrp, 0.001)
        assertEquals(-96.0, result.nrRsrp!!, 0.001)
        assertEquals(-11.0, result.nrRsrq!!, 0.001)
        assertEquals(8.0, result.nrSinr!!, 0.001)
        assertEquals(311, result.nrPci)
        assertEquals("n78", result.nrBand)
    }

    @Test
    fun sa_nrOnly_setsConnectionModeSaAndPopulatesNrFields() {
        val nrPrimary = RfMetrics(
            rsrp = -84.0,
            rsrq = -9.0,
            sinr = 14.0,
            cellId = "88001",
            pci = 512,
            band = "n78",
            networkType = "NR",
            operator = "TestCarrier",
            cellInfoTimestampMs = 700L,
            isRegistered = true
        )
        val fake = FakeCellInfoSource(
            sdkInt = 34,
            onRequestUpdate = { exec, onSuccess, _ -> exec.execute { onSuccess(listOf(nrPrimary)) } }
        )
        val collector = TelephonyCollector(fake, 500L, Executor { it.run() }, {})
        val result = collector.collect()!!
        assertEquals("SA", result.connectionMode)
        assertEquals("NR", result.networkType)
        assertEquals(-84.0, result.rsrp, 0.001)
        assertEquals(-84.0, result.nrRsrp!!, 0.001)
        assertEquals(512, result.nrPci)
        assertEquals("n78", result.nrBand)
    }
}
