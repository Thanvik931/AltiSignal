package com.altisignal.agent.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * Local offline buffer for raw RF & altitude measurements.
 * FR-1: Record RSRP, RSRQ, SINR, cell ID, PCI, band, GPS lat/lon, altitude.
 * FR-2: Tagged with altitude band.
 * FR-3: Buffer readings locally until uploaded.
 */
@Entity(
    tableName = "measurements",
    indices = [
        Index(value = ["isUploaded"]),
        Index(value = ["sessionId"]),
        Index(value = ["timestamp"]),
        Index(value = ["ownerId"])
    ]
)
data class MeasurementEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,
    val ownerId: Long = 0L,
    val sessionId: String,
    val timestamp: String,
    val longitude: Double,
    val latitude: Double,
    val altitude: Double,
    val altitudeBand: String, // "0", "30", "60", "90", "120"
    val rawPressureHpa: Double? = null,
    val referencePressureHpa: Double? = null,
    val rsrp: Double,
    val rsrq: Double?,
    val sinr: Double?,
    val cellId: String,
    val pci: Int?,
    val band: String,
    val networkType: String,
    val deviceModel: String,
    val operator: String,
    val cellInfoTimestamp: Long? = null,
    val wasRefreshed: Boolean? = null,
    val isRegistered: Boolean? = null,
    val nrRsrp: Double? = null,
    val nrRsrq: Double? = null,
    val nrSinr: Double? = null,
    val nrPci: Int? = null,
    val nrBand: String? = null,
    val connectionMode: String? = null,
    val isUploaded: Boolean = false,
    val uploadAttempts: Int = 0
)
