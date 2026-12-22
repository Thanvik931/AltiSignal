"""
Tests for POST /measurements endpoint.
FR-6: Validate batch accept, coordinate ranges, RSRP plausibility.
"""
import pytest
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from apps.accounts.models import Contributor


@pytest.fixture
def contributor(db):
    return Contributor.objects.create_user(
        username="testuser",
        email="test@altisignal.dev",
        password="TestPass123!",
        privacy_accepted=True,
    )


@pytest.fixture
def auth_client(contributor):
    client = APIClient()
    refresh = RefreshToken.for_user(contributor)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {str(refresh.access_token)}")
    return client


VALID_READING = {
    "timestamp": "2026-11-22T10:00:00Z",
    "longitude": 78.350,
    "latitude": 17.440,
    "altitude": 90.0,
    "altitude_band": "90",
    "rsrp": -95.0,
    "rsrq": -10.0,
    "sinr": 5.0,
    "cell_id": "123456",
    "pci": 42,
    "band": "B40",
    "network_type": "LTE",
    "device_model": "Pixel 7",
    "operator": "Airtel",
}


@pytest.mark.django_db
class TestMeasurementBatch:
    url = "/api/v1/measurements/"

    def test_unauthenticated_returns_401(self, client):
        response = client.post(self.url, {"readings": [VALID_READING]}, content_type="application/json")
        assert response.status_code == 401

    def test_valid_batch_accepted(self, auth_client):
        response = auth_client.post(
            self.url,
            {"readings": [VALID_READING]},
            format="json",
        )
        assert response.status_code == 201
        assert response.data["accepted"] == 1

    def test_multiple_readings_accepted(self, auth_client):
        readings = [{**VALID_READING, "rsrp": -80.0 - i} for i in range(5)]
        response = auth_client.post(self.url, {"readings": readings}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 5

    def test_invalid_rsrp_rejected(self, auth_client):
        bad_reading = {**VALID_READING, "rsrp": 10.0}  # Out of range
        response = auth_client.post(self.url, {"readings": [bad_reading]}, format="json")
        assert response.status_code == 400

    def test_invalid_longitude_rejected(self, auth_client):
        bad_reading = {**VALID_READING, "longitude": 200.0}
        response = auth_client.post(self.url, {"readings": [bad_reading]}, format="json")
        assert response.status_code == 400

    def test_empty_batch_rejected(self, auth_client):
        response = auth_client.post(self.url, {"readings": []}, format="json")
        assert response.status_code == 400

    def test_too_large_batch_rejected(self, auth_client):
        readings = [VALID_READING] * 1001
        response = auth_client.post(self.url, {"readings": readings}, format="json")
        assert response.status_code == 400

    def test_h3_index_assigned(self, auth_client):
        from apps.measurements.models import Measurement
        auth_client.post(self.url, {"readings": [VALID_READING]}, format="json")
        m = Measurement.objects.last()
        assert m.h3_index != ""

    def test_contributor_attached(self, auth_client, contributor):
        from apps.measurements.models import Measurement
        auth_client.post(self.url, {"readings": [VALID_READING]}, format="json")
        m = Measurement.objects.last()
        assert m.contributor == contributor

    def test_old_payload_without_pressure_fields_still_works(self, auth_client):
        from django.utils import timezone
        from apps.measurements.models import Measurement

        reading = {**VALID_READING, "timestamp": timezone.now().isoformat()}
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.last()
        assert m.raw_pressure_hpa is None
        assert m.reference_pressure_hpa is None

    def test_valid_pressure_fields_stored(self, auth_client):
        from django.utils import timezone
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": timezone.now().isoformat(),
            "raw_pressure_hpa": 942.5,
            "reference_pressure_hpa": 950.0,
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.last()
        assert m.raw_pressure_hpa == pytest.approx(942.5)
        assert m.reference_pressure_hpa == pytest.approx(950.0)

    def test_invalid_pressure_fields_nulled_individually_and_logged(self, auth_client, caplog):
        import logging
        from django.utils import timezone
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": timezone.now().isoformat(),
            "raw_pressure_hpa": 1250.0,       # out of [300, 1100] -> nulled
            "reference_pressure_hpa": 950.0,  # valid -> kept
        }
        with caplog.at_level(logging.INFO):
            response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 1
        m = Measurement.objects.last()
        assert m.raw_pressure_hpa is None
        assert m.reference_pressure_hpa == pytest.approx(950.0)
        assert "Nulled 1 out-of-range or invalid pressure field(s)" in caplog.text


