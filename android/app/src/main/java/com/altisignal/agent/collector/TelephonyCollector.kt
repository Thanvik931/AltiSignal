package com.altisignal.agent.collector

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.telephony.CellInfo
import android.telephony.CellInfoLte
import android.telephony.CellInfoNr
import android.telephony.CellSignalStrengthLte
import android.telephony.CellSignalStrengthNr
import android.telephony.TelephonyManager
import android.util.Log
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

/**
 * Snapshot of the RF metrics captured from the cellular modem.
 *
 * @property cellInfoTimestampMs CellInfo hardware timestamp in milliseconds since boot
 *   (`CellInfo.timestampMillis` on API 30+, `CellInfo.timeStamp / 1_000_000L` on older APIs).
 * @property wasRefreshed True only when the API 29+ `requestCellInfoUpdate` callback produced this reading.
 * @property isRegistered Whether the chosen cell was marked registered (`CellInfo.isRegistered`).
 */
data class RfMetrics(
    val rsrp: Double,
    val rsrq: Double?,
    val sinr: Double?,
    val cellId: String,
    val pci: Int?,
    val band: String,
    val networkType: String,
    val operator: String,
    val cellInfoTimestampMs: Long? = null,
    val wasRefreshed: Boolean = false,
    val isRegistered: Boolean? = null,
    val nrRsrp: Double? = null,
    val nrRsrq: Double? = null,
    val nrSinr: Double? = null,
    val nrPci: Int? = null,
    val nrBand: String? = null,
    val connectionMode: String? = null
)

/**
 * Lightweight, non-personal diagnostic counters for cell-info freshness.
 */
data class CollectionStats(
    val refreshedCount: Long,
    val fallbackCount: Long,
    val identicalConsecutiveCount: Long
)

/**
 * Abstraction over Android TelephonyManager so JVM unit tests can exercise
 * requestCellInfoUpdate success, timeout, error, and legacy-API fallback paths.
 */
interface CellInfoSource {
    val sdkInt: Int
    fun getOperatorName(): String
    fun getAllCellMetrics(operatorName: String): List<RfMetrics>
    fun requestCellInfoUpdate(
        executor: Executor,
        operatorName: String,
        onSuccess: (List<RfMetrics>) -> Unit,
        onError: (Int, Throwable?) -> Unit
    )
}

/**
 * Reads LTE / NR cell signal metrics from the system TelephonyManager.
 *
 * On API 29+, requests a fresh snapshot via `requestCellInfoUpdate()` with a short
 * timeout (default 650 ms) and an overlap guard so the 1 Hz recording loop never blocks
 * or stacks modem requests. Falls back to `allCellInfo` on older APIs, timeout, error,
 * or when an update is already in flight.
 */
