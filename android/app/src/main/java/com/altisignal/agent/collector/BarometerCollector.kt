package com.altisignal.agent.collector

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Reads barometric pressure and converts it to relative altitude above a
 * user-calibrated ground reference (FR-2).  When no ground reference has
 * been set, falls back to standard atmospheric pressure (1013.25 hPa).
 *
 * On devices without a barometer the [isAvailable] flag is false and
 * [getRelativeAltitudeMeters] returns 0.
 */
class BarometerCollector(context: Context) : SensorEventListener {

    private val sensorManager =
        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val pressureSensor: Sensor? =
        sensorManager.getDefaultSensor(Sensor.TYPE_PRESSURE)

    private val _currentPressureHpa = MutableStateFlow<Float?>(null)
    val currentPressureHpa: StateFlow<Float?> = _currentPressureHpa.asStateFlow()

    private val _altitudeMeters = MutableStateFlow<Double?>(null)
    val altitudeMeters: StateFlow<Double?> = _altitudeMeters.asStateFlow()

    var groundReferencePressureHpa: Float? = null
        private set

    val isAvailable: Boolean
        get() = pressureSensor != null

    fun start() {
        pressureSensor?.let {
            sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }
    }

    fun stop() {
        sensorManager.unregisterListener(this)
    }

    /** Sets the current pressure reading as the 0-m ground reference. */
    fun calibrateGroundReference() {
        groundReferencePressureHpa = _currentPressureHpa.value
    }

    fun resetGroundReference() {
        groundReferencePressureHpa = null
    }

    /** Returns the latest raw TYPE_PRESSURE reading in hPa, or null if unavailable. */
    fun getCurrentPressureHpa(): Double? = _currentPressureHpa.value?.toDouble()

    /** Returns the launch ground reference pressure in hPa, or null if not calibrated. */
    fun getReferencePressureHpa(): Double? = groundReferencePressureHpa?.toDouble()

    /**
     * Returns height in metres above the ground reference, or null if no
     * barometer reading is available yet.
     */
    fun getRelativeAltitudeMeters(): Double? {
        val currentP = _currentPressureHpa.value ?: return null
        val baseP = groundReferencePressureHpa ?: SensorManager.PRESSURE_STANDARD_ATMOSPHERE
        return SensorManager.getAltitude(baseP, currentP)
            .toDouble()
            .coerceAtLeast(0.0)
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type != Sensor.TYPE_PRESSURE) return
        val pressureHpa = event.values[0]
        _currentPressureHpa.value = pressureHpa
        if (groundReferencePressureHpa == null) {
            groundReferencePressureHpa = pressureHpa
        }
        _altitudeMeters.value = SensorManager.getAltitude(
            groundReferencePressureHpa ?: SensorManager.PRESSURE_STANDARD_ATMOSPHERE,
            pressureHpa
        ).toDouble().coerceAtLeast(0.0)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        // No action needed
    }
}
