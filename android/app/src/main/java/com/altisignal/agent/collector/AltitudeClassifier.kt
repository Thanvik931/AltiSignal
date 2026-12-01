package com.altisignal.agent.collector

/**
 * Maps a continuous altitude value (metres above ground) into one of
 * five discrete bands that match the Django backend's
 * `classify_altitude_band()` logic.
 *
 * Band boundaries:
 *   0 m   →  [0, 15)
 *  30 m   →  [15, 45)
 *  60 m   →  [45, 75)
 *  90 m   →  [75, 105)
 * 120 m   →  [105, ∞)
 */
object AltitudeClassifier {

    const val BAND_GROUND = "0"
    const val BAND_30 = "30"
    const val BAND_60 = "60"
    const val BAND_90 = "90"
    const val BAND_120 = "120"

    val AVAILABLE_BANDS = listOf(BAND_GROUND, BAND_30, BAND_60, BAND_90, BAND_120)

    fun classify(altitudeMeters: Double): String = when {
        altitudeMeters < 15.0  -> BAND_GROUND
        altitudeMeters < 45.0  -> BAND_30
        altitudeMeters < 75.0  -> BAND_60
        altitudeMeters < 105.0 -> BAND_90
        else                   -> BAND_120
    }
}
