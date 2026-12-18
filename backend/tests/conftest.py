"""Shared pytest fixtures for AltiSignal backend test suites."""
import pytest
from django.contrib.gis.geos import Point
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Contributor
from apps.cells.models import CellStat
from apps.measurements.models import Measurement


@pytest.fixture
def api_client():
    """Return an unauthenticated DRF APIClient."""
    return APIClient()


@pytest.fixture
def test_user(db):
    """Create and return a standard Contributor account for tests."""
    return Contributor.objects.create_user(
        username="tester",
        email="tester@altisignal.dev",
        password="TestPass123!",
        privacy_accepted=True,
    )


@pytest.fixture
def auth_client(test_user):
    """Return an APIClient authenticated as test_user."""
    client = APIClient()
    client.force_authenticate(user=test_user)
    return client


@pytest.fixture
def sample_measurement(db, test_user):
    """Create a realistic Measurement sample at 60 m altitude."""
    return Measurement.objects.create(
        contributor=test_user,
        timestamp=timezone.now(),
        location=Point(78.49, 17.38, srid=4326),
        altitude=60.0,
        altitude_band="60",
        rsrp=-92.0,
        rsrq=-10.0,
        sinr=6.0,
        cell_id="123456",
        pci=42,
        band="B40",
        network_type="LTE",
        device_model="Pixel 7",
        operator="Airtel",
        h3_index="882a100d23fffff",
    )


@pytest.fixture
def sample_cell_stat(db):
    """Create an aggregated CellStat at 60 m altitude."""
    return CellStat.objects.create(
        h3_index="882a100d23fffff",
        altitude_band="60",
        centroid=Point(78.49, 17.38, srid=4326),
        count=50,
        mean_rsrp=-92.0,
        p10_rsrp=-108.0,
        p50_rsrp=-90.0,
        fraction_below_threshold=0.15,
        confidence=0.5,
    )


@pytest.fixture
def ground_cell_stat(db):
    """Create a ground-level (0 m) CellStat with strong signal for the same H3 index."""
    return CellStat.objects.create(
        h3_index="882a100d23fffff",
        altitude_band="0",
        centroid=Point(78.49, 17.38, srid=4326),
        count=60,
        mean_rsrp=-78.0,
        p10_rsrp=-92.0,
        p50_rsrp=-77.0,
        fraction_below_threshold=0.02,
        confidence=0.6,
    )
