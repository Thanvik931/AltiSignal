# AltiSignal

> **Crowdsourced altitude-aware 4G/5G coverage mapping and link-loss risk prediction for BVLOS drone operations.**

Ground-level cellular coverage maps frequently overstate signal reliability at flight altitudes due to antenna downtilt, sidelobes, and urban multipath. AltiSignal collects real RF signal telemetry (RSRP, RSRQ, SINR, Cell ID, PCI, band) tagged with barometric altitude bands (`0`, `30`, `60`, `90`, `120` m), aggregates readings into H3 spatial hexagons, surfaces ground-vs-altitude coverage gaps, and predicts segment-level link-loss probability for planned flight routes before takeoff.

---

## Architecture

```text
+-----------------------------------+
|     Android Collector Agent       |
|  Kotlin · Jetpack Compose · Room  |
|  TelephonyManager + GPS + Baro    |
+-----------------+-----------------+
                  |  HTTPS + JWT (1 Hz batched sync)
                  v
+-----------------------------------+       +-------------------------+
|       Django / GeoDjango API      | <---> |     Redis 7 Broker      |
|  DRF · SimpleJWT · drf-spectacular|       |   Celery H3 Aggregator  |
+--------+-----------------+--------+       +-------------------------+
         |                 |
         | PostGIS 16-3.4  | XGBoost / Baseline Inference
         v                 v
+-----------------+  +-----------------------------------+
|  PostGIS DB     |  |        Next.js Web Console        |
|  Measurements   |  |  MapLibre GL JS · deck.gl         |
|  H3 CellStats   |  |  Altitude Slider · Gap & Risk UI  |
+-----------------+  +-----------------------------------+
```

---

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Android Agent** | Kotlin 1.9, Jetpack Compose, Material 3, Room 2.6, Retrofit 2, OkHttp, WorkManager, `TelephonyManager`, `FusedLocationProviderClient`, Barometer (`Sensor.TYPE_PRESSURE`), `EncryptedSharedPreferences` |
| **Backend API** | Python 3.11 / 3.12, Django 5.0, Django REST Framework, GeoDjango, SimpleJWT, `drf-spectacular`, `h3`, Gunicorn, WhiteNoise |
| **Database & Queue** | PostgreSQL 16 + PostGIS 3.4, Redis 7, Celery 5.4, `django-celery-beat` |
| **ML & Analytics** | XGBoost 2.1, scikit-learn 1.5, pandas, NumPy, GeoPandas, Shapely |
| **Frontend** | Next.js (App Router), TypeScript, pnpm, MapLibre GL JS, deck.gl |
| **Testing & CI/CD** | pytest, `pytest-django`, Playwright, Docker, Docker Compose, GitHub Actions, Vercel |

---

## Quick Start (Docker Compose)

1. **Clone the repository and configure environment variables:**
   ```bash
   git clone https://github.com/Thanvik931/AltiSignal.git
   cd AltiSignal
   cp backend/.env.example backend/.env
   ```

2. **Build and start all services (`postgres`, `redis`, `backend`, `celery-worker`, `frontend`):**
   ```bash
   docker compose up --build
   ```

3. **Run database migrations and seed sample Hyderabad (Gachibowli–Kondapur) data:**
   ```bash
   docker compose exec backend python manage.py migrate
   docker compose exec backend python manage.py seed_data --count 500
   ```
   Optionally train the XGBoost link-loss prediction model on the seeded `CellStat` records:
   ```bash
   docker compose exec backend python manage.py train_model
   ```

4. **Open the services:**

   | Service | URL |
   |---------|-----|
   | Web Console | http://localhost:3000 |
   | REST API v1 | http://localhost:8000/api/v1/ |
   | Swagger UI | http://localhost:8000/api/docs/ |
   | ReDoc | http://localhost:8000/api/redoc/ |
   | Django Admin | http://localhost:8000/admin/ |

   Default seeded accounts:
   - **Admin:** `admin` / `AltiAdmin2026!`
   - **Contributor:** `contributor_1` / `AltiSignal2026!`

   You can also use the root `Makefile` shortcuts (`make build`, `make dev`, `make migrate`, `make seed`, `make test-backend`, `make test-frontend`, `make lint`, `make clean`).

---

## Component Development Setup

### Backend (`backend/`)

Requires Python 3.11+ with GDAL, GEOS, and PROJ system libraries installed, plus PostGIS and Redis.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # Update DATABASE_URL and CELERY_BROKER_URL if needed
python manage.py migrate
python manage.py seed_data --count 500
python manage.py runserver
```

Start a local Celery worker in a separate terminal:
```bash
cd backend
celery -A config worker -l info
```

### Frontend (`frontend/`)

Requires Node.js 20+ and pnpm 9+.

```bash
cd frontend
pnpm install
NEXT_PUBLIC_API_URL=http://localhost:8000 pnpm dev
```

### Android Agent (`android/`)

Requires Android Studio (Hedgehog or newer) and Android SDK (API 26+).

1. Open `android/` in Android Studio and wait for Gradle sync.
2. Connect an Android emulator (`http://10.0.2.2:8000/` points to your host backend) or a physical phone (`http://<LAN-IP>:8000/`).
3. Run the app, grant Location and Phone State permissions, and sign in with `contributor_1` / `AltiSignal2026!`.

