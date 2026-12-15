"""
Live mobile-to-laptop drone relay and kinematics engine.

Allows a mobile device (/controller) paired via a short-lived QR token
to steer a simulated drone in real time while the laptop (/map) tracks
its GPS position, altitude, RF RSRP, and DigitalSky airspace status.
"""
import hashlib
import json
import logging
import math
import secrets
import threading
import urllib.request
from datetime import timedelta

logger = logging.getLogger(__name__)


def _dispatch_breach_webhook(phone: str, message: str, session_id: str, lat: float, lng: float) -> None:
    webhook_url = getattr(settings, "ALERT_WEBHOOK_URL", "")
    if not webhook_url:
        return
    try:
        payload = json.dumps({
            "phone": phone,
            "message": message,
            "session_id": session_id,
            "lat": lat,
            "lng": lng,
        }).encode("utf-8")
        req = urllib.request.Request(
            webhook_url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=2.0).close()
    except Exception as exc:
        logger.warning("Breach webhook dispatch failed: %s", exc)

from django.conf import settings
from django.contrib.gis.geos import Point
from django.db.models import Q
from django.utils import timezone

from apps.cells.h3_utils import latlng_to_cell
from apps.cells.models import AirspaceZone, CellStat, DroneSession
from apps.measurements.models import classify_altitude_band


def hash_pair_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _evaluate_environment(lat: float, lng: float, alt_m: float) -> tuple[float, str, str]:
    """Evaluate local RF RSRP (from CellStat or 3GPP fallback) + AirspaceZone status."""
    band = classify_altitude_band(alt_m)
    res = int(getattr(settings, "H3_RESOLUTION", 8))
    h3_idx = latlng_to_cell(lat, lng, res)

    stat = CellStat.objects.filter(h3_index=h3_idx, altitude_band=band).first()
    if stat and stat.mean_rsrp is not None:
        rsrp = round(float(stat.mean_rsrp), 1)
    else:
        rsrp = round(-76.0 - (alt_m / 120.0) * 28.0, 1)

    now = timezone.now()
    pt = Point(lng, lat, srid=4326)
    hits = (
        AirspaceZone.objects.filter(is_active=True, geometry__contains=pt)
        .filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now))
        .filter(Q(ends_at__isnull=True) | Q(ends_at__gte=now))
    )

    airspace_status = "ok"
    zone_name = ""
    for z in hits:
        if z.zone_type == AirspaceZone.ZONE_RED_NFZ or z.max_altitude_m == 0:
            return rsrp, "breach", z.name
        if alt_m > z.max_altitude_m:
            return rsrp, "breach", f"{z.name} (>{z.max_altitude_m}m)"
        if z.max_altitude_m > 0 and alt_m >= z.max_altitude_m * 0.85:
            airspace_status = "warning"
            zone_name = f"Near {z.name} limit ({z.max_altitude_m}m)"

    if rsrp < -110.0 and airspace_status == "ok":
        airspace_status = "warning"
        zone_name = "Weak RF signal (<-110 dBm)"

    return rsrp, airspace_status, zone_name


def create_drone_session(owner, lat: float, lng: float, alt_m: float = 30.0) -> tuple[DroneSession, str]:
    session_id = f"DRN-{secrets.token_hex(3).upper()}"
    raw_token = secrets.token_urlsafe(24)
    rsrp, status_str, zone_name = _evaluate_environment(lat, lng, alt_m)

    session = DroneSession.objects.create(
        session_id=session_id,
        owner=owner,
        pair_token_hash=hash_pair_token(raw_token),
        lat=lat,
        lng=lng,
        home_lat=lat,
        home_lng=lng,
        alt_m=alt_m,
        speed_mps=0.0,
        heading_deg=0.0,
        battery_pct=98.0,
        rsrp_dbm=rsrp,
        airspace_status=status_str,
        zone_name=zone_name,
        phase="airborne",
        expires_at=timezone.now() + timedelta(minutes=45),
    )
    return session, raw_token