class TelephonyCollector internal constructor(
    private val source: CellInfoSource,
    private val refreshTimeoutMs: Long = DEFAULT_REFRESH_TIMEOUT_MS,
    private val executor: Executor = Executors.newSingleThreadExecutor(),
    private val logFn: (String) -> Unit = { msg -> Log.i(TAG, msg) },
    private val clockMs: () -> Long = { System.currentTimeMillis() }
) {

    constructor(context: Context) : this(
        source = AndroidCellInfoSource(
            context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
        )
    )

    private val updateInFlight = AtomicBoolean(false)
    @Volatile
    private var inFlightStartedMs: Long = 0L

    private val refreshedCount = AtomicLong(0L)
    private val fallbackCount = AtomicLong(0L)
    private val identicalConsecutiveCount = AtomicLong(0L)
    private val totalSamples = AtomicLong(0L)

    @Volatile
    private var lastSignature: ReadingSignature? = null

    private data class ReadingSignature(
        val rsrp: Double,
        val rsrq: Double?,
        val sinr: Double?,
        val cellId: String,
        val pci: Int?,
        val band: String,
        val networkType: String,
        val nrRsrp: Double?,
        val nrPci: Int?,
        val connectionMode: String?
    )

    fun stats(): CollectionStats = CollectionStats(
        refreshedCount = refreshedCount.get(),
        fallbackCount = fallbackCount.get(),
        identicalConsecutiveCount = identicalConsecutiveCount.get()
    )

    fun collect(): RfMetrics? {
        val operatorName = source.getOperatorName()
        val nowMs = clockMs()

        // Clear stale in-flight flag if an OEM driver never invokes the callback.
        if (updateInFlight.get() && nowMs - inFlightStartedMs > STALE_IN_FLIGHT_MS) {
            updateInFlight.set(false)
        }

        if (source.sdkInt >= Build.VERSION_CODES.Q && updateInFlight.compareAndSet(false, true)) {
            inFlightStartedMs = nowMs
            val latch = CountDownLatch(1)
            val refreshedCandidates = AtomicReference<List<RfMetrics>?>(null)
            val callbackSucceeded = AtomicBoolean(false)

            try {
                source.requestCellInfoUpdate(
                    executor = executor,
                    operatorName = operatorName,
                    onSuccess = { metrics ->
                        refreshedCandidates.set(metrics)
                        callbackSucceeded.set(true)
                        updateInFlight.set(false)
                        latch.countDown()
                    },
                    onError = { _, _ ->
                        updateInFlight.set(false)
                        latch.countDown()
                    }
                )
            } catch (_: SecurityException) {
                updateInFlight.set(false)
                return null
            } catch (_: Throwable) {
                updateInFlight.set(false)
                latch.countDown()
            }

            val completed = try {
                latch.await(refreshTimeoutMs, TimeUnit.MILLISECONDS)
            } catch (_: InterruptedException) {
                Thread.currentThread().interrupt()
                false
            }

            if (completed && callbackSucceeded.get()) {
                val chosen = selectPrimary(refreshedCandidates.get().orEmpty())
                if (chosen != null) {
                    val result = chosen.copy(wasRefreshed = true)
                    refreshedCount.incrementAndGet()
                    recordAndMaybeLog(result)
                    return result
                }
            }
        }

        val fallbackCandidates = try {
            source.getAllCellMetrics(operatorName)
        } catch (_: SecurityException) {
            return null
        }

        val chosen = selectPrimary(fallbackCandidates) ?: return null
        val result = chosen.copy(wasRefreshed = false)
        fallbackCount.incrementAndGet()
        recordAndMaybeLog(result)
        return result
    }

    /**
     * Selects the primary serving cell and, in 5G NSA deployments where both an LTE
     * anchor and an NR secondary cell are present, attaches the NR secondary metrics
     * alongside the LTE anchor.
     *
     * Open modelling question: H3 aggregation and ML features continue to consume the
     * single primary RSRP/RSRQ/SINR values; deciding whether NSA models should use the
     * LTE anchor, NR secondary, or both is deferred until real-world NSA flight data exists.
     */
    private fun selectPrimary(candidates: List<RfMetrics>): RfMetrics? {
        if (candidates.isEmpty()) return null

        val lteCells = candidates.filter { it.networkType == "LTE" }
        val nrCells = candidates.filter { it.networkType == "NR" }

        return when {
            lteCells.isNotEmpty() && nrCells.isNotEmpty() -> {
                val anchor = lteCells.firstOrNull { it.isRegistered == true } ?: lteCells.first()
                val nr = nrCells.firstOrNull { it.isRegistered == true } ?: nrCells.first()
                anchor.copy(
                    nrRsrp = nr.rsrp,
                    nrRsrq = nr.rsrq,
                    nrSinr = nr.sinr,
                    nrPci = nr.pci,
                    nrBand = nr.band,
                    connectionMode = "NSA"
                )
            }
            nrCells.isNotEmpty() -> {
                val nr = nrCells.firstOrNull { it.isRegistered == true } ?: nrCells.first()
                nr.copy(
                    nrRsrp = nr.rsrp,
                    nrRsrq = nr.rsrq,
                    nrSinr = nr.sinr,
                    nrPci = nr.pci,
                    nrBand = nr.band,
                    connectionMode = "SA"
                )
            }
            lteCells.isNotEmpty() -> {
                val lte = lteCells.firstOrNull { it.isRegistered == true } ?: lteCells.first()
                lte.copy(connectionMode = "LTE")
            }
            else -> {
                val generic = candidates.firstOrNull { it.isRegistered == true } ?: candidates.first()
                generic.copy(connectionMode = "unknown")
            }
        }
    }

    private fun recordAndMaybeLog(metrics: RfMetrics) {
        val sig = ReadingSignature(
            rsrp = metrics.rsrp,
            rsrq = metrics.rsrq,
            sinr = metrics.sinr,
            cellId = metrics.cellId,
            pci = metrics.pci,
            band = metrics.band,
            networkType = metrics.networkType,
            nrRsrp = metrics.nrRsrp,
            nrPci = metrics.nrPci,
            connectionMode = metrics.connectionMode
        )
        val prev = lastSignature
        if (prev != null && prev == sig) {
            identicalConsecutiveCount.incrementAndGet()
        }
        lastSignature = sig

        val count = totalSamples.incrementAndGet()
        if (count % LOG_INTERVAL_SAMPLES == 0L) {
            logFn(
                "cell_info_stats total=$count refreshed=${refreshedCount.get()} " +
                    "fallback=${fallbackCount.get()} identical_consecutive=${identicalConsecutiveCount.get()}"
            )
        }
    }

    companion object {
        private const val TAG = "TelephonyCollector"
        const val DEFAULT_REFRESH_TIMEOUT_MS = 650L
        private const val STALE_IN_FLIGHT_MS = 5_000L
        private const val LOG_INTERVAL_SAMPLES = 30L
    }
}

