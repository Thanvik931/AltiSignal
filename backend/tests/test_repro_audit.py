"""Regression tests for all 13 reproducible audit findings (P1-P13)."""
from datetime import timedelta

import pytest
from django.contrib.gis.geos import Point
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.cells.h3_utils import latlng_to_cell
from apps.cells.models import AirspaceZone, CellStat
from apps.measurements.models import Measurement


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
def test_P1_measurement_list_bbox_geography(sample_measurement):
    c = APIClient(raise_request_exception=False)
    c.force_authenticate(user=sample_measurement.contributor)
    r = c.get("/api/v1/measurements/list/?bbox=78,17,79,18")
    assert r.status_code == 200


@pytest.mark.django_db
def test_P2_login_non_string_username():
    c = APIClient(raise_request_exception=False)
    r = c.post("/api/v1/auth/cookie/login/", {"username": 123, "password": "x"}, format="json")
    r2 = c.post("/api/v1/auth/cookie/login/", [], format="json")
    assert r.status_code == 400
    assert r2.status_code == 400


@pytest.mark.django_db
def test_P3_rag_bad_types(auth_client):
    c = APIClient(raise_request_exception=False)
    c.force_authenticate(user=auth_client.handler._force_user)
    for body in (
        {"question": 5},
        {"question": ""},
        {"question": "hi", "route": "oops"},
        [],
    ):
        assert c.post("/api/v1/predictions/rag-ask/", body, format="json").status_code == 400


@pytest.mark.django_db
def test_P4_no_anon_throttle_on_drone_live(test_user):
    from apps.predictions.drone_live import create_drone_session

    s, tok = create_drone_session(test_user, 17.385, 78.4867, 30.0)
    c = APIClient()
    codes = [
        c.get(f"/api/v1/predictions/drone/{s.session_id}/live/", HTTP_X_PAIR_TOKEN=tok).status_code
        for _ in range(140)
    ]
    assert 429 not in codes


@pytest.mark.django_db
def test_P5_stale_access_cookie_allows_login(test_user):
    from rest_framework_simplejwt.tokens import AccessToken

    t = AccessToken.for_user(test_user)
    t.set_exp(from_time=timezone.now() - timedelta(days=2), lifetime=timedelta(seconds=1))
    c = APIClient(raise_request_exception=False)
    c.cookies["altisignal_access"] = str(t)
    r = c.post(
        "/api/v1/auth/cookie/login/",
        {"username": "tester", "password": "TestPass123!"},
        format="json",
    )
    assert r.status_code == 200


@pytest.mark.django_db
def test_P6_no_go_verdict_at_high_risk():
    import h3
    from apps.cells.h3_utils import latlng_to_cell
    from apps.predictions import services

    pts = [(78.48, 17.37), (78.49, 17.38)]
    c1 = latlng_to_cell(pts[0][1], pts[0][0], 8)
    c2 = latlng_to_cell(pts[1][1], pts[1][0], 8)
    cells = set(h3.grid_path_cells(c1, c2))
    for h in cells:
        CellStat.objects.create(
            h3_index=h,
            altitude_band="60",
            count=50,
            mean_rsrp=-105.0,
            fraction_below_threshold=0.55,
            confidence=1.0,
            centroid=Point(78.485, 17.375, srid=4326),
        )
    res = services.compute_mission_brief({"type": "LineString", "coordinates": [list(p) for p in pts]}, "60")
    assert res["verdict"] != "GO"


@pytest.mark.django_db
def test_P7_partial_coverage_not_go():
    from apps.cells.h3_utils import latlng_to_cell
    from apps.predictions import services

    coords = [[78.40, 17.30], [78.41, 17.31], [78.50, 17.40], [78.60, 17.50]]
    seg0 = {latlng_to_cell(la, lo, 8) for lo, la in services._interpolate_points(coords[0], coords[1], 10)}
    for h in seg0:
        CellStat.objects.create(
            h3_index=h,
            altitude_band="60",
            count=50,
            mean_rsrp=-80.0,
            fraction_below_threshold=0.0,
            confidence=1.0,
            centroid=Point(78.40, 17.30, srid=4326),
        )
    res = services.compute_mission_brief({"type": "LineString", "coordinates": coords}, "60")
    assert res["verdict"] == "INSUFFICIENT_DATA"


@pytest.mark.django_db
def test_P8_route_risk_response_includes_coverage_fields(auth_client):
    r = auth_client.post(
        "/api/v1/predictions/route-risk/",
        {"route": {"type": "LineString", "coordinates": [[78.48, 17.37], [78.49, 17.38]]}, "altitude_band": "60"},
        format="json",
    )
    assert "data_coverage" in r.data
    assert "has_sufficient_data" in r.data


