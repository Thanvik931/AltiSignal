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

/**
 * Snapshot of the RF metrics captured from the cellular modem.
 */
data class RfMetrics(
    val rsrp: Double,
    val rsrq: Double?,
    val sinr: Double?,
    val cellId: String,
    val pci: Int?,
    val band: String,
    val networkType: String,
    val operator: String
)

/**
 * Reads LTE / NR cell signal metrics from the system TelephonyManager.
 *
 * Prioritises the registered (serving) cell, falls back to the
 * strongest visible cell, and clamps RSRP to the 3GPP-defined range
 * [-140, -40] dBm.
 */
class TelephonyCollector(context: Context) {

    private val telephonyManager =
        context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager

    @SuppressLint("MissingPermission")
    fun collect(): RfMetrics? {
        val operatorName = telephonyManager.networkOperatorName.ifBlank {
            telephonyManager.simOperatorName.ifBlank { "Unknown" }
        }

        val cells: List<CellInfo> = try {
            telephonyManager.allCellInfo ?: emptyList()
        } catch (_: SecurityException) {
            return null
        }

        if (cells.isEmpty()) return null

        val primary = cells.firstOrNull { it.isRegistered } ?: cells.first()

        return when (primary) {
            is CellInfoLte -> extractLte(primary, operatorName)
            else -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && primary is CellInfoNr) {
                    extractNr(primary, operatorName)
                } else {
                    extractGeneric(primary, operatorName)
                }
            }
        }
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
        val rsrq = signal?.ssRsrq?.takeUnless { it == CellInfo.UNAVAILABLE }?.toDouble()
        val sinr = signal?.ssSinr?.takeUnless { it == CellInfo.UNAVAILABLE }?.toDouble()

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
