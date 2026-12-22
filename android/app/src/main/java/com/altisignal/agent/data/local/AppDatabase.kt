package com.altisignal.agent.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [MeasurementEntity::class],
    version = 5,
    exportSchema = true
)
abstract class AppDatabase : RoomDatabase() {

    abstract fun measurementDao(): MeasurementDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE measurements ADD COLUMN ownerId INTEGER NOT NULL DEFAULT 0")
                db.execSQL("CREATE INDEX IF NOT EXISTS index_measurements_ownerId ON measurements(ownerId)")
            }
        }

        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE measurements ADD COLUMN rawPressureHpa REAL")
                db.execSQL("ALTER TABLE measurements ADD COLUMN referencePressureHpa REAL")
            }
        }

        val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE measurements ADD COLUMN cellInfoTimestamp INTEGER")
                db.execSQL("ALTER TABLE measurements ADD COLUMN wasRefreshed INTEGER")
                db.execSQL("ALTER TABLE measurements ADD COLUMN isRegistered INTEGER")
            }
        }

        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE measurements ADD COLUMN nrRsrp REAL")
                db.execSQL("ALTER TABLE measurements ADD COLUMN nrRsrq REAL")
                db.execSQL("ALTER TABLE measurements ADD COLUMN nrSinr REAL")
                db.execSQL("ALTER TABLE measurements ADD COLUMN nrPci INTEGER")
                db.execSQL("ALTER TABLE measurements ADD COLUMN nrBand TEXT")
                db.execSQL("ALTER TABLE measurements ADD COLUMN connectionMode TEXT")
            }
        }

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "altisignal_buffer.db"
                )
                    .addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5)
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
