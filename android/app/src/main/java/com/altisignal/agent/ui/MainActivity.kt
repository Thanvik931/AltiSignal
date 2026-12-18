package com.altisignal.agent.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import com.altisignal.agent.AltiSignalApp
import com.altisignal.agent.ui.screens.DashboardScreen
import com.altisignal.agent.ui.screens.LoginScreen
import com.altisignal.agent.ui.theme.AltiColorScheme
import androidx.compose.material3.MaterialTheme

/**
 * Single-activity host for the AltiSignal measurement agent.
 *
 * Handles runtime permission requests (location, phone state,
 * notifications) and routes between the login and dashboard screens
 * based on the current session state.
 */
class MainActivity : ComponentActivity() {

    private var hasPermissions by mutableStateOf(false)

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        hasPermissions = permissions.values.all { it }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        checkAndRequestPermissions()

        val app = application as AltiSignalApp

        setContent {
            MaterialTheme(colorScheme = AltiColorScheme) {
                val sessionManager = app.sessionManager
                var isLoggedIn by remember { mutableStateOf(sessionManager.isLoggedIn) }

                if (isLoggedIn) {
                    DashboardScreen(
                        onLogout = {
                            sessionManager.clear()
                            isLoggedIn = false
                        },
                        canRecord = hasPermissions
                    )
                } else {
                    LoginScreen(
                        sessionManager = sessionManager,
                        apiClient = app.networkClient.createApi(),
                        onLoginSuccess = {
                            isLoggedIn = true
                            checkAndRequestPermissions()
                        }
                    )
                }
            }
        }
    }

    private fun checkAndRequestPermissions() {
        val required = mutableListOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            required.add(Manifest.permission.POST_NOTIFICATIONS)
        }

        val missing = required.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }

        if (missing.isEmpty()) {
            hasPermissions = true
        } else {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }
}
