"""Regression tests for all 13 reproducible audit findings (P1-P13)."""
from datetime import timedelta

import pytest
from django.contrib.gis.geos import Point
from django.core.cache import cache
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.cells.models import CellStat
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
        {"question": "hi", "verdict": 5},
        {"question": "hi", "verdict": "GO", "overall_risk": "abc"},
        {"question": "hi", "airspace_hits": "oops"},
        {"question": "hi", "airspace_hits": {"a": 1}},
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
    from apps.cells.h3_utils import latlng_to_cell
    from apps.predictions import services

    pts = [(78.48, 17.37), (78.49, 17.38)]
    cells = {latlng_to_cell(la, lo, 8) for lo, la in services._interpolate_points(*pts, n_points=10)}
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
