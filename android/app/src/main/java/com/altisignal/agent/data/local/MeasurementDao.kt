package com.altisignal.agent.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

data class SessionStats(
    val totalRecorded: Int,
    val uploadedCount: Int,
    val pendingCount: Int
)

@Dao
interface MeasurementDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(measurement: MeasurementEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(measurements: List<MeasurementEntity>)

    @Query(
        "SELECT * FROM measurements " +
            "WHERE isUploaded = 0 AND (ownerId = :ownerId OR ownerId = 0) AND uploadAttempts < 100 " +
            "ORDER BY id ASC LIMIT :limit"
    )
    suspend fun getUnuploadedBatch(ownerId: Long, limit: Int = 500): List<MeasurementEntity>

    @Query("UPDATE measurements SET isUploaded = 1 WHERE id IN (:ids)")
    suspend fun markUploaded(ids: List<Long>)

    @Query("UPDATE measurements SET uploadAttempts = uploadAttempts + 1 WHERE id IN (:ids)")
    suspend fun incrementAttempts(ids: List<Long>)

    @Query("UPDATE measurements SET uploadAttempts = 999 WHERE id IN (:ids)")
    suspend fun markRejected(ids: List<Long>)

    @Query(
        "SELECT COUNT(*) FROM measurements " +
            "WHERE isUploaded = 0 AND (ownerId = :ownerId OR ownerId = 0) AND uploadAttempts < 100"
    )
    fun getPendingCount(ownerId: Long): Flow<Int>

    @Query("SELECT COUNT(*) FROM measurements")
    fun getTotalCount(): Flow<Int>

    @Query("""
        SELECT 
            COUNT(*) as totalRecorded,
            SUM(CASE WHEN isUploaded = 1 THEN 1 ELSE 0 END) as uploadedCount,
            SUM(CASE WHEN isUploaded = 0 THEN 1 ELSE 0 END) as pendingCount
        FROM measurements
        WHERE sessionId = :sessionId
    """)
    fun getSessionStats(sessionId: String): Flow<SessionStats?>

    @Query("DELETE FROM measurements WHERE isUploaded = 1 AND id < :beforeId")
    suspend fun pruneOldUploaded(beforeId: Long)
}