@pytest.mark.django_db
def test_recompute_altitudes_from_pressure_skips_missing_and_allows_negative(contributor):
    from django.contrib.gis.geos import Point
    from django.utils import timezone
    from apps.measurements.models import Measurement
    from apps.measurements.pressure_utils import barometric_altitude_m, recompute_altitudes_from_pressure

    # Known pressure pairs matching Android SensorManager.getAltitude: 44330 * (1 - (p/p0)^(1/5.255))
    assert barometric_altitude_m(1013.25, 1013.25) == pytest.approx(0.0, abs=1e-6)
    assert barometric_altitude_m(1001.29, 1013.25) == pytest.approx(100.04, abs=0.5)
    assert barometric_altitude_m(898.75, 1013.25) == pytest.approx(1000.0, abs=1.0)
    # Higher raw pressure than reference -> negative relative altitude (preserved unless clamped)
    neg_alt = barometric_altitude_m(955.0, 950.0, clamp_non_negative=False)
    assert neg_alt < 0.0
    assert neg_alt == pytest.approx(44330.0 * (1.0 - (955.0 / 950.0) ** (1.0 / 5.255)), abs=1e-4)
    assert barometric_altitude_m(955.0, 950.0, clamp_non_negative=True) == 0.0

    m_valid = Measurement.objects.create(
        contributor=contributor,
        timestamp=timezone.now(),
        location=Point(78.35, 17.44, srid=4326),
        altitude=0.0,
        altitude_band="0",
        raw_pressure_hpa=942.5,
        reference_pressure_hpa=950.0,
        rsrp=-88.0,
    )
    m_missing = Measurement.objects.create(
        contributor=contributor,
        timestamp=timezone.now(),
        location=Point(78.35, 17.44, srid=4326),
        altitude=45.0,
        altitude_band="60",
        raw_pressure_hpa=None,
        reference_pressure_hpa=950.0,
        rsrp=-88.0,
    )

    summary = recompute_altitudes_from_pressure(dry_run=False)
    assert summary["updated"] == 1
    assert summary["skipped"] == 1
    m_valid.refresh_from_db()
    m_missing.refresh_from_db()
    assert m_valid.altitude > 60.0
    assert m_valid.altitude_band == "60"
    assert m_missing.altitude == pytest.approx(45.0)

    def test_altitude_band_auto_classified(self, auth_client):
        from apps.measurements.models import Measurement
        reading_no_band = {**VALID_READING, "altitude": 62.0}
        reading_no_band.pop("altitude_band")
        response = auth_client.post(self.url, {"readings": [reading_no_band]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.last()
        assert m.altitude_band == "60"


@pytest.mark.django_db
class TestCellsAndGapViews:
    def test_cells_list_and_gap_views(self, auth_client):
        from apps.cells.models import CellStat
        from django.contrib.gis.geos import Point

        CellStat.objects.create(
            h3_index="8860a25997fffff",
            altitude_band="0",
            centroid=Point(78.35, 17.44, srid=4326),
            count=20,
            mean_rsrp=-75.0,
            fraction_below_threshold=0.0,
            confidence=0.8,
        )
        CellStat.objects.create(
            h3_index="8860a25997fffff",
            altitude_band="90",
            centroid=Point(78.35, 17.44, srid=4326),
            count=15,
            mean_rsrp=-115.0,
            fraction_below_threshold=0.8,
            confidence=0.75,
        )

        # GET /api/v1/cells/
        res_cells = auth_client.get("/api/v1/cells/?altitude=90")
        assert res_cells.status_code == 200

        # GET /api/v1/cells/gap/
        res_gap = auth_client.get("/api/v1/cells/gap/?altitude=90")
        assert res_gap.status_code == 200
        data = res_gap.data
        assert len(data) >= 1
        assert data[0]["delta_rsrp"] == 40.0  # -75 - (-115) = 40 dBm drop


@pytest.mark.django_db
class TestRouteRisk:
    url = "/api/v1/predictions/route-risk/"

    def test_valid_route(self, auth_client):
        payload = {
            "route": {
                "type": "LineString",
                "coordinates": [
                    [78.330, 17.420],
                    [78.360, 17.450],
                    [78.380, 17.470],
                ]
            },
            "altitude_band": "90",
        }
        response = auth_client.post(self.url, payload, format="json")
        assert response.status_code == 200
        data = response.data
        assert "segments" in data
        assert "overall_risk" in data
        assert "advisory" in data
        assert len(data["segments"]) == 2  # 3 coords = 2 segments

    def test_invalid_geometry_rejected(self, auth_client):
        payload = {
            "route": {"type": "Point", "coordinates": [78.35, 17.44]},
            "altitude_band": "60",
        }
        response = auth_client.post(self.url, payload, format="json")
        assert response.status_code == 400

    def test_single_coordinate_rejected(self, auth_client):
        payload = {
            "route": {"type": "LineString", "coordinates": [[78.35, 17.44]]},
            "altitude_band": "60",
        }
        response = auth_client.post(self.url, payload, format="json")
        assert response.status_code == 400


@pytest.mark.django_db
class TestCellInfoFreshness:
    url = "/api/v1/measurements/"

    def test_old_payload_without_cell_freshness_fields_still_accepted(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {**VALID_READING, "timestamp": "2026-11-22T10:01:00Z"}
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 1
        m = Measurement.objects.order_by("-id").first()
        assert m.cell_info_timestamp is None
        assert m.was_refreshed is None
        assert m.is_registered is None

    def test_new_payload_stores_cell_freshness_fields(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:02:00Z",
            "cell_info_timestamp": 987654321,
            "was_refreshed": True,
            "is_registered": True,
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 1
        m = Measurement.objects.order_by("-id").first()
        assert m.cell_info_timestamp == 987654321
        assert m.was_refreshed is True
        assert m.is_registered is True

    def test_new_payload_stores_fallback_false_flags(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:03:00Z",
            "cell_info_timestamp": 123456,
            "was_refreshed": False,
            "is_registered": False,
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 1
        m = Measurement.objects.order_by("-id").first()
        assert m.cell_info_timestamp == 123456
        assert m.was_refreshed is False
        assert m.is_registered is False


@pytest.mark.django_db
class TestFiveGNsaFields:
    url = "/api/v1/measurements/"

    def test_old_payload_without_nsa_fields_still_accepted(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {**VALID_READING, "timestamp": "2026-11-22T10:04:00Z"}
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.order_by("-id").first()
        assert m.nr_rsrp is None
        assert m.connection_mode is None

    def test_nsa_payload_stores_lte_anchor_and_nr_secondary(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:05:00Z",
            "rsrp": -89.0,
            "band": "B3",
            "network_type": "LTE",
            "nr_rsrp": -97.0,
            "nr_rsrq": -11.0,
            "nr_sinr": 7.5,
            "nr_pci": 311,
            "nr_band": "n78",
            "connection_mode": "NSA",
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.order_by("-id").first()
        assert m.rsrp == pytest.approx(-89.0)
        assert m.network_type == "LTE"
        assert m.nr_rsrp == pytest.approx(-97.0)
        assert m.nr_rsrq == pytest.approx(-11.0)
        assert m.nr_sinr == pytest.approx(7.5)
        assert m.nr_pci == 311
        assert m.nr_band == "n78"
        assert m.connection_mode == "NSA"

    def test_sa_payload_stores_sa_mode(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:06:00Z",
            "rsrp": -84.0,
            "band": "n78",
            "network_type": "NR",
            "nr_rsrp": -84.0,
            "nr_pci": 512,
            "nr_band": "n78",
            "connection_mode": "SA",
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.order_by("-id").first()
        assert m.connection_mode == "SA"
        assert m.nr_band == "n78"

    def test_lte_only_payload_stores_lte_mode_and_null_nr_fields(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:07:00Z",
            "connection_mode": "LTE",
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        m = Measurement.objects.order_by("-id").first()
        assert m.connection_mode == "LTE"
        assert m.nr_rsrp is None
        assert m.nr_rsrq is None
        assert m.nr_sinr is None

    def test_invalid_connection_mode_is_nulled_and_reading_kept(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:08:00Z",
            "connection_mode": "5G_INVALID",
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 1
        m = Measurement.objects.order_by("-id").first()
        assert m.connection_mode is None
        assert m.rsrp == pytest.approx(VALID_READING["rsrp"])

    def test_out_of_range_nr_metrics_are_nulled_and_reading_kept(self, auth_client):
        from apps.measurements.models import Measurement

        reading = {
            **VALID_READING,
            "timestamp": "2026-11-22T10:09:00Z",
            "nr_rsrp": -10.0,   # out of [-140, -40] -> nulled
            "nr_rsrq": 5.0,     # out of [-40, 0] -> nulled
            "nr_sinr": 99.0,    # out of [-30, 50] -> nulled
            "nr_pci": 210,
            "nr_band": "n78",
            "connection_mode": "NSA",
        }
        response = auth_client.post(self.url, {"readings": [reading]}, format="json")
        assert response.status_code == 201
        assert response.data["accepted"] == 1
        m = Measurement.objects.order_by("-id").first()
        assert m.nr_rsrp is None
        assert m.nr_rsrq is None
        assert m.nr_sinr is None
        assert m.nr_pci == 210
        assert m.nr_band == "n78"
        assert m.connection_mode == "NSA"
