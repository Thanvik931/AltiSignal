package com.altisignal.agent.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import com.altisignal.agent.AltiSignalApp
import com.altisignal.agent.collector.AltitudeClassifier
import com.altisignal.agent.collector.BarometerCollector
import com.altisignal.agent.collector.LocationCollector
import com.altisignal.agent.collector.TelephonyCollector
import com.altisignal.agent.data.local.MeasurementEntity
import com.altisignal.agent.ui.MainActivity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Foreground service that records cellular RF + GPS + altitude at 1 Hz.
 *
 * Runs as a foreground service with a persistent notification so the OS
 * does not kill the recording loop.  Each sample is written to the local
 * Room buffer (FR-1, FR-2).  The service is controlled via [start] and
 * [stop] companion helpers that the UI calls; they build explicit Intents
 * with [ACTION_START] / [ACTION_STOP].
 */
class RecordingService : Service() {

    private val serviceJob = Job()
    private val serviceScope = CoroutineScope(Dispatchers.IO + serviceJob)

    private lateinit var telephonyCollector: TelephonyCollector
    private lateinit var locationCollector: LocationCollector
    private lateinit var barometerCollector: BarometerCollector
    @Volatile
    private var groundGpsAltitudeM: Double? = null
    private var recordingJob: Job? = null

    private var currentSessionId: String = ""
    private var selectedAltitudeBand: String = AltitudeClassifier.BAND_GROUND

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()

        telephonyCollector = TelephonyCollector(this)
        locationCollector = LocationCollector(this)
        barometerCollector = BarometerCollector(this)

