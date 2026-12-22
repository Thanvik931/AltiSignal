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
}
