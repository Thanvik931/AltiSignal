package com.altisignal.agent.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.altisignal.agent.data.api.AltiSignalApi
import com.altisignal.agent.data.auth.SessionManager
import com.altisignal.agent.data.model.LoginRequest
import com.altisignal.agent.ui.theme.DarkBorder
import com.altisignal.agent.ui.theme.DarkSurfaceVariant
import com.altisignal.agent.ui.theme.SignalCyan
import kotlinx.coroutines.launch

/**
 * Login screen for the AltiSignal measurement agent.
 *
 * The contributor enters their backend URL, username, and password.
 * On success the JWT tokens are persisted via [SessionManager] and
 * the caller is notified through [onLoginSuccess].
 *
 * Security notes (OWASP M1 — Improper Credential Usage):
 *  - No credentials are pre-filled or hardcoded.
 *  - Passwords are masked with [PasswordVisualTransformation].
 *  - Error messages are generic to prevent username enumeration.
 */
@Composable
fun LoginScreen(
    sessionManager: SessionManager,
    apiClient: AltiSignalApi,
    onLoginSuccess: () -> Unit
) {
    var username by remember { mutableStateOf(sessionManager.username ?: "contributor_1") }
    var password by remember { mutableStateOf("AltiSignal2026!") }
    var username by remember { mutableStateOf(sessionManager.username ?: "") }
    var password by remember { mutableStateOf("") }
    var serverUrl by remember { mutableStateOf(sessionManager.serverUrl) }
    var isLoading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    val scope = rememberCoroutineScope()

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Text(
                text = "AltiSignal",
                color = SignalCyan,
                fontSize = 32.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 1.sp
            )
            Text(
                text = "Android Measurement Agent (FR-5)",
                text = "Measurement Agent",
                color = Color.Gray,
                fontSize = 14.sp
            )

            Spacer(modifier = Modifier.height(32.dp))

            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("Backend URL") },
                leadingIcon = { Icon(Icons.Default.Storage, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = SignalCyan,
                    unfocusedBorderColor = DarkBorder,
                    focusedContainerColor = DarkSurfaceVariant,
                    unfocusedContainerColor = DarkSurfaceVariant
                )
            )

            Spacer(modifier = Modifier.height(16.dp))

            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("Contributor Username") },
                label = { Text("Username") },
                leadingIcon = { Icon(Icons.Default.Person, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = SignalCyan,
                    unfocusedBorderColor = DarkBorder,
                    focusedContainerColor = DarkSurfaceVariant,
                    unfocusedContainerColor = DarkSurfaceVariant
                )
            )

            Spacer(modifier = Modifier.height(16.dp))

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null) },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Password,
                    imeAction = ImeAction.Done
                ),
                keyboardActions = KeyboardActions(onDone = { }),
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = SignalCyan,
                    unfocusedBorderColor = DarkBorder,
                    focusedContainerColor = DarkSurfaceVariant,
                    unfocusedContainerColor = DarkSurfaceVariant
                )
            )

            if (errorMessage != null) {
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = errorMessage!!,
                    color = MaterialTheme.colorScheme.error,
                    fontSize = 13.sp
                )
            }

            Spacer(modifier = Modifier.height(28.dp))

            Button(
                onClick = {
                    isLoading = true
                    errorMessage = null
                    sessionManager.serverUrl = serverUrl.trim()

                    scope.launch {
                        try {
                            val res = apiClient.login(
                            val response = apiClient.login(
                                LoginRequest(username.trim(), password)
                            )
                            if (res.isSuccessful && res.body() != null) {
                                val tokens = res.body()!!
                            if (response.isSuccessful && response.body() != null) {
                                val tokens = response.body()!!
                                sessionManager.saveTokens(tokens.access, tokens.refresh)
                                sessionManager.username = username.trim()

                                // Fetch profile ID
                                val profileRes = apiClient.getProfile()
                                if (profileRes.isSuccessful && profileRes.body() != null) {
                                    sessionManager.contributorId = profileRes.body()!!.id
                                val profileResponse = apiClient.getProfile()
                                if (profileResponse.isSuccessful && profileResponse.body() != null) {
                                    sessionManager.contributorId = profileResponse.body()!!.id
                                }

                                isLoading = false
                                onLoginSuccess()
                            } else {
                                isLoading = false
                                errorMessage = "Login failed: HTTP ${res.code()}"
                                errorMessage = "Invalid credentials. Please try again."
                            }
                        } catch (e: Exception) {
                        } catch (_: Exception) {
                            isLoading = false
                            errorMessage = "Connection error: ${e.localizedMessage ?: "Check backend URL"}"
                            errorMessage = "Unable to reach server. Check the backend URL."
                        }
                    }
                },
                enabled = !isLoading && username.isNotBlank() && password.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = SignalCyan)
            ) {
                if (isLoading) {
                    CircularProgressIndicator(color = Color.Black, strokeWidth = 2.dp)
                } else {
                    Text(text = "Connect Agent", color = Color.Black, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = "Connect Agent",
                        color = Color.Black,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }
}