def apply_stick_command(
    session: DroneSession,
    fwd: float = 0.0,
    right: float = 0.0,
    yaw: float = 0.0,
    climb: float = 0.0,
    action: str | None = None,
) -> DroneSession:
    if session.phase == "landed":
        return session

    if action == "land":
        session.phase = "landed"
        session.speed_mps = 0.0
        session.alt_m = 0.0
        session.save()
        return session

    if action == "home":
        session.phase = "returning"
        session.lat = session.home_lat
        session.lng = session.home_lng
        session.alt_m = max(10.0, min(session.alt_m, 30.0))
        session.speed_mps = 0.0
        session.rsrp_dbm, session.airspace_status, session.zone_name = _evaluate_environment(
            session.lat, session.lng, session.alt_m
        )
        session.save()
        return session

    session.phase = "airborne"
    dt = 0.25  # ~4 Hz / step responsiveness
    max_speed = 14.0

    # Clamp stick inputs to [-1, 1] and guard against NaN/Inf
    def _clamp_stick(val: float) -> float:
        try:
            f = float(val)
        except (TypeError, ValueError):
            return 0.0
        return max(-1.0, min(1.0, f)) if math.isfinite(f) else 0.0

    fwd = _clamp_stick(fwd)
    right = _clamp_stick(right)
    yaw = _clamp_stick(yaw)
    climb = _clamp_stick(climb)

    session.heading_deg = (session.heading_deg + yaw * 18.0) % 360.0
    session.alt_m = max(0.0, min(150.0, round(session.alt_m + climb * 3.5, 1)))

    rad = math.radians(session.heading_deg)
    north_mps = (fwd * math.cos(rad) - right * math.sin(rad)) * max_speed
    east_mps = (fwd * math.sin(rad) + right * math.cos(rad)) * max_speed

    # Convert m/s displacement to lat/lng delta
    d_lat = (north_mps * dt) / 111320.0
    cos_lat = max(0.2, math.cos(math.radians(session.lat)))
    d_lng = (east_mps * dt) / (111320.0 * cos_lat)

    session.lat = round(session.lat + d_lat, 6)
    session.lng = round(session.lng + d_lng, 6)
    session.speed_mps = round(math.hypot(north_mps, east_mps), 1)
    session.battery_pct = round(max(5.0, session.battery_pct - 0.02), 2)

    was_breach = session.airspace_status == "breach"
    session.rsrp_dbm, session.airspace_status, session.zone_name = _evaluate_environment(
        session.lat, session.lng, session.alt_m
    )
    if session.airspace_status == "breach" and not was_breach:
        phone = getattr(session.owner, "phone_number", "") or ""
        masked_phone = f"***{phone[-4:]}" if len(phone) >= 4 else "registered mobile"
        msg = (
            f"RESTRICTED AREA ALERT ({phone or 'registered mobile'}): Your drone is in a restricted area "
            f"({session.zone_name or 'Red Zone'}). Get it back immediately or legal action will be taken."
        )
        logger.warning(
            "RESTRICTED AREA BREACH [%s] -> Alerting %s: Drone entered %s at (%.5f, %.5f, %.1fm)",
            session.session_id,
            masked_phone,
            session.zone_name,
            session.lat,
            session.lng,
            session.alt_m,
        )
        if getattr(settings, "ALERT_WEBHOOK_URL", ""):
            threading.Thread(
                target=_dispatch_breach_webhook,
                args=(phone, msg, session.session_id, session.lat, session.lng),
                daemon=True,
            ).start()
    session.save()
    return session


def serialize_drone_session(session: DroneSession) -> dict:
    registered_phone = getattr(session.owner, "phone_number", "") or ""
    breach_alert = None
    if session.airspace_status == "breach":
        target_label = registered_phone or "your registered mobile number"
        breach_alert = (
            f"RESTRICTED AREA ALERT ({target_label}): Your drone is in a restricted area "
            f"({session.zone_name or 'Red Zone'}). Get it back immediately or legal action will be taken."
        )

    return {
        "session_id": session.session_id,
        "lat": session.lat,
        "lng": session.lng,
        "home_lat": session.home_lat,
        "home_lng": session.home_lng,
        "alt_m": session.alt_m,
        "speed_mps": session.speed_mps,
        "heading_deg": round(session.heading_deg, 1),
        "battery_pct": round(session.battery_pct, 1),
        "rsrp_dbm": session.rsrp_dbm,
        "airspace_status": session.airspace_status,
        "zone_name": session.zone_name,
        "registered_phone": registered_phone,
        "breach_alert": breach_alert,
        "phase": session.phase,
    }
