"""Tests for the route link-loss risk prediction endpoint."""
import pytest
from django.contrib.gis.geos import Point

from apps.cells.h3_utils import latlng_to_cell
from apps.cells.models import CellStat


ROUTE_RISK_URL = "/api/v1/predictions/route-risk/"


@pytest.mark.django_db
def test_route_risk_valid(auth_client):
    h3_idx = latlng_to_cell(17.38, 78.49, 8)
    CellStat.objects.create(
        h3_index=h3_idx,
        altitude_band="60",
        centroid=Point(78.49, 17.38, srid=4326),
        count=40,
        mean_rsrp=-104.0,
        p10_rsrp=-116.0,
        p50_rsrp=-103.0,
        fraction_below_threshold=0.35,
        confidence=0.4,
    )

    payload = {
        "route": {
            "type": "LineString",
            "coordinates": [
                [78.48, 17.37],
                [78.49, 17.38],
                [78.50, 17.39],
            ],
        },
        "altitude_band": "60",
    }
    response = auth_client.post(ROUTE_RISK_URL, payload, format="json")
    assert response.status_code == 200
    assert "segments" in response.data
    assert len(response.data["segments"]) == 2
    assert "overall_risk" in response.data
    assert "model_version" in response.data
    assert response.data["model_version"]


@pytest.mark.django_db
def test_route_risk_invalid_geometry(auth_client):
    payload = {
        "route": {"type": "Point", "coordinates": [78.49, 17.38]},
        "altitude_band": "60",
    }
    response = auth_client.post(ROUTE_RISK_URL, payload, format="json")
    assert response.status_code == 400


@pytest.mark.django_db
def test_route_risk_missing_altitude(auth_client):
    payload = {
        "route": {
            "type": "LineString",
            "coordinates": [[78.48, 17.37], [78.49, 17.38]],
        },
    }
    response = auth_client.post(ROUTE_RISK_URL, payload, format="json")
    assert response.status_code == 400


@pytest.mark.django_db
def test_route_risk_unauthenticated(api_client):
    payload = {
        "route": {
            "type": "LineString",
            "coordinates": [[78.48, 17.37], [78.49, 17.38]],
        },
        "altitude_band": "60",
    }
    response = api_client.post(ROUTE_RISK_URL, payload, format="json")
    assert response.status_code == 401


@pytest.mark.django_db
def test_mission_brief_combines_rf_and_airspace_zone(auth_client):
    from django.contrib.gis.geos import Polygon
    from apps.cells.models import AirspaceZone

    AirspaceZone.objects.create(
        name="Test Controlled Corridor",
        zone_type=AirspaceZone.ZONE_YELLOW_AUTH,
        geometry=Polygon.from_bbox((78.47, 17.36, 78.51, 17.40)),
        max_altitude_m=60,
        rule_citation="Test DGCA Yellow Zone",
    )

    payload = {
        "route": {
            "type": "LineString",
            "coordinates": [[78.48, 17.37], [78.50, 17.39]],
        },
        "altitude_band": "90",
    }
    response = auth_client.post("/api/v1/predictions/mission-brief/", payload, format="json")
    assert response.status_code == 200
    assert response.data["verdict"] == "CAUTION"
    assert len(response.data["airspace_hits"]) == 1
    assert response.data["airspace_hits"][0]["exceeds_limit"] is True
    assert response.data["recommended_altitude_band"] in ("0", "30", "60")
    assert "rf_risk" in response.data


@pytest.mark.django_db
def test_rag_ask_returns_grounded_citations(auth_client):
    response = auth_client.post(
        "/api/v1/predictions/rag-ask/",
        {
            "question": "Why does cellular SINR drop at 90m and do I need DGCA Yellow Zone permission?",
            "altitude_band": "90",
        },
        format="json",
    )
    assert response.status_code == 200
    assert "answer" in response.data
    assert len(response.data["citations"]) >= 1


@pytest.mark.django_db
def test_drone_military_breach_alert_includes_phone(auth_client, test_user):
    from apps.cells.models import AirspaceZone

    test_user.phone_number = "+919876543210"
    test_user.save(update_fields=["phone_number"])

    AirspaceZone.objects.create(
        name="Hakimpet Air Force Station (Military · 5 km Radius)",
        zone_type=AirspaceZone.ZONE_RED_NFZ,
        geometry=Point(78.5240, 17.5533, srid=4326).buffer(5.0 / 111.32),
        max_altitude_m=0,
        rule_citation="MoD / DGCA Restricted Military Airspace (5 km radius)",
    )

    res = auth_client.post(
        "/api/v1/predictions/drone/session/",
        {"lat": 17.5533, "lng": 78.5240, "alt_m": 30.0},
        format="json",
    )
    assert res.status_code == 201
    assert res.data["airspace_status"] == "breach"
    assert res.data["registered_phone"] == "+919876543210"
    assert "legal action" in res.data["breach_alert"].lower()


