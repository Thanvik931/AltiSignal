package com.altisignal.agent

import com.altisignal.agent.data.local.MeasurementEntity
import com.altisignal.agent.data.model.toUploadDto
import com.google.gson.Gson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

class MeasurementDtoTest {

    @Test
    fun testEntityToUploadDtoConversion() {
        val entity = MeasurementEntity(
            id = 1,
            sessionId = "test-session-123",
            timestamp = "2026-11-27T10:00:00Z",
            longitude = 78.35,
            latitude = 17.44,
            altitude = 62.5,
            altitudeBand = "60",
            rsrp = -88.0,
            rsrq = -11.0,
            sinr = 7.0,
            cellId = "412588",
            pci = 120,
            band = "B40",
            networkType = "LTE",
            deviceModel = "Google Pixel 7",
            operator = "Airtel"
        )

        val dto = entity.toUploadDto()
        assertEquals(entity.timestamp, dto.timestamp)
        assertEquals(entity.longitude, dto.longitude, 0.0001)
        assertEquals(entity.latitude, dto.latitude, 0.0001)
        assertEquals(entity.altitudeBand, dto.altitudeBand)
        assertEquals(entity.rsrp, dto.rsrp, 0.1)

        val json = Gson().toJson(dto)
        assertNotNull(json)
        assert(json.contains("\"altitude_band\":\"60\""))
        assert(json.contains("\"cell_id\":\"412588\""))
        assert(json.contains("\"network_type\":\"LTE\""))
    }
}
