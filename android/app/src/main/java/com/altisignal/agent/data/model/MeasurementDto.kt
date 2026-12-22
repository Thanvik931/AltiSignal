package com.altisignal.agent.data.model

import com.altisignal.agent.data.local.MeasurementEntity
import com.google.gson.annotations.SerializedName

data class MeasurementUploadDto(
    val timestamp: String,
    val longitude: Double,
    val latitude: Double,
    val altitude: Double,
    @SerializedName("altitude_band")
    val altitudeBand: String,
    @SerializedName("raw_pressure_hpa")
    val rawPressureHpa: Double? = null,
    @SerializedName("reference_pressure_hpa")
    val referencePressureHpa: Double? = null,
    val rsrp: Double,
    val rsrq: Double?,
    val sinr: Double?,
    @SerializedName("cell_id")
    val cellId: String,
    val pci: Int?,
    val band: String,
    @SerializedName("network_type")
    val networkType: String,
    @SerializedName("device_model")
    val deviceModel: String,
    val operator: String,
    @SerializedName("cell_info_timestamp")
    val cellInfoTimestamp: Long? = null,
    @SerializedName("was_refreshed")
    val wasRefreshed: Boolean? = null,
    @SerializedName("is_registered")
    val isRegistered: Boolean? = null,
    @SerializedName("nr_rsrp")
    val nrRsrp: Double? = null,
    @SerializedName("nr_rsrq")
    val nrRsrq: Double? = null,
    @SerializedName("nr_sinr")
    val nrSinr: Double? = null,
    @SerializedName("nr_pci")
    val nrPci: Int? = null,
    @SerializedName("nr_band")
    val nrBand: String? = null,
    @SerializedName("connection_mode")
    val connectionMode: String? = null
)

data class BatchUploadRequest(
    val readings: List<MeasurementUploadDto>
)

data class BatchUploadErrorItem(
    val index: Int,
    val errors: Any? = null
)

data class BatchUploadResponse(
    val accepted: Int,
    val rejected: Int,
    val errors: List<BatchUploadErrorItem>? = null,
    val message: String?
)

fun MeasurementEntity.toUploadDto(): MeasurementUploadDto {
    return MeasurementUploadDto(
        timestamp = timestamp,
        longitude = longitude,
        latitude = latitude,
        altitude = altitude,
        altitudeBand = altitudeBand,
        rawPressureHpa = rawPressureHpa,
        referencePressureHpa = referencePressureHpa,
        rsrp = rsrp,
        rsrq = rsrq,
        sinr = sinr,
        cellId = cellId,
        pci = pci,
        band = band,
        networkType = networkType,
        deviceModel = deviceModel,
        operator = operator,
        cellInfoTimestamp = cellInfoTimestamp,
        wasRefreshed = wasRefreshed,
        isRegistered = isRegistered,
        nrRsrp = nrRsrp,
        nrRsrq = nrRsrq,
        nrSinr = nrSinr,
        nrPci = nrPci,
        nrBand = nrBand,
        connectionMode = connectionMode
    )
}
