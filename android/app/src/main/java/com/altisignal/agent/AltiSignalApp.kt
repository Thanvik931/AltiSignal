package com.altisignal.agent

import android.app.Application
import com.altisignal.agent.data.api.AltiSignalApi
import com.altisignal.agent.data.api.NetworkClient
import com.altisignal.agent.data.auth.SessionManager
import com.altisignal.agent.data.local.AppDatabase
import com.altisignal.agent.worker.UploadWorker

/**
 * Application entry point.
 *
 * Initialises the local Room database, encrypted session storage,
 * and the authenticated HTTP client. Schedules periodic background
 * uploads via WorkManager so buffered measurements reach the backend
 * even when the UI is not in the foreground (FR-3).
 */
class AltiSignalApp : Application() {

    lateinit var database: AppDatabase
        private set

    lateinit var sessionManager: SessionManager
        private set

    lateinit var networkClient: NetworkClient
        private set

    override fun onCreate() {
        super.onCreate()
        database = AppDatabase.getInstance(this)
        sessionManager = SessionManager(this)
        networkClient = NetworkClient(sessionManager)

        UploadWorker.schedulePeriodic(this)
    }
}