@pytest.mark.django_db
def test_P9_aggregation_skips_empty_cross_product(test_user):
    from apps.cells.tasks import trigger_aggregation

    cells = ["882a100d23fffff", "882a100d21fffff", "882a100d25fffff"]
    bands = ["0", "60", "120"]
    for b in bands:
        Measurement.objects.create(
            contributor=test_user,
            timestamp=timezone.now(),
            location=Point(78.49, 17.38, srid=4326),
            altitude=60,
            altitude_band=b,
            rsrp=-90,
        )
    with CaptureQueriesContext(connection) as q:
        trigger_aggregation(cells, bands)
    assert len(q) <= 10


@pytest.mark.django_db
def test_P10_landed_drone_stays_landed(test_user):
    from apps.predictions.drone_live import apply_stick_command, create_drone_session

    s, _ = create_drone_session(test_user, 17.385, 78.4867, 30.0)
    apply_stick_command(s, action="land")
    apply_stick_command(s, action="home")
    s.refresh_from_db()
    assert s.phase == "landed"


@pytest.mark.django_db
def test_P11_measurement_deduplication(auth_client):
    body = {
        "readings": [
            {
                "timestamp": timezone.now().isoformat(),
                "longitude": 78.49,
                "latitude": 17.38,
                "altitude": 60,
                "rsrp": -90,
            }
        ]
    }
    for _ in range(2):
        auth_client.post("/api/v1/measurements/", body, format="json")
    assert Measurement.objects.count() == 1


@pytest.mark.django_db
def test_P12_band_derived_from_altitude(auth_client):
    body = {
        "readings": [
            {
                "timestamp": timezone.now().isoformat(),
                "longitude": 78.49,
                "latitude": 17.38,
                "altitude": 120,
                "altitude_band": "0",
                "rsrp": -90,
            }
        ]
    }
    r = auth_client.post("/api/v1/measurements/", body, format="json")
    assert r.status_code == 201
    m = Measurement.objects.first()
    assert m.altitude_band == "120"


@pytest.mark.django_db
def test_P13_partial_batch_accepts_valid_readings(auth_client):
    now = timezone.now()
    good = [
        {
            "timestamp": (now - timedelta(seconds=i)).isoformat(),
            "longitude": 78.49,
            "latitude": 17.38,
            "altitude": 60,
            "rsrp": -90,
        }
        for i in range(99)
    ]
    bad = {
        "timestamp": now.isoformat(),
        "longitude": 78.49,
        "latitude": 17.38,
        "altitude": 60,
        "rsrp": -10,
    }
    r = auth_client.post("/api/v1/measurements/", {"readings": good + [bad]}, format="json")
    assert r.status_code == 201
    assert r.data["accepted"] == 99
    assert r.data["rejected"] == 1


@pytest.mark.django_db
def test_sse_last_event_id_prevents_replay(auth_client, test_user):
    m = Measurement.objects.create(
        contributor=test_user,
        timestamp=timezone.now(),
        location=Point(78.49, 17.38, srid=4326),
        altitude=60,
        altitude_band="60",
        rsrp=-90,
    )
    # Initial connect without Last-Event-ID emits id: <latest_id> and does not replay old rows
    r1 = auth_client.get("/api/v1/measurements/stream/")
    body1 = b"".join(r1.streaming_content).decode("utf-8")
    assert f"id: {m.id}" in body1
    assert "event: measurement" not in body1

    # Reconnect with Last-Event-ID matching latest_id emits no duplicate measurement event
    r2 = auth_client.get("/api/v1/measurements/stream/", HTTP_LAST_EVENT_ID=str(m.id))
    body2 = b"".join(r2.streaming_content).decode("utf-8")
    assert "event: measurement" not in body2


@pytest.mark.django_db
def test_health_endpoint_ok(api_client):
    r = api_client.get("/api/v1/health/")
    assert r.status_code == 200
    assert r.data["status"] == "ok"


@pytest.mark.django_db
def test_csrf_trusted_origins_allows_nextjs_cookie_post(test_user):
    c = APIClient(enforce_csrf_checks=True)
    r = c.post(
        "/api/v1/auth/cookie/login/",
        {"username": "tester", "password": "TestPass123!"},
        format="json",
        HTTP_HOST="localhost:8000",
        HTTP_ORIGIN="http://localhost:3000",
    )
    assert r.status_code == 200
    csrf = c.cookies["altisignal_csrf"].value
    route = {
        "route": {"type": "LineString", "coordinates": [[78.40, 17.40], [78.41, 17.41]]},
        "altitude_band": "60",
    }
    r2 = c.post(
        "/api/v1/predictions/route-risk/",
        route,
        format="json",
        HTTP_HOST="localhost:8000",
        HTTP_ORIGIN="http://localhost:3000",
        HTTP_X_CSRFTOKEN=csrf,
    )
    assert r2.status_code == 200


@pytest.mark.django_db
def test_nan_rsrq_rejected_by_serializer(test_user):
    c = APIClient()
    c.force_authenticate(test_user)
    body = {
        "readings": [
            {
                "timestamp": timezone.now().isoformat(),
                "longitude": 78.40,
                "latitude": 17.40,
                "altitude": 10,
                "rsrp": -90,
                "rsrq": "NaN",
            }
        ]
    }
    r = c.post("/api/v1/measurements/", body, format="json")
    assert r.status_code == 400


