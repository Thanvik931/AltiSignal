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