@pytest.mark.django_db
def test_mission_brief_insufficient_data_not_go(auth_client):
    payload = {
        "route": {
            "type": "LineString",
            "coordinates": [[79.90, 19.90], [79.92, 19.92]],
        },
        "altitude_band": "60",
    }
    res = auth_client.post("/api/v1/predictions/mission-brief/", payload, format="json")
    assert res.status_code == 200
    assert res.data["verdict"] == "INSUFFICIENT_DATA"


@pytest.mark.django_db
def test_route_risk_rejects_too_many_coordinates(auth_client):
    coords = [[78.4 + i * 0.0001, 17.4] for i in range(205)]
    res = auth_client.post(
        ROUTE_RISK_URL,
        {"route": {"type": "LineString", "coordinates": coords}, "altitude_band": "60"},
        format="json",
    )
    assert res.status_code == 400
    assert response.data["citations"][0]["doc_id"]
    assert response.data["live_context"]["altitude_band"] == "90"


@pytest.mark.django_db
def test_mobile_drone_session_and_control(auth_client, api_client):
    create_res = auth_client.post(
        "/api/v1/predictions/drone/session/",
        {"lat": 17.44, "lng": 78.35, "alt_m": 30.0},
        format="json",
    )
    assert create_res.status_code == 201
    sid = create_res.data["session_id"]
    pair_token = create_res.data["pair_token"]

    # Mobile controller moves drone forward & climbs without JWT login (pair token only)
    ctrl_res = api_client.post(
        f"/api/v1/predictions/drone/{sid}/control/",
        {"fwd": 1.0, "climb": 1.0},
        format="json",
        HTTP_X_PAIR_TOKEN=pair_token,
    )
    assert ctrl_res.status_code == 200
    assert ctrl_res.data["alt_m"] > 30.0
    assert ctrl_res.data["lat"] > 17.44

    live_res = api_client.get(
        f"/api/v1/predictions/drone/{sid}/live/",
        HTTP_X_PAIR_TOKEN=pair_token,
    )
    assert live_res.status_code == 200
    assert live_res.data["session_id"] == sid


@pytest.mark.django_db
def test_rag_ask_ollama_fallback(auth_client, settings):
    settings.USE_OLLAMA = True
    settings.OLLAMA_URL = "http://127.0.0.1:59999"
    response = auth_client.post(
        "/api/v1/predictions/rag-ask/",
        {
            "question": "What are DGCA Red Zone rules?",
            "altitude_band": "60",
        },
        format="json",
    )
    assert response.status_code == 200
    assert "answer" in response.data
    assert len(response.data["citations"]) >= 1


@pytest.mark.django_db
def test_drone_military_breach_alert_includes_phone(auth_client, test_user):
    from apps.cells.models import AirspaceZone

    test_user.phone_number = "+919876543210"
    test_user.save(update_fields=["phone_number"])

    AirspaceZone.objects.create(
        name="Hakimpet Air Force Station (Military · 5 km Radius)",
        zone_type=AirspaceZone.ZONE_RED_NFZ,
        geometry=Point(78.5240, 17.5533, srid=4326).buffer(5.0 / 111.32),
        max_altitude_m=0,
        rule_citation="MoD / DGCA Restricted Military Airspace (5 km radius)",
    )

    res = auth_client.post(
        "/api/v1/predictions/drone/session/",
        {"lat": 17.5533, "lng": 78.5240, "alt_m": 30.0},
        format="json",
    )
    assert res.status_code == 201
    assert res.data["airspace_status"] == "breach"
    assert res.data["registered_phone"] == "+919876543210"
    assert "legal action" in res.data["breach_alert"].lower()


@pytest.mark.django_db
def test_mission_brief_insufficient_data_not_go(auth_client):
    payload = {
        "route": {
            "type": "LineString",
            "coordinates": [[79.90, 19.90], [79.92, 19.92]],
        },
        "altitude_band": "60",
    }
    res = auth_client.post("/api/v1/predictions/mission-brief/", payload, format="json")
    assert res.status_code == 200
    assert res.data["verdict"] == "INSUFFICIENT_DATA"


@pytest.mark.django_db
def test_route_risk_rejects_too_many_coordinates(auth_client):
    coords = [[78.4 + i * 0.0001, 17.4] for i in range(205)]
    res = auth_client.post(
        ROUTE_RISK_URL,
        {"route": {"type": "LineString", "coordinates": coords}, "altitude_band": "60"},
        format="json",
    )
    assert res.status_code == 400
