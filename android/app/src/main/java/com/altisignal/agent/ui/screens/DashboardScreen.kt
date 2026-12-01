package com.altisignal.agent.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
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
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.altisignal.agent.AltiSignalApp
import com.altisignal.agent.collector.AltitudeClassifier
import com.altisignal.agent.data.model.BatchUploadRequest
import com.altisignal.agent.data.model.toUploadDto
import com.altisignal.agent.service.RecordingService
import com.altisignal.agent.ui.theme.DarkBorder
import com.altisignal.agent.ui.theme.DarkSurface
import com.altisignal.agent.ui.theme.DarkSurfaceVariant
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
 * Shows real-time RSRP/RSRQ/SINR/band readings, altitude band
 * selection chips, session summary, and a manual sync button.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    onLogout: () -> Unit
) {
fun DashboardScreen(onLogout: () -> Unit) {
    val context = LocalContext.current
    val app = context.applicationContext as AltiSignalApp
    val sessionManager = app.sessionManager
    val dao = app.database.measurementDao()
    val api = app.apiClient
    val api = app.networkClient.createApi()

    val isRecording by RecordingService.isRecording.collectAsState()
    val activeSessionId by RecordingService.activeSessionId.collectAsState()
    val latestMeasurement by RecordingService.latestMeasurement.collectAsState()

    val pendingCount by dao.getPendingCount().collectAsState(initial = 0)
    val totalCount by dao.getTotalCount().collectAsState(initial = 0)

    val sessionStats by (activeSessionId?.let { dao.getSessionStats(it) }
        ?: dao.getSessionStats("")).collectAsState(initial = null)

    var selectedAltitudeBand by remember { mutableStateOf(AltitudeClassifier.BAND_60) }
    var isSyncing by remember { mutableStateOf(false) }
    var syncMessage by remember { mutableStateOf<String?>(null) }

    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(16.dp)
            .verticalScroll(rememberScrollState())
    ) {
        // Contributor header (FR-5)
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
                    sessionManager.clear()
                    onLogout()
                },
                onClick = onLogout,
                shape = RoundedCornerShape(8.dp)
            ) {
                Text("Logout", fontSize = 12.sp, color = Color.Gray)
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Live RF Signal Card (FR-1)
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
                    Text("LIVE RF TELEMETRY (1 Hz)", color = SignalCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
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

                val rsrpVal = latestMeasurement?.rsrp ?: -95.0
                val rsrpColor = when {
                    rsrpVal > -85 -> SignalGreen
                    rsrpVal > -105 -> SignalYellow
                    else -> SignalRed
                }

                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        text = "${rsrpVal.toInt()}",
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

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    TelemetryItem("RSRQ", "${latestMeasurement?.rsrq?.toInt() ?: "-10"} dB")
                    TelemetryItem("SINR", "${latestMeasurement?.sinr?.toInt() ?: "5"} dB")
                    TelemetryItem("BAND", latestMeasurement?.band ?: "B40")
                    TelemetryItem("NET", latestMeasurement?.networkType ?: "LTE")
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

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    TelemetryItem("CELL ID", latestMeasurement?.cellId ?: "412588")
                    TelemetryItem("PCI", latestMeasurement?.pci?.toString() ?: "120")
                    TelemetryItem("OPERATOR", latestMeasurement?.operator ?: "Airtel")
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

        // Altitude & Altitude Band Tagging (FR-2)
        // ---- Altitude band selection ----
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = DarkSurface),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("ALTITUDE BAND SELECTION (FR-2)", color = SignalCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                Text(
                    "ALTITUDE BAND",
                    color = SignalCyan,
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp
                )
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
                    text = "Current Altitude: ${String.format("%.1f", altMeters)} m (Tagged Band: ${selectedAltitudeBand}m)",
                    text = String.format(
                        Locale.US,
                        "Current Altitude: %.1f m (Band: %sm)",
                        altMeters,
                        selectedAltitudeBand
                    ),
                    color = Color.LightGray,
                    fontSize = 13.sp
                )
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Recording Control Button
        // ---- Recording toggle ----
        Button(
            onClick = {
                if (isRecording) {
                    RecordingService.stop(context)
                } else {
                    val newSessionId = UUID.randomUUID().toString()
                    RecordingService.start(context, selectedAltitudeBand, newSessionId)
                    RecordingService.start(
                        context,
                        selectedAltitudeBand,
                        UUID.randomUUID().toString()
                    )
                }
            },
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = if (isRecording) SignalRed else SignalGreen
            )
        ) {
            Icon(
                imageVector = if (isRecording) Icons.Default.Stop else Icons.Default.PlayArrow,
                contentDescription = null,
                tint = Color.Black
            )
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = if (isRecording) "STOP RECORDING SESSION" else "START 1 Hz RECORDING SESSION",
                text = if (isRecording) "STOP RECORDING" else "START 1 Hz RECORDING",
                color = Color.Black,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp
            )
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Session Summary & Buffer Status (FR-3, FR-4)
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
                    Text("SESSION SUMMARY (FR-4)", color = SignalCyan, fontWeight = FontWeight.Bold, fontSize = 12.sp)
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
                                    val unuploaded = dao.getUnuploadedBatch(100)
                                    if (unuploaded.isNotEmpty()) {
                                        val dtoList = unuploaded.map { it.toUploadDto() }
                                    val batch = dao.getUnuploadedBatch(100)
                                    if (batch.isNotEmpty()) {
                                        val dtoList = batch.map { it.toUploadDto() }
                                        val res = api.uploadBatch(BatchUploadRequest(dtoList))
                                        if (res.isSuccessful) {
                                            dao.markUploaded(unuploaded.map { it.id })
                                            syncMessage = "Uploaded ${unuploaded.size} readings!"
                                            dao.markUploaded(batch.map { it.id })
                                            syncMessage = "Uploaded ${batch.size} readings"
                                        } else {
                                            syncMessage = "Upload failed: HTTP ${res.code()}"
                                            syncMessage = "Upload failed (HTTP ${res.code()})"
                                        }
                                    } else {
                                        syncMessage = "No pending readings to sync."
                                        syncMessage = "Nothing to sync"
                                    }
                                } catch (e: Exception) {
                                    syncMessage = "Sync error: ${e.localizedMessage}"
                                } catch (_: Exception) {
                                    syncMessage = "Sync failed — check connection"
                                } finally {
                                    isSyncing = false
                                }
                            }
                        },
                        enabled = !isSyncing
                    ) {
                        Icon(Icons.Default.CloudUpload, contentDescription = "Sync", tint = SignalCyan)
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
                    StatBox("Recorded (Session)", "${sessionStats?.totalRecorded ?: 0}")
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceAround
                ) {
                    StatBox("Recorded", "${sessionStats?.totalRecorded ?: 0}")
                    StatBox("Uploaded", "${sessionStats?.uploadedCount ?: 0}", color = SignalGreen)
                    StatBox("Pending Buffer", "$pendingCount", color = if (pendingCount > 0) SignalYellow else Color.Gray)
                    StatBox(
                        "Pending",
                        "$pendingCount",
                        color = if (pendingCount > 0) SignalYellow else Color.Gray
                    )
                }

                if (syncMessage != null) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(syncMessage!!, color = SignalCyan, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
fun TelemetryItem(label: String, value: String) {
private fun TelemetryItem(label: String, value: String) {
    Column {
        Text(label, color = Color.Gray, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
        Text(value, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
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
fun StatBox(label: String, value: String, color: Color = Color.White) {
private fun StatBox(label: String, value: String, color: Color = Color.White) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, color = color, fontSize = 20.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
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
