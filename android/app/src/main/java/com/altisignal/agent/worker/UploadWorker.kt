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
 * to the backend in batches (FR-3) for the currently signed-in owner.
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
        val ownerId = app.sessionManager.contributorId

        var batches = 0
        while (batches < 10) {
            val batch = dao.getUnuploadedBatch(ownerId = ownerId, limit = 500)
            if (batch.isEmpty()) break

            val ids = batch.map { it.id }
            val dtoList = batch.map { it.toUploadDto() }

            try {
                val response = api.uploadBatch(BatchUploadRequest(readings = dtoList))
                if (response.isSuccessful) {
                    val rejectedIndices = response.body()?.errors?.map { it.index }?.toSet() ?: emptySet()
                    val acceptedIds = batch.mapIndexedNotNull { idx, item ->
                        if (idx !in rejectedIndices) item.id else null
                    }
                    val rejectedIds = batch.mapIndexedNotNull { idx, item ->
                        if (idx in rejectedIndices) item.id else null
                    }
                    if (acceptedIds.isNotEmpty()) {
                        dao.markUploaded(acceptedIds)
                    }
                    if (rejectedIds.isNotEmpty()) {
                        dao.markRejected(rejectedIds)
                    }
                    val maxId = acceptedIds.maxOrNull() ?: 0L
                    if (maxId > 1000L) {
                        dao.pruneOldUploaded(maxId - 1000L)
                    }
                    batches++
                } else if (response.code() == 400) {
                    dao.incrementAttempts(ids)
                    return Result.failure()
                } else {
                    return Result.retry()
                }
            } catch (e: Exception) {
                Log.w(TAG, "Upload batch failed, will retry", e)
                return Result.retry()
            }
        }
        return Result.success()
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