private class AndroidCellInfoSource(
    private val telephonyManager: TelephonyManager
) : CellInfoSource {

    override val sdkInt: Int
        get() = Build.VERSION.SDK_INT

    override fun getOperatorName(): String =
        telephonyManager.networkOperatorName.ifBlank {
            telephonyManager.simOperatorName.ifBlank { "Unknown" }
        }

    @SuppressLint("MissingPermission")
    override fun getAllCellMetrics(operatorName: String): List<RfMetrics> {
        val cells = telephonyManager.allCellInfo ?: emptyList()
        return cells.mapNotNull { extractCell(it, operatorName) }
    }

    @SuppressLint("MissingPermission")
    override fun requestCellInfoUpdate(
        executor: Executor,
        operatorName: String,
        onSuccess: (List<RfMetrics>) -> Unit,
        onError: (Int, Throwable?) -> Unit
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            onError(-1, null)
            return
        }
        telephonyManager.requestCellInfoUpdate(
            executor,
            object : TelephonyManager.CellInfoCallback() {
                override fun onCellInfo(cellInfo: MutableList<CellInfo>) {
                    onSuccess(cellInfo.mapNotNull { extractCell(it, operatorName) })
                }

                override fun onError(errorCode: Int, detail: Throwable?) {
                    onError(errorCode, detail)
                }
            }
        )
    }

    private fun extractCell(cell: CellInfo, operatorName: String): RfMetrics? {
        val tsMs = extractTimestampMs(cell)
        val registered = cell.isRegistered
        val base = when (cell) {
            is CellInfoLte -> extractLte(cell, operatorName)
            else -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && cell is CellInfoNr) {
                    extractNr(cell, operatorName)
                } else {
                    extractGeneric(cell, operatorName)
                }
            }
        }
        return base?.copy(cellInfoTimestampMs = tsMs, isRegistered = registered)
    }

    @Suppress("DEPRECATION")
    private fun extractTimestampMs(cell: CellInfo): Long? {
        val ms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            cell.timestampMillis
        } else {
            cell.timeStamp / 1_000_000L
        }
        return ms.takeIf { it > 0L }
    }

    // ---- LTE extraction ----

    private fun extractLte(cell: CellInfoLte, operator: String): RfMetrics? {
        val signal: CellSignalStrengthLte = cell.cellSignalStrength
        val identity = cell.cellIdentity

        val rawRsrp = signal.rsrp
        if (rawRsrp == CellInfo.UNAVAILABLE || rawRsrp !in -140..-40) return null
        val rsrp = rawRsrp.toDouble()
        val rsrq = signal.rsrq.takeUnless { it == CellInfo.UNAVAILABLE }?.toDouble()
        val sinr = signal.rssnr.takeUnless { it == CellInfo.UNAVAILABLE }?.toDouble()

        val ci = identity.ci
            .takeIf { it != CellInfo.UNAVAILABLE && it != Int.MAX_VALUE }
            ?.toString() ?: ""
        val pci = identity.pci.takeIf { it != CellInfo.UNAVAILABLE && it in 0..1007 }

        val earfcn = identity.earfcn.takeUnless { it == CellInfo.UNAVAILABLE }
        val band = if (earfcn != null) earfcnToBand(earfcn) else "LTE"

        return RfMetrics(rsrp, rsrq, sinr, ci, pci, band, "LTE", operator)
    }

    // ---- 5G NR extraction (API 29+) ----

    private fun extractNr(cell: CellInfoNr, operator: String): RfMetrics? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return extractGeneric(cell, operator)
        }

        val signal = cell.cellSignalStrength as? CellSignalStrengthNr
        val identity = cell.cellIdentity as? android.telephony.CellIdentityNr

        val rawRsrp = signal?.ssRsrp
        if (rawRsrp == null || rawRsrp == CellInfo.UNAVAILABLE || rawRsrp !in -140..-40) {
            return null
        }
        val rsrp = rawRsrp.toDouble()
        val rsrq = signal.ssRsrq.takeUnless { it == CellInfo.UNAVAILABLE }?.toDouble()
        val sinr = signal.ssSinr.takeUnless { it == CellInfo.UNAVAILABLE }?.toDouble()

        val nci = identity?.nci
            ?.takeIf { it != CellInfo.UNAVAILABLE.toLong() }
            ?.toString() ?: ""
        val pci = identity?.pci?.takeUnless { it == CellInfo.UNAVAILABLE }
        val nrarfcn = identity?.nrarfcn?.takeUnless { it == CellInfo.UNAVAILABLE }
        val band = if (nrarfcn != null) "n${nrarfcnToBand(nrarfcn)}" else "NR"

        return RfMetrics(rsrp, rsrq, sinr, nci, pci, band, "NR", operator)
    }

    // ---- Generic fallback ----

    private fun extractGeneric(cell: CellInfo, operator: String): RfMetrics? {
        val rawDbm = cell.cellSignalStrength.dbm
        if (rawDbm == CellInfo.UNAVAILABLE || rawDbm !in -140..-40) return null
        val rsrp = rawDbm.toDouble()
        return RfMetrics(rsrp, null, null, "", null, "Generic", "Cellular", operator)
    }

    // ---- EARFCN / NR-ARFCN → band mapping ----

    private fun earfcnToBand(earfcn: Int): String = when (earfcn) {
        in 0..599       -> "B1"
        in 600..1199    -> "B2"
        in 1200..1949   -> "B3"
        in 1950..2399   -> "B4"
        in 2400..2649   -> "B5"
        in 2750..3449   -> "B7"
        in 3450..3799   -> "B8"
        in 6150..6449   -> "B20"
        in 9210..9659   -> "B28"
        in 38650..39649 -> "B40"
        in 39650..41589 -> "B41"
        else            -> "EARFCN_$earfcn"
    }

    private fun nrarfcnToBand(nrarfcn: Int): String = when (nrarfcn) {
        in 151600..160600 -> "28"
        in 361000..376000 -> "3"
        in 422000..434000 -> "1"
        in 499200..537999 -> "41"
        in 620000..653333 -> "78"
        in 653334..680000 -> "77"
        else              -> "NR_$nrarfcn"
    }
}