---

## API Documentation

Interactive OpenAPI documentation is served directly by the backend via `drf-spectacular`:

- **Swagger UI:** http://localhost:8000/api/docs/
- **ReDoc:** http://localhost:8000/api/redoc/
- **OpenAPI Schema (JSON/YAML):** http://localhost:8000/api/schema/

Key endpoints:
- `POST /api/v1/auth/register/` & `POST /api/v1/auth/token/` — Contributor registration and JWT authentication
- `GET /api/v1/contributors/me/` & `GET /api/v1/contributors/me/stats/` — Contributor profile and upload statistics
- `POST /api/v1/measurements/` — Batch measurement ingestion (up to 1,000 readings per request)
- `GET /api/v1/cells/?bbox=&altitude=` — GeoJSON FeatureCollection of aggregated H3 cell statistics
- `GET /api/v1/cells/gap/?bbox=&altitude=` (also `/api/v1/gap/`) — Ground-vs-altitude signal drop analysis
- `POST /api/v1/predictions/route-risk/` (also `/api/v1/route-risk/`) — Segment-by-segment route link-loss risk prediction

---

## Testing

### Backend (pytest)

With Docker Compose running:
```bash
docker compose exec backend pytest --tb=short
```
Or directly inside `backend/` with PostGIS and Redis configured:
```bash
cd backend
pytest --tb=short
```

### Frontend E2E (Playwright)

```bash
cd frontend
pnpm exec playwright install chromium
pnpm exec playwright test
```
To view the HTML report after a run:
```bash
cd frontend
pnpm exec playwright show-report
```

### Android Unit Tests

```bash
cd android
./gradlew test
```

---

## Deployment

### Backend & Worker (Docker / Cloud VM / Render / Railway / Cloud Run)

1. Build the backend image from [`backend/Dockerfile`](backend/Dockerfile).
2. Configure production environment variables (do not use development defaults):
   - `DEBUG=False`
   - `SECRET_KEY` (strong random 50+ char secret)
   - `ALLOWED_HOSTS` (your API domain, e.g. `api.altisignal.dev`)
   - `DATABASE_URL` (managed PostgreSQL + PostGIS instance)
   - `CELERY_BROKER_URL` and `CELERY_RESULT_BACKEND` (managed Redis)
   - `CORS_ALLOWED_ORIGINS` (your deployed frontend origin)
   - `SECURE_SSL_REDIRECT=True`
3. Run migrations and collect static files on release:
   ```bash
   python manage.py migrate --no-input
   python manage.py collectstatic --no-input
   ```
4. Serve the API with Gunicorn and WhiteNoise, alongside a Celery worker process:
   ```bash
   gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3
   celery -A config worker -l info
   ```

### Frontend (Vercel or Docker)

- **Vercel:** Connect the `frontend/` directory as the root directory in Vercel, set `NEXT_PUBLIC_API_URL` (and update the destination URL in [`frontend/vercel.json`](frontend/vercel.json) so `/api/:path*` rewrites forward to your deployed backend), and deploy.
- **Docker:** Build [`frontend/Dockerfile`](frontend/Dockerfile) passing `--build-arg NEXT_PUBLIC_API_URL=https://api.altisignal.dev` and run on port `3000`.

---

## Security Notes

- **Secrets management:** Never commit `.env` files, private keys, or keystores (enforced via `.gitignore`). Rotate `SECRET_KEY` and database credentials before any non-local deployment.
- **Authentication & storage:** The API enforces JWT Bearer authentication (`24h` access / `30d` rotating refresh tokens) and stores tokens on Android via `EncryptedSharedPreferences`.
- **Transport & headers:** Production mode (`DEBUG=False`) enables `SECURE_SSL_REDIRECT`, HSTS (`31536000` seconds with subdomains and preload), `HttpOnly` and `Secure` session cookies, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
- **Rate limiting:** DRF throttling limits anonymous requests (`120/hour`), authenticated users (`2000/hour`), and measurement batch uploads (`120/minute`).
- **Aviation advisory:** AltiSignal link-loss predictions and coverage maps are advisory only. Operators must comply with local aviation regulations (e.g., DGCA rules in India) and perform independent pre-flight safety and RF checks before any operation.

---

## Contributing

1. Fork the repository and create a feature branch from `main`.
2. Keep changes focused and add/update tests (`pytest` for backend, Playwright specs for frontend, JUnit tests for Android).
3. Ensure CI checks pass locally (`make lint`, `make test-backend`, `make test-frontend`) before opening a pull request.
4. Submit a pull request describing the change, motivation, and verification steps.

---

## License

This project is licensed under the MIT License. See the repository license terms or contact the author for details.

---

*Author: Sama Thanvik Reddy | Focus corridor: Gachibowli–Kondapur, Hyderabad*
