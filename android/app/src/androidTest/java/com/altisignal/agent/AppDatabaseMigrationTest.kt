package com.altisignal.agent

import androidx.room.testing.MigrationTestHelper
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.altisignal.agent.data.local.AppDatabase
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Device/emulator instrumentation test verifying Room MIGRATION_2_3 preserves
 * existing rows and adds nullable rawPressureHpa / referencePressureHpa columns.
 */
@RunWith(AndroidJUnit4::class)
class AppDatabaseMigrationTest {

    @get:Rule
    val helper: MigrationTestHelper = MigrationTestHelper(
        InstrumentationRegistry.getInstrumentation(),
        AppDatabase::class.java
    )

    @Test
    fun migrate2To3_addsNullablePressureColumns() {
        helper.createDatabase("migration-test", 2).apply {
            execSQL(
                """
                INSERT INTO measurements (
                    ownerId, sessionId, timestamp, longitude, latitude, altitude,
                    altitudeBand, rsrp, rsrq, sinr, cellId, pci, band,
                    networkType, deviceModel, operator, isUploaded, uploadAttempts
                ) VALUES (
                    1, 's1', '2026-12-22T00:00:00Z', 78.35, 17.44, 30.0,
                    '30', -88.0, -10.0, 5.0, '123', 42, 'B40',
                    'LTE', 'Pixel', 'Airtel', 0, 0
                )
                """.trimIndent()
            )
            close()
        }

        val db = helper.runMigrationsAndValidate("migration-test", 3, true, AppDatabase.MIGRATION_2_3)
        val cursor = db.query("SELECT rawPressureHpa, referencePressureHpa FROM measurements WHERE sessionId = 's1'")
        assert(cursor.moveToFirst())
        assert(cursor.isNull(0))
        assert(cursor.isNull(1))
        cursor.close()
    }

    @Test
    fun migrate3To4_addsNullableCellFreshnessColumns() {
        helper.createDatabase("migration-test-3-4", 3).apply {
            execSQL(
                """
                INSERT INTO measurements (
                    ownerId, sessionId, timestamp, longitude, latitude, altitude,
                    altitudeBand, rawPressureHpa, referencePressureHpa,
                    rsrp, rsrq, sinr, cellId, pci, band,
                    networkType, deviceModel, operator, isUploaded, uploadAttempts
                ) VALUES (
                    1, 's3', '2026-12-22T00:00:00Z', 78.35, 17.44, 30.0,
                    '30', 950.0, 953.5,
                    -88.0, -10.0, 5.0, '123', 42, 'B40',
                    'LTE', 'Pixel', 'Airtel', 0, 0
                )
                """.trimIndent()
            )
            close()
        }

        val db = helper.runMigrationsAndValidate("migration-test-3-4", 4, true, AppDatabase.MIGRATION_3_4)
        val cursor = db.query("SELECT cellInfoTimestamp, wasRefreshed, isRegistered FROM measurements WHERE sessionId = 's3'")
        assert(cursor.moveToFirst())
        assert(cursor.isNull(0))
        assert(cursor.isNull(1))
        assert(cursor.isNull(2))
        cursor.close()
    }

    @Test
    fun migrate4To5_addsNullableNsaColumns() {
        helper.createDatabase("migration-test-4-5", 4).apply {
            execSQL(
                """
                INSERT INTO measurements (
                    ownerId, sessionId, timestamp, longitude, latitude, altitude,
                    altitudeBand, rawPressureHpa, referencePressureHpa,
                    rsrp, rsrq, sinr, cellId, pci, band,
                    networkType, deviceModel, operator,
                    cellInfoTimestamp, wasRefreshed, isRegistered,
                    isUploaded, uploadAttempts
                ) VALUES (
                    1, 's4', '2026-12-22T00:00:00Z', 78.35, 17.44, 30.0,
                    '30', 950.0, 953.5,
                    -88.0, -10.0, 5.0, '123', 42, 'B40',
                    'LTE', 'Pixel', 'Airtel',
                    123456, 1, 1,
                    0, 0
                )
                """.trimIndent()
            )
            close()
        }

        val db = helper.runMigrationsAndValidate("migration-test-4-5", 5, true, AppDatabase.MIGRATION_4_5)
        val cursor = db.query(
            "SELECT nrRsrp, nrRsrq, nrSinr, nrPci, nrBand, connectionMode FROM measurements WHERE sessionId = 's4'"
        )
        assert(cursor.moveToFirst())
        for (i in 0..5) {
            assert(cursor.isNull(i))
        }
        cursor.close()
    }
}
