package com.altisignal.agent.worker

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.altisignal.agent.AltiSignalApp
import com.altisignal.agent.data.model.BatchUploadRequest
import com.altisignal.agent.data.model.toUploadDto
import java.util.concurrent.TimeUnit

/**
 * Periodic WorkManager job that drains the local measurement buffer
 * to the backend in 100-reading batches (FR-3).
 *
 * Only runs when the device has network connectivity.  Retries with
 * exponential backoff on transient failures and increments the per-row
 * attempt counter so stale readings can be pruned later.
 */
class UploadWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val app = applicationContext as AltiSignalApp
        val dao = app.database.measurementDao()
        val api = app.networkClient.createApi()

        if (!app.sessionManager.isLoggedIn) return Result.failure()

        val batch = dao.getUnuploadedBatch(limit = 100)
        if (batch.isEmpty()) return Result.success()

        val ids = batch.map { it.id }
        val dtoList = batch.map { it.toUploadDto() }

        return try {
            val response = api.uploadBatch(BatchUploadRequest(readings = dtoList))
            if (response.isSuccessful) {
                dao.markUploaded(ids)
                Result.success()
            } else {
                dao.incrementAttempts(ids)
                Result.retry()
            }
        } catch (e: Exception) {
            Log.w(TAG, "Upload batch failed, will retry", e)
            dao.incrementAttempts(ids)
            Result.retry()
        }
    }

    companion object {
        private const val TAG = "UploadWorker"
        private const val WORK_NAME = "altisignal_upload"

        fun schedulePeriodic(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<UploadWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}
