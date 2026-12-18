from datetime import timedelta
from unittest import mock

import pytest
from django.contrib.gis.geos import Point
from django.utils import timezone

from apps.measurements.models import Measurement


@pytest.mark.django_db
def test_aggregation_runs_once_per_cell_band(test_user):
    """Meta.ordering must not leak into DISTINCT: 60 readings in one cell/band -> 1 aggregation."""
    now = timezone.now()
    for i in range(60):
        Measurement.objects.create(
            contributor=test_user,
            timestamp=now - timedelta(seconds=i),
            location=Point(78.49, 17.38, srid=4326),
            altitude=60,
            altitude_band="60",
            rsrp=-90,
        )
    cell = Measurement.objects.first().h3_index
    from apps.cells import tasks
    with mock.patch.object(tasks, "_aggregate_cell") as agg:
        tasks.trigger_aggregation([cell], ["60"])
    assert agg.call_count == 1


@pytest.mark.django_db
@pytest.mark.parametrize("value", ["false", "0", "no", 0, None, [], "true"])
def test_consent_requires_real_boolean_true(auth_client, test_user, value):
    test_user.privacy_accepted = False
    test_user.save()
    r = auth_client.post("/api/v1/contributors/me/consent/", {"privacy_accepted": value}, format="json")
    assert r.status_code == 400
    test_user.refresh_from_db()
    assert test_user.privacy_accepted is False


@pytest.mark.django_db
def test_consent_accepts_true_and_rejects_non_object_body(auth_client, test_user):
    test_user.privacy_accepted = False
    test_user.save()
    assert auth_client.post("/api/v1/contributors/me/consent/", [], format="json").status_code == 400
    r = auth_client.post("/api/v1/contributors/me/consent/", {"privacy_accepted": True}, format="json")
    assert r.status_code == 200
    test_user.refresh_from_db()
    assert test_user.privacy_accepted is True
