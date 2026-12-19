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


@pytest.mark.django_db
def test_demo_login_is_passwordless_and_strictly_read_only(settings, test_user):
    from rest_framework.test import APIClient
    from apps.accounts.models import Contributor

    # Seed another user's measurement to verify zero leakage to demo_viewer
    Measurement.objects.create(
        contributor=test_user,
        timestamp=timezone.now(),
        location=Point(78.49, 17.38, srid=4326),
        altitude=60,
        altitude_band="60",
        rsrp=-90,
    )

    c = APIClient()
    r = c.post("/api/v1/auth/cookie/demo/", {}, format="json")
    assert r.status_code == 200
    assert r.data["user"]["is_demo"] is True
    assert r.data["user"]["email"] == ""
    assert r.data["user"]["phone_number"] == ""

    demo_user = Contributor.objects.get(username="demo_viewer")
    assert not demo_user.has_usable_password()
    assert not demo_user.is_staff
    assert not demo_user.is_superuser

    csrf = c.cookies["altisignal_csrf"].value

    # Allowed: read-only map/cells/zones & stateless route-risk/mission-brief
    assert c.get("/api/v1/cells/?bbox=78.3,17.3,78.5,17.5&altitude=60").status_code == 200
    assert c.get("/api/v1/cells/zones/").status_code == 200
    # Zero leakage of other users' raw measurements
    meas_list = c.get("/api/v1/measurements/list/")
    assert meas_list.status_code == 200
    assert len(meas_list.data.get("features", [])) == 0

    route = {"route": {"type": "LineString", "coordinates": [[78.40, 17.40], [78.41, 17.41]]}, "altitude_band": "60"}
    assert c.post("/api/v1/predictions/route-risk/", route, format="json", HTTP_X_CSRFTOKEN=csrf).status_code == 200

    # Blocked (403): uploads, profile edit, account delete, consent mutation, drone session
    assert c.post(
        "/api/v1/measurements/",
        {"readings": [{"timestamp": timezone.now().isoformat(), "longitude": 78.4, "latitude": 17.4, "altitude": 10, "rsrp": -90}]},
        format="json",
        HTTP_X_CSRFTOKEN=csrf,
    ).status_code == 403
    assert c.patch("/api/v1/contributors/me/", {"bio": "hacked"}, format="json", HTTP_X_CSRFTOKEN=csrf).status_code == 403
    assert c.delete("/api/v1/contributors/me/", HTTP_X_CSRFTOKEN=csrf).status_code == 403
    assert c.post("/api/v1/contributors/me/consent/", {"privacy_accepted": True}, format="json", HTTP_X_CSRFTOKEN=csrf).status_code == 403
    assert c.post("/api/v1/predictions/drone/session/", {"lat": 17.4, "lng": 78.4, "alt_m": 30}, format="json", HTTP_X_CSRFTOKEN=csrf).status_code == 403

    # Disabled when ENABLE_DEMO_LOGIN=False
    settings.ENABLE_DEMO_LOGIN = False
    assert APIClient().post("/api/v1/auth/cookie/demo/", {}, format="json").status_code == 403
