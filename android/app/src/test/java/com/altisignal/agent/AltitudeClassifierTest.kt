package com.altisignal.agent

import com.altisignal.agent.collector.AltitudeClassifier
import org.junit.Assert.assertEquals
import org.junit.Test

class AltitudeClassifierTest {

    @Test
    fun testGroundLevel() {
        assertEquals(AltitudeClassifier.BAND_GROUND, AltitudeClassifier.classify(0.0))
        assertEquals(AltitudeClassifier.BAND_GROUND, AltitudeClassifier.classify(10.5))
        assertEquals(AltitudeClassifier.BAND_GROUND, AltitudeClassifier.classify(14.9))
    }

    @Test
    fun testBand30() {
        assertEquals(AltitudeClassifier.BAND_30, AltitudeClassifier.classify(15.0))
        assertEquals(AltitudeClassifier.BAND_30, AltitudeClassifier.classify(30.0))
        assertEquals(AltitudeClassifier.BAND_30, AltitudeClassifier.classify(44.9))
    }

    @Test
    fun testBand60() {
        assertEquals(AltitudeClassifier.BAND_60, AltitudeClassifier.classify(45.0))
        assertEquals(AltitudeClassifier.BAND_60, AltitudeClassifier.classify(60.0))
        assertEquals(AltitudeClassifier.BAND_60, AltitudeClassifier.classify(74.9))
    }

    @Test
    fun testBand90() {
        assertEquals(AltitudeClassifier.BAND_90, AltitudeClassifier.classify(75.0))
        assertEquals(AltitudeClassifier.BAND_90, AltitudeClassifier.classify(90.0))
        assertEquals(AltitudeClassifier.BAND_90, AltitudeClassifier.classify(104.9))
    }

    @Test
    fun testBand120() {
        assertEquals(AltitudeClassifier.BAND_120, AltitudeClassifier.classify(105.0))
        assertEquals(AltitudeClassifier.BAND_120, AltitudeClassifier.classify(120.0))
        assertEquals(AltitudeClassifier.BAND_120, AltitudeClassifier.classify(250.0))
    }
}
