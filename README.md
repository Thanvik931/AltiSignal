# AltiSignal

**Status: prototype, tested on simulated data.**

> **Altitude-Aware 4G/5G Coverage Mapping, Pre-Flight Mission Briefs & Link-Loss Prediction for Drone Operations**

[![CI](https://github.com/Thanvik931/AltiSignal/actions/workflows/ci.yml/badge.svg)](https://github.com/Thanvik931/AltiSignal/actions/workflows/ci.yml)
![Stack](https://img.shields.io/badge/Stack-Django%20%7C%20PostGIS%20%7C%20Next.js%20%7C%20Kotlin%20%7C%20XGBoost-00E5FF)
![Security](https://img.shields.io/badge/Auth-HttpOnly%20JWT%20Cookies%20%2B%20EncryptedPrefs-00E676)

<p align="center">
  <img src="docs/map-preview.jpg" alt="AltiSignal H3 Coverage Map Preview" width="760" />
</p>

## Why AltiSignal?

Ground-level cellular coverage maps lie to drone operators. Base-station antennas are tilted **downward** toward street traffic, causing **sidelobe nulls and inter-cell interference** at `60 m – 120 m` AGL. A flight corridor showing full 5G bars on the ground can drop into a link-loss dead zone mid-flight.

**AltiSignal** solves this end-to-end:
1. **Crowdsources real sky-level RF telemetry** (`RSRP`, `RSRQ`, `SINR`, `Cell ID`, `PCI`, `Band`) via a 1 Hz **Kotlin Android Agent** using barometric ground-calibrated altitude.
2. **Aggregates measurements into 3D Uber H3 Hexagons** (`0 m`, `30 m`, `60 m`, `90 m`, `120 m` bands) in **PostgreSQL + PostGIS** via **Celery + Redis**.
3. **Exposes hidden aerial dead zones** with an interactive **Altitude Slider** and **Gap View** (`ground_rsrp - altitude_rsrp >= 10 dB`) streamed live via **Server-Sent Events (SSE)**.
4. **Delivers a Unified Pre-Flight Mission Brief** combining **XGBoost RF Link-Loss Prediction** + **PostGIS Airspace & Temporary Notice Intersections** + a **Safe-Altitude Optimizer** before takeoff.

<p align="center">
  <img src="frontend/public/images/coverage-gap-3d.jpg" alt="Ground vs Altitude Coverage Gap Visualization" width="720" />
</p>

---

## Key Capabilities

| Feature | Description |
|---|---|
| **3D Altitude Slider (`0m–120m`)** | Dynamically re-queries PostGIS H3 cells per altitude band and recolors deck.gl hexagons across India |
| **Dark / Light / Satellite Basemaps** | Switch between CARTO Dark Matter, CARTO Positron, and **Esri World Imagery** satellite tiles in one click |
| **DigitalSky Airspace Rings** | Renders Red (`0m` NFZ), Yellow (`0–60m` ATC), and Temporary Notice polygons across major Indian airports with hover citations |
| **Gap View** | Surfaces cells where street-level signal is strong (`> -85 dBm`) but drone-altitude signal drops (`>= 10 dB` loss) |
| **Unified Mission Brief (`GO` / `CAUTION` / `NO-GO`)** | Combines XGBoost RF link-loss probability with exact PostGIS `AirspaceZone` intersections & suggests the safest legal altitude |
| **RAG Flight Copilot (+ Optional Ollama)** | Grounded DGCA & 3GPP Q&A with cited rules, live telemetry context, and optional local Ollama (`USE_OLLAMA=True`) synthesis |
| **Two-Screen Laptop + Mobile Pairing** | Plan routes on `/map` (laptop) and scan the QR code to fly from `/controller` (mobile) with live telemetry sync |
| **Synthetic 3GPP UMa-AV Dataset + XGBoost ML** | Imports OpenCelliD tower coordinates or built-in India tower coordinates and generates synthetic 3GPP TR 36.777 UMa-AV propagation samples across 18+ Indian cities; trains versioned XGBoost classifiers |
| **Real-Time SSE Updates** | Streams newly uploaded Android batches to the web map via `EventSource` (`withCredentials: true`) |
| **Android 1 Hz Collector** | Offline-first Room SQLite buffer, WorkManager batch sync, `EncryptedSharedPreferences`, ProGuard/R8, and strict `network_security_config.xml` |

---

## System Architecture

```mermaid
flowchart LR
    A["Android Agent (Kotlin)\n1 Hz RF + GPS + Barometer\nRoom + EncryptedPrefs"] -->|"HTTPS + Bearer JWT\nBatched Sync"| B["Django 5 + GeoDjango\nCookieJWTAuth + DRF\nRate Limiting + HSTS"]
    B -->|"Async Tasks"| C["Redis 7 + Celery\nH3 Res-8 Aggregation"]
    C --> D["PostgreSQL 16 + PostGIS 3.4\nMeasurements, CellStats,\nAirspaceZones, ModelRuns"]
    B -->|"XGBoost + 3GPP TR 36.777"| E["Pre-Flight Mission Brief\nRF Risk + Airspace Verdict\n+ Safe-Altitude Optimizer"]
    B -->|"HttpOnly Cookies + SSE"| F["Next.js 15 + TypeScript\nMapLibre GL + deck.gl\nLanding, Auth, Mobile Dock"]
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Web Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, MapLibre GL JS, deck.gl (`H3HexagonLayer`), `h3-js`, TanStack Query |
| **Backend API** | Python 3.12, Django 5.0, Django REST Framework, GeoDjango, SimpleJWT (`CookieJWTAuthentication`), `drf-spectacular`, Gunicorn, WhiteNoise |
| **Database & Queue** | PostgreSQL 16 + PostGIS 3.4, Redis 7, Celery 5.4, `django-celery-beat` |
| **ML & Geospatial** | XGBoost 2.1, scikit-learn 1.5, pandas, NumPy, GeoPandas, Shapely, `h3` |
| **Mobile Agent** | Kotlin 1.9, Jetpack Compose, Material 3, Room 2.6, Retrofit 2, OkHttp, WorkManager, `TelephonyManager`, `FusedLocationProviderClient` |
| **Testing & DevOps** | `pytest` (35 tests), Playwright E2E (7 tests), Docker & Docker Compose (`docker-compose.prod.yml`), GitHub Actions CI, Vercel |

---

## Quick Start (Docker Compose)

1. **Clone and configure environment variables:**
   ```bash
   git clone https://github.com/Thanvik931/AltiSignal.git
   cd AltiSignal
   cp backend/.env.example backend/.env
   ```

2. **Build and start all 5 services (`postgres`, `redis`, `backend`, `celery-worker`, `frontend`):**
   ```bash
   docker compose up --build -d
   # For production Gunicorn + WhiteNoise mode:
   # docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
   ```

3. **Run migrations, seed sample data + airspace zones, generate synthetic 3GPP UMa-AV dataset, and train XGBoost:**
   ```bash
   docker compose exec backend python manage.py migrate
   docker compose exec backend python manage.py seed_data --count 500
   docker compose exec backend python manage.py generate_synthetic_dataset --limit 3000
   docker compose exec backend python manage.py train_model
   ```

4. **Open in browser (or on your phone over the same Wi-Fi via `http://<PC-LAN-IP>:3000`):**

   | Service | URL |
   |---|---|
   | **Home & Web Console** | http://localhost:3000 |
   | **Register / Sign In** | http://localhost:3000/register · http://localhost:3000/login |
   | **Interactive 3D Map** | http://localhost:3000/map |
   | **Swagger API Docs** | http://localhost:8000/api/docs/ |
   | **Django Admin** | http://localhost:8000/admin/ |

   Create your operator account via `/register` or a superuser via:
   ```bash
   docker compose exec backend python manage.py createsuperuser
   ```

   Shortcut commands are available in [`Makefile`](Makefile) (`make dev`, `make test-backend`, `make test-frontend`, `make lint`, `make migrate`, `make seed`).

---

## API Overview

Interactive OpenAPI docs are served at `/api/docs/` and `/api/redoc/`:

- `POST /api/v1/auth/register/` — Create contributor account (`30/min` rate limit, atomic race-safe)
- `POST /api/v1/auth/cookie/login/`, `/cookie/refresh/`, `/cookie/logout/` — Web authentication using `HttpOnly`, `SameSite=Lax` JWT cookies
- `POST /api/v1/auth/token/`, `/token/refresh/` — Bearer JWT authentication for the Android collector
- `POST /api/v1/measurements/` — Batch measurement ingestion (up to 1,000 readings per request).
  - **Optional telemetry fidelity fields (backwards-compatible):**
    - Phase 1 (barometer drift): `raw_pressure_hpa`, `reference_pressure_hpa` (validated to `300..1100` hPa; out-of-range values are nulled individually).
    - Phase 2 (cell-info freshness): `cell_info_timestamp` (hardware timestamp in milliseconds since device boot / `elapsedRealtime` — only comparable within one device and one boot), `was_refreshed`, `is_registered`. Requires Android 10+ (API 29+) for `requestCellInfoUpdate()`; falls back to `allCellInfo` on older devices, OEM throttling, or timeout.
    - Phase 3 (5G NSA): `nr_rsrp`, `nr_rsrq`, `nr_sinr`, `nr_pci`, `nr_band`, `connection_mode` (`LTE`, `NSA`, `SA`, `unknown`). `connection_mode` is derived client-side from `CellInfo` snapshots (`LTE` + `NR` present -> `NSA`, `NR` only -> `SA`, `LTE` only -> `LTE`, otherwise `unknown`) and is an inference that may be wrong on some devices or carriers. **Open modelling question:** H3 aggregation and ML features still consume only the single primary signal (`rsrp`/`rsrq`/`sinr` from the LTE anchor in NSA mode); deciding whether to model LTE anchor, NR secondary, or both is deferred until real-world NSA flight data exists.
  - See [`docs/measurement-fidelity-issues.md`](docs/measurement-fidelity-issues.md) for follow-up issue drafts.
- `GET /api/v1/measurements/stream/` — Server-Sent Events (SSE) stream for live map updates
- `GET /api/v1/cells/?bbox=&altitude=` — GeoJSON `FeatureCollection` of H3 cell statistics
- `GET /api/v1/cells/gap/?bbox=&altitude=` — Ground-vs-altitude coverage gap cells
- `GET /api/v1/cells/zones/?bbox=` — Active DGCA DigitalSky & Military restricted `AirspaceZone` GeoJSON polygons
- `POST /api/v1/predictions/route-risk/` — Segment-by-segment RF link-loss prediction
- `POST /api/v1/predictions/mission-brief/` — Combined RF link-loss + PostGIS `AirspaceZone` intersection + Safe-Altitude recommendation
- `POST /api/v1/predictions/rag-ask/` — Grounded RAG Flight Copilot with DGCA/3GPP citations and optional Ollama synthesis
- `POST /api/v1/predictions/drone/session/` & `/drone/<id>/control/` & `/drone/<id>/live/` — QR-paired laptop-to-mobile UAV flight session, telemetry, and military-zone breach alerts

---

## Security Architecture

- **Zero Browser Token Exposure & Branded Cookies:** Web authentication uses **`HttpOnly` JWT cookies** (`altisignal_access`, `altisignal_refresh`), branded CSRF/session cookies (`altisignal_csrf`, `altisignal_session`), and consent-gated preference cookies (`altisignal_consent`, `altisignal_prefs`) with `credentials: "include"` — zero tokens in `localStorage` or URLs.
- **Mobile Hardening:** Android stores tokens in AES-256-GCM `EncryptedSharedPreferences`, enforces TLS via `network_security_config.xml`, disables ADB backup (`allowBackup="false"`), strips debug logs, and enables R8/ProGuard minification.
- **API & Transport Hardening:** Scoped DRF rate limiting (`login: 20/min`, `register: 30/min`, `uploads: 120/min`, `user: 2000/hr`), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS + SSL redirect in production, and `.gitignore` blocking all `.env`, `.keystore`, and key files.
- **Advisory Disclaimer:** All RF predictions and airspace checks are advisory decision-support tools. Operators must comply with local aviation authorities (e.g., DGCA) and perform independent pre-flight checks.

---

## Testing

```bash
# Backend unit & integration tests (35 tests against PostGIS + Redis)
docker compose exec backend pytest --tb=short -v

# Frontend TypeScript, ESLint & Playwright E2E
cd frontend
pnpm tsc --noEmit
pnpm lint
pnpm exec playwright test
```

---

## License

MIT License — Author: **Sama Thanvik Reddy**
