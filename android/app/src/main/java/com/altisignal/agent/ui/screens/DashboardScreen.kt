package com.altisignal.agent.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.altisignal.agent.AltiSignalApp
import com.altisignal.agent.collector.AltitudeClassifier
import com.altisignal.agent.data.model.BatchUploadRequest
import com.altisignal.agent.data.model.ConsentRequest
import com.altisignal.agent.data.model.toUploadDto
import com.altisignal.agent.service.RecordingService
import com.altisignal.agent.ui.theme.DarkSurface
import com.altisignal.agent.ui.theme.SignalCyan
import com.altisignal.agent.ui.theme.SignalGreen
import com.altisignal.agent.ui.theme.SignalRed
import com.altisignal.agent.ui.theme.SignalYellow
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID

/**
 * Live telemetry dashboard and recording controls.
 *
 * [canRecord] is wired to MainActivity.hasPermissions so recording cannot
 * start before location permission is granted.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    onLogout: () -> Unit,
    canRecord: Boolean = true
) {
    val context = LocalContext.current
    val app = context.applicationContext as AltiSignalApp
    val sessionManager = app.sessionManager
    val dao = remember { app.database.measurementDao() }
    val api = remember { app.networkClient.createApi() }

    val isRecording by RecordingService.isRecording.collectAsState()
    val activeSessionId by RecordingService.activeSessionId.collectAsState()
    val latestMeasurement by RecordingService.latestMeasurement.collectAsState()

    val pendingCount by remember(sessionManager.contributorId) {
        dao.getPendingCount(sessionManager.contributorId)
    }.collectAsState(initial = 0)

    // Keep showing the last session's summary after recording stops.
    var lastSessionId by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(activeSessionId) {
        activeSessionId?.let { lastSessionId = it }
    }
    val statsSessionId = activeSessionId ?: lastSessionId ?: ""
    val sessionStats by remember(statsSessionId) { dao.getSessionStats(statsSessionId) }
        .collectAsState(initial = null)

    var selectedAltitudeBand by remember { mutableStateOf(AltitudeClassifier.BAND_60) }
    var isSyncing by remember { mutableStateOf(false) }
    var syncMessage by remember { mutableStateOf<String?>(null) }
    var calibratedMessage by remember { mutableStateOf<String?>(null) }
    var needsConsent by remember { mutableStateOf(false) }
    var isAcceptingConsent by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        try {
            val res = api.getProfile()
            if (res.isSuccessful && res.body()?.privacyAccepted == false) {
                needsConsent = true
            }
        } catch (_: Exception) {
            // Keep working offline; 403 on upload will also prompt consent.
        }
    }

    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(16.dp)
            .verticalScroll(rememberScrollState())
    ) {
        // ---- Contributor header ----
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "Contributor: ${sessionManager.username ?: "Agent"}",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp
                )
                Text(
                    text = "ID: ${sessionManager.contributorId.takeIf { it > 0 } ?: "Active"}",
                    color = Color.Gray,
                    fontSize = 12.sp
                )
            }
            OutlinedButton(
                onClick = {
                    RecordingService.stop(context)
                    onLogout()
                },
                shape = RoundedCornerShape(8.dp)
            ) {
                Text("Logout", fontSize = 12.sp, color = Color.Gray)
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        if (needsConsent) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = DarkSurface),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        "PRIVACY CONSENT REQUIRED",
                        color = SignalYellow,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        "Accept AltiSignal's DPDP Privacy Policy to upload GPS & RF telemetry.",
                        color = Color.LightGray,
                        fontSize = 12.sp
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Button(
                        onClick = {
                            isAcceptingConsent = true
                            scope.launch {
                                try {
                                    val res = api.acceptConsent(ConsentRequest())
                                    if (res.isSuccessful) {
                                        needsConsent = false
                                        syncMessage = "Privacy consent recorded. Tap Sync to upload."
                                    } else {
                                        syncMessage = "Consent failed (HTTP ${res.code()})"
                                    }
                                } catch (_: Exception) {
                                    syncMessage = "Consent failed - check connection"
                                } finally {
                                    isAcceptingConsent = false
                                }
                            }
                        },
                        enabled = !isAcceptingConsent,
                        colors = ButtonDefaults.buttonColors(containerColor = SignalCyan)
                    ) {
                        Text(
                            if (isAcceptingConsent) "Saving..." else "Accept Privacy Policy",
                            color = Color.Black,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
        }

        // ---- Live RF signal card ----
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = DarkSurface),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        "LIVE RF TELEMETRY (1 Hz)",
                        color = SignalCyan,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                    val statusText = if (isRecording) "RECORDING" else "IDLE"
                    val statusColor = if (isRecording) SignalGreen else Color.Gray
                    Text(statusText, color = statusColor, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }

                Spacer(modifier = Modifier.height(12.dp))

                val rsrpVal = latestMeasurement?.rsrp
                val rsrpColor = when {
                    rsrpVal == null -> Color.Gray
                    rsrpVal > -85 -> SignalGreen
                    rsrpVal > -105 -> SignalYellow
                    else -> SignalRed
                }

                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        text = rsrpVal?.toInt()?.toString() ?: "--",
                        color = rsrpColor,
                        fontSize = 44.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                    Text(
                        text = " dBm RSRP",
                        color = Color.Gray,
                        fontSize = 16.sp,
                        modifier = Modifier.padding(bottom = 8.dp)
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    TelemetryItem("RSRQ", "${latestMeasurement?.rsrq?.toInt() ?: "--"} dB")
                    TelemetryItem("SINR", "${latestMeasurement?.sinr?.toInt() ?: "--"} dB")
                    TelemetryItem("BAND", latestMeasurement?.band ?: "--")
                    TelemetryItem("NET", latestMeasurement?.networkType ?: "--")
                }

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    TelemetryItem("CELL ID", latestMeasurement?.cellId?.ifBlank { "--" } ?: "--")
                    TelemetryItem("PCI", latestMeasurement?.pci?.toString() ?: "--")
                    TelemetryItem("OPERATOR", latestMeasurement?.operator ?: "--")
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // ---- Altitude & ground calibration ----
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = DarkSurface),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "ALTITUDE & GROUND REF",
                        color = SignalCyan,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                    OutlinedButton(
                        onClick = {
                            RecordingService.calibrateGround(context)
                            calibratedMessage = "Ground 0 m reference calibrated."
                        },
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text("Calibrate Ground (0 m)", fontSize = 11.sp, color = SignalCyan)
                    }
                }
                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    AltitudeClassifier.AVAILABLE_BANDS.forEach { band ->
                        FilterChip(
                            selected = selectedAltitudeBand == band,
                            onClick = { selectedAltitudeBand = band },
                            label = { Text("${band}m", fontSize = 12.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = SignalCyan,
                                selectedLabelColor = Color.Black
                            )
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))
                val altMeters = latestMeasurement?.altitude ?: 0.0
                Text(
                    text = String.format(
                        Locale.US,
                        "Current Altitude: %.1f m AGL (Selected: %sm)",
                        altMeters,
                        selectedAltitudeBand
                    ),
                    color = Color.LightGray,
                    fontSize = 13.sp
                )
                Text(
                    text = calibratedMessage ?: "Final band is derived on the server from measured AGL altitude.",
                    color = if (calibratedMessage != null) SignalGreen else Color.Gray,
                    fontSize = 11.sp
                )
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // ---- Recording toggle ----
        Button(
            onClick = {
                if (isRecording) {
                    RecordingService.stop(context)
                } else {
                    RecordingService.start(
                        context,
                        selectedAltitudeBand,
                        UUID.randomUUID().toString()
                    )
                }
            },
            enabled = canRecord || isRecording,
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = if (isRecording) SignalRed else SignalGreen
            )
        ) {
            Icon(
                imageVector = if (isRecording) Icons.Default.Close else Icons.Default.PlayArrow,
                contentDescription = null,
                tint = Color.Black
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = if (isRecording) "STOP RECORDING" else "START 1 Hz RECORDING",
                color = Color.Black,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp
            )
        }
        if (!canRecord && !isRecording) {
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                "Grant location permission to start recording.",
                color = SignalYellow,
                fontSize = 12.sp
            )
        }

        Spacer(modifier = Modifier.height(16.dp))

        // ---- Session summary & sync ----
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = DarkSurface),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "SESSION SUMMARY",
                        color = SignalCyan,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                    IconButton(
                        onClick = {
                            isSyncing = true
                            syncMessage = null
                            scope.launch {
                                try {
                                    val ownerId = sessionManager.contributorId
                                    val batch = dao.getUnuploadedBatch(ownerId, 100)
                                    if (batch.isNotEmpty()) {
                                        val dtoList = batch.map { it.toUploadDto() }
                                        val res = api.uploadBatch(BatchUploadRequest(dtoList))
                                        if (res.isSuccessful) {
                                            val rejectedIndices = res.body()?.errors?.map { it.index }?.toSet() ?: emptySet()
                                            val acceptedIds = batch.mapIndexedNotNull { idx, item ->
                                                if (idx !in rejectedIndices) item.id else null
                                            }
                                            val rejectedIds = batch.mapIndexedNotNull { idx, item ->
                                                if (idx in rejectedIndices) item.id else null
                                            }
                                            if (acceptedIds.isNotEmpty()) dao.markUploaded(acceptedIds)
                                            if (rejectedIds.isNotEmpty()) dao.markRejected(rejectedIds)
                                            syncMessage = if (rejectedIds.isEmpty()) {
                                                "Uploaded ${acceptedIds.size} readings"
                                            } else {
                                                "Uploaded ${acceptedIds.size}, rejected ${rejectedIds.size}"
                                            }
                                        } else if (res.code() == 403) {
                                            needsConsent = true
                                            syncMessage = "Privacy consent required before uploading."
                                        } else {
                                            syncMessage = "Upload failed (HTTP ${res.code()})"
                                        }
                                    } else {
                                        syncMessage = "Nothing to sync"
                                    }
                                } catch (e: Exception) {
                                    syncMessage = "Sync failed - check connection"
                                } finally {
                                    isSyncing = false
                                }
                            }
                        },
                        enabled = !isSyncing
                    ) {
                        Icon(Icons.Default.Refresh, contentDescription = "Sync", tint = SignalCyan)
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceAround
                ) {
                    StatBox("Recorded", "${sessionStats?.totalRecorded ?: 0}")
                    StatBox("Uploaded", "${sessionStats?.uploadedCount ?: 0}", color = SignalGreen)
                    StatBox(
                        "Pending",
                        "$pendingCount",
                        color = if (pendingCount > 0) SignalYellow else Color.Gray
                    )
                }

                if (pendingCount > 0) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        "$pendingCount unsent readings saved for this account — tap Sync before switching users.",
                        color = SignalYellow,
                        fontSize = 11.sp
                    )
                }

                syncMessage?.let { message ->
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(message, color = SignalCyan, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun TelemetryItem(label: String, value: String) {
    Column {
        Text(label, color = Color.Gray, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
        Text(
            value,
            color = Color.White,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace
        )
    }
}

@Composable
private fun StatBox(label: String, value: String, color: Color = Color.White) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            value,
            color = color,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace
        )
        Text(label, color = Color.Gray, fontSize = 11.sp)
    }
}
