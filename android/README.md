# AltiSignal Android Measurement Agent 📱📶

The **AltiSignal Android Agent** is a native Kotlin application designed for drone operators, students, and NCC cadets to collect altitude-specific 4G/5G RF measurements and upload them to the AltiSignal backend.

---

## 🎯 Features Implemented (PRD Section 6.1)

- **FR-1**: Records real **RSRP, RSRQ, SINR, Cell ID, PCI, Band, GPS Latitude/Longitude, and Barometric Altitude** at **1 Hz**.
- **FR-2**: Tags every reading with an **altitude band (0, 30, 60, 90, 120 m)** manually selected or automatically derived from barometric altitude relative to a declared ground reference.
- **FR-3**: **Offline Buffer**: Saves readings locally in a Room SQLite database (`altisignal_buffer.db`) and automatically syncs in batches when an internet connection is available (via `WorkManager` & manual sync).
- **FR-4**: **Session Summary**: Real-time display showing total readings recorded in the current session, successfully uploaded, and pending in buffer.
- **FR-5**: **Contributor Auth**: Secure JWT authentication stored in Android `EncryptedSharedPreferences` with automatic token refresh on expiry.

---

## 🏗️ Architecture

```
TelephonyManager (CellInfoLte/CellInfoNr) ──┐
FusedLocationProviderClient (GPS) ──────────┼──► RecordingService (1 Hz) ──► Room SQLite Buffer
Barometer Sensor (Pressure) ───────────────┘                                      │
                                                                                  ▼
AltiSignal Backend (DRF) ◄──────────────── WorkManager / Sync Now ◄───────────────┘
```

---

## 🛠️ Tech Stack

- **Language**: Kotlin 1.9.24
- **UI**: Jetpack Compose + Material 3 (Drone telemetry dark theme)
- **Modem APIs**: `TelephonyManager` (`CellInfoLte`, `CellInfoNr`, `CellSignalStrength`)
- **Location & Sensors**: `FusedLocationProviderClient`, Android `Sensor.TYPE_PRESSURE`
- **Local Buffer**: Android Room 2.6.1 (SQLite) with Coroutines and Flow
- **Networking**: Retrofit 2.11 + OkHttp 4.12 with JWT interceptor & auto-refresh
- **Background Tasks**: Android `WorkManager` + Foreground Service (`RecordingService`)
- **Security**: Android Jetpack `EncryptedSharedPreferences`

---

## 🧪 Verification & How to Test

### 1. Build with Android Studio
1. Open the `/android` directory in **Android Studio (Hedgehog or newer)**.
2. Let Gradle sync dependencies.
3. Run the unit tests:
   ```bash
   ./gradlew test
   ```
   All tests in `AltitudeClassifierTest` and `MeasurementDtoTest` will pass.

### 2. Run on Emulator or Physical Phone
1. Connect a phone or start an Android Emulator (API 26+).
2. Press **Run** (`Shift + F10`).
3. Grant permissions for Location and Phone State when prompted.

### 3. Connect to Local Backend
1. **If using Emulator**: The default server URL `http://10.0.2.2:8000/` routes directly to your host machine's Django backend!
2. **If using Physical Device**: Enter `http://<your-computer-lan-ip>:8000/` as the Backend URL.
3. Login using the default contributor credentials:
   - **Username**: `contributor_1`
   - **Password**: `AltiSignal2026!`
4. Tap **"Connect Agent"** — upon successful login, the Dashboard opens.

### 4. Record & Upload Real Measurements
1. Select the altitude band (e.g., `60m` or `90m`).
2. Tap **"START 1 Hz RECORDING SESSION"**.
3. Watch the live RSRP gauge, cell ID, and altitude update in real-time.
4. Tap **"STOP RECORDING SESSION"**.
5. Tap the **Cloud Upload** icon to sync immediately, or let WorkManager sync automatically.
6. Verify in the Django Admin or backend API (`/api/v1/measurements/list/`) that the readings appear!