        locationCollector.start()
        barometerCollector.start()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                selectedAltitudeBand =
                    intent.getStringExtra(EXTRA_ALTITUDE_BAND) ?: AltitudeClassifier.BAND_GROUND
                val sessionId =
                    intent.getStringExtra(EXTRA_SESSION_ID) ?: UUID.randomUUID().toString()
                startRecording(sessionId)
            }
            ACTION_STOP -> stopRecording()
            ACTION_CALIBRATE_GROUND -> {
                barometerCollector.calibrateGroundReference()
                groundGpsAltitudeM = locationCollector.currentFix.value?.altitude
            }
        }
        return START_NOT_STICKY
    }

    private fun startRecording(sessionId: String) {
        if (recordingJob?.isActive == true) return
        currentSessionId = sessionId
        _isRecording.value = true
        _activeSessionId.value = sessionId
        barometerCollector.calibrateGroundReference()
        groundGpsAltitudeM = locationCollector.currentFix.value?.altitude

        startForeground(NOTIFICATION_ID, buildNotification("Recording at 1 Hz…"))

        recordingJob = serviceScope.launch {
            val isoFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }

            val app = application as AltiSignalApp
            val dao = app.database.measurementDao()

            try {
                while (isActive && _isRecording.value) {
                    val iterationStartMs = android.os.SystemClock.elapsedRealtime()
                    try {
                        val rf = telephonyCollector.collect()
                        val fix = locationCollector.currentFix.value
                        val baroAltitude = barometerCollector.getRelativeAltitudeMeters()
                        val rawPressureHpa = barometerCollector.getCurrentPressureHpa()
                        val referencePressureHpa = barometerCollector.getReferencePressureHpa()

                        if (rf != null && fix != null) {
                            if (groundGpsAltitudeM == null) {
                                groundGpsAltitudeM = fix.altitude
                            }
                            val gpsAgl = (fix.altitude - (groundGpsAltitudeM ?: fix.altitude)).coerceAtLeast(0.0)
                            val finalAltitude = baroAltitude ?: gpsAgl
                            val band = selectedAltitudeBand.ifBlank {
                                AltitudeClassifier.classify(finalAltitude)
                            }

                            val entity = MeasurementEntity(
                                ownerId = app.sessionManager.contributorId,
                                sessionId = currentSessionId,
                                timestamp = isoFormat.format(Date()),
                                longitude = fix.longitude,
                                latitude = fix.latitude,
                                altitude = finalAltitude,
                                altitudeBand = band,
                                rawPressureHpa = rawPressureHpa,
                                referencePressureHpa = referencePressureHpa,
                                rsrp = rf.rsrp,
                                rsrq = rf.rsrq,
                                sinr = rf.sinr,
                                cellId = rf.cellId,
                                pci = rf.pci,
                                band = rf.band,
                                networkType = rf.networkType,
                                deviceModel = "${Build.MANUFACTURER} ${Build.MODEL}",
                                operator = rf.operator,
                                cellInfoTimestamp = rf.cellInfoTimestampMs,
                                wasRefreshed = rf.wasRefreshed,
                                isRegistered = rf.isRegistered,
                                nrRsrp = rf.nrRsrp,
                                nrRsrq = rf.nrRsrq,
                                nrSinr = rf.nrSinr,
                                nrPci = rf.nrPci,
                                nrBand = rf.nrBand,
                                connectionMode = rf.connectionMode
                            )

                            dao.insert(entity)
                            _latestMeasurement.value = entity

                            updateNotification(
                                "RSRP: ${rf.rsrp.toInt()} dBm · Alt: ${finalAltitude.toInt()}m (${band}m)"
                            )
                        }
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        Log.e("RecordingService", "Error capturing telemetry sample", e)
                    }

                    val remainingDelayMs = computeRemainingDelayMs(
                        iterationStartMs = iterationStartMs,
                        iterationEndMs = android.os.SystemClock.elapsedRealtime()
                    )
                    if (remainingDelayMs > 0L) {
                        delay(remainingDelayMs)
                    }
                }
            } finally {
                _isRecording.value = false
                _activeSessionId.value = null
                _latestMeasurement.value = null
            }
        }
    }

    private fun stopRecording() {
        _isRecording.value = false
        recordingJob?.cancel()
        recordingJob = null
        _activeSessionId.value = null
        _latestMeasurement.value = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        super.onDestroy()
        _isRecording.value = false
        _activeSessionId.value = null
        _latestMeasurement.value = null
        recordingJob?.cancel()
        recordingJob = null
        locationCollector.stop()
        barometerCollector.stop()
        serviceJob.cancel()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    // ---- Notification helpers ----

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "AltiSignal Recording",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Live 1 Hz cellular & altitude recording status"
            }
            getSystemService(NotificationManager::class.java)
                .createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val openPending = PendingIntent.getActivity(
            this, 0, openIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = Intent(this, RecordingService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this, 1, stopIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("AltiSignal Active")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentIntent(openPending)
            .addAction(android.R.drawable.ic_media_pause, "Stop", stopPending)
            .setOngoing(true)
            .build()
    }

    private fun updateNotification(text: String) {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(NOTIFICATION_ID, buildNotification(text))
    }

    companion object {
        private const val CHANNEL_ID = "altisignal_recording"
        private const val NOTIFICATION_ID = 1001

        const val ACTION_START = "ACTION_START"
        const val ACTION_STOP = "ACTION_STOP"
        const val ACTION_CALIBRATE_GROUND = "ACTION_CALIBRATE_GROUND"
        const val EXTRA_ALTITUDE_BAND = "EXTRA_ALTITUDE_BAND"
        const val EXTRA_SESSION_ID = "EXTRA_SESSION_ID"

        private val _isRecording = MutableStateFlow(false)
        val isRecording: StateFlow<Boolean> = _isRecording.asStateFlow()

        private val _activeSessionId = MutableStateFlow<String?>(null)
        val activeSessionId: StateFlow<String?> = _activeSessionId.asStateFlow()

        private val _latestMeasurement = MutableStateFlow<MeasurementEntity?>(null)
        val latestMeasurement: StateFlow<MeasurementEntity?> = _latestMeasurement.asStateFlow()

        fun start(context: Context, altitudeBand: String, sessionId: String) {
            val intent = Intent(context, RecordingService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_ALTITUDE_BAND, altitudeBand)
                putExtra(EXTRA_SESSION_ID, sessionId)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, RecordingService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }

        const val SAMPLE_PERIOD_MS = 1000L

        internal fun computeRemainingDelayMs(
            iterationStartMs: Long,
            iterationEndMs: Long,
            periodMs: Long = SAMPLE_PERIOD_MS
        ): Long {
            val elapsedMs = (iterationEndMs - iterationStartMs).coerceAtLeast(0L)
            return (periodMs - elapsedMs).coerceAtLeast(0L)
        }

        fun calibrateGround(context: Context) {
            val intent = Intent(context, RecordingService::class.java).apply {
                action = ACTION_CALIBRATE_GROUND
            }
            context.startService(intent)
        }
    }
}
