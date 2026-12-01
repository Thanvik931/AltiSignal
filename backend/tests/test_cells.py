"""Tests for H3 cell statistics and coverage gap detection endpoints."""
import pytest
from django.contrib.gis.geos import Point

from apps.cells.models import CellStat


CELLS_URL = "/api/v1/cells/"
GAP_URL = "/api/v1/cells/gap/"
ZONES_URL = "/api/v1/cells/zones/"


@pytest.mark.django_db
def test_list_cells(auth_client, sample_cell_stat):
    response = auth_client.get(CELLS_URL)
    assert response.status_code == 200
    assert response.data["type"] == "FeatureCollection"
    assert isinstance(response.data["features"], list)
    assert len(response.data["features"]) >= 1


@pytest.mark.django_db
def test_filter_by_altitude(auth_client, sample_cell_stat, ground_cell_stat):
    response = auth_client.get(f"{CELLS_URL}?altitude=60")
    assert response.status_code == 200
    features = response.data["features"]
    assert len(features) == 1
    assert all(f["properties"]["altitude_band"] == "60" for f in features)
    assert features[0]["properties"]["h3_index"] == sample_cell_stat.h3_index


@pytest.mark.django_db
def test_bbox_filter(auth_client, sample_cell_stat):
    outside_cell = CellStat.objects.create(
        h3_index="88608b1433fffff",
        altitude_band="60",
        centroid=Point(77.59, 12.97, srid=4326),
        count=15,
        mean_rsrp=-88.0,
        p10_rsrp=-100.0,
        p50_rsrp=-87.0,
        fraction_below_threshold=0.1,
        confidence=0.15,
    )

    response = auth_client.get(f"{CELLS_URL}?bbox=78,17,79,18")
    assert response.status_code == 200
    features = response.data["features"]
    returned_indices = {f["properties"]["h3_index"] for f in features}
    assert sample_cell_stat.h3_index in returned_indices
    assert outside_cell.h3_index not in returned_indices


@pytest.mark.django_db
def test_gap_view(auth_client, sample_cell_stat, ground_cell_stat):
    response = auth_client.get(f"{GAP_URL}?altitude=60")
    assert response.status_code == 200
    assert isinstance(response.data, list)
    assert len(response.data) == 1
    cell_gap = response.data[0]
    assert "delta_rsrp" in cell_gap
    assert cell_gap["h3_index"] == sample_cell_stat.h3_index
    assert cell_gap["delta_rsrp"] == pytest.approx(14.0)


@pytest.mark.django_db
def test_gap_view_requires_auth(api_client):
    response = api_client.get(f"{GAP_URL}?altitude=60")
    assert response.status_code == 401


@pytest.mark.django_db
def test_airspace_zones_endpoint(auth_client):
    from apps.cells.models import AirspaceZone

    AirspaceZone.objects.create(
        name="Test VOHY Red Zone",
        zone_type=AirspaceZone.ZONE_RED_NFZ,
        geometry=Point(78.4675, 17.4531, srid=4326).buffer(0.04),
        max_altitude_m=0,
        rule_citation="DGCA Red Zone",
    )
    response = auth_client.get(f"{ZONES_URL}?bbox=77.5,16.5,79.5,18.5")
    assert response.status_code == 200
    assert response.data["type"] == "FeatureCollection"
    assert len(response.data["features"]) >= 1
    assert response.data["features"][0]["properties"]["zone_type"] == "RED_NFZ"