@pytest.mark.django_db
def test_drone_owner_live_without_pair_token(test_user):
    c = APIClient()
    c.post("/api/v1/auth/cookie/login/", {"username": "tester", "password": "TestPass123!"}, format="json")
    csrf = c.cookies["altisignal_csrf"].value
    r = c.post(
        "/api/v1/predictions/drone/session/",
        {"lat": 17.44, "lng": 78.35, "alt_m": 30},
        format="json",
        HTTP_X_CSRFTOKEN=csrf,
    )
    assert r.status_code == 201
    sid = r.data["session_id"]
    r_live = c.get(f"/api/v1/predictions/drone/{sid}/live/")
    assert r_live.status_code == 200


@pytest.mark.django_db
def test_geodesic_airspace_buffer_east_west(test_user):
    from django.db import connection
    from apps.cells.management.commands.load_airspace_zones import geodesic_buffer_geom

    geom = geodesic_buffer_geom(78.4675, 17.4531, 5000.0)
    AirspaceZone.objects.create(
        name="Begumpet 0-5km Red Zone [Derived]",
        zone_type=AirspaceZone.ZONE_RED_NFZ,
        geometry=geom,
        max_altitude_m=0,
        rule_citation="test",
    )
    with connection.cursor() as cur:
        cur.execute(
            "SELECT ST_X(g::geometry), ST_Y(g::geometry) FROM ("
            "SELECT ST_Project(ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography, %s, radians(%s)) AS g) t",
            [78.4675, 17.4531, 4900, 90],
        )
        x, y = cur.fetchone()
    c = APIClient()
    c.force_authenticate(test_user)
    route = {"route": {"type": "LineString", "coordinates": [[x, y], [x + 0.0005, y + 0.0005]]}, "altitude_band": "30"}
    r = c.post("/api/v1/predictions/mission-brief/", route, format="json")
    assert r.status_code == 200
    assert r.data["verdict"] == "NO_GO"
    assert len(r.data["airspace_hits"]) >= 1


@pytest.mark.django_db
def test_duplicate_email_registration_rejected():
    c = APIClient()
    ok = {
        "username": "u_email_1",
        "email": "dup@example.com",
        "password": "Str0ng!Pass#99",
        "password2": "Str0ng!Pass#99",
        "privacy_accepted": True,
    }
    r1 = c.post("/api/v1/auth/register/", ok, format="json")
    assert r1.status_code == 201
    r2 = c.post("/api/v1/auth/register/", dict(ok, username="u_email_2", email="DUP@example.com"), format="json")
    assert r2.status_code == 400


@pytest.mark.django_db
def test_flagging_measurement_clears_stale_cell_stat(admin_user, test_user):
    h3_idx = latlng_to_cell(17.40, 78.40, 8)
    m = Measurement.objects.create(
        contributor=test_user,
        timestamp=timezone.now(),
        location=Point(78.40, 17.40, srid=4326),
        altitude=10,
        altitude_band="0",
        rsrp=-90.0,
        h3_index=h3_idx,
    )
    from apps.cells.tasks import _aggregate_cell
    _aggregate_cell(h3_idx, "0", -110, Measurement, CellStat)
    assert CellStat.objects.filter(h3_index=h3_idx, altitude_band="0").exists()

    c = APIClient()
    c.force_authenticate(admin_user)
    r = c.patch(f"/api/v1/measurements/{m.id}/flag/", {"reason": "bad"}, format="json")
    assert r.status_code == 200
    assert not CellStat.objects.filter(h3_index=h3_idx, altitude_band="0").exists()


@pytest.mark.django_db
def test_trigger_aggregation_deduplicates_ordered_measurements(test_user, monkeypatch):
    from apps.cells import tasks as cell_tasks

    h3_idx = latlng_to_cell(17.40, 78.40, 8)
    rows = [
        Measurement(
            contributor=test_user,
            timestamp=timezone.now() - timedelta(seconds=i),
            location=Point(78.40, 17.40, srid=4326),
            altitude=10,
            altitude_band="0",
            rsrp=-90.0,
            h3_index=h3_idx,
        )
        for i in range(60)
    ]
    Measurement.objects.bulk_create(rows)

    calls = []
    monkeypatch.setattr(cell_tasks, "_aggregate_cell", lambda *args: calls.append(args))
    cell_tasks.trigger_aggregation([h3_idx], ["0"])
    assert len(calls) == 1


@pytest.mark.django_db
def test_consent_endpoint_requires_strict_boolean(test_user):
    c = APIClient(raise_request_exception=False)
    c.force_authenticate(test_user)
    for bad in ({"privacy_accepted": "false"}, {"privacy_accepted": 1}, {"privacy_accepted": False}, []):
        r = c.post("/api/v1/contributors/me/consent/", bad, format="json")
        assert r.status_code == 400
    ok = c.post("/api/v1/contributors/me/consent/", {"privacy_accepted": True}, format="json")
    assert ok.status_code == 200
    assert ok.data["privacy_accepted"] is True
