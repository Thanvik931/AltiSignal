"""
Route risk computation service.
Uses the active trained XGBoost model when available, falling back to CellStat baseline.
"""
import logging

import h3
import pandas as pd
from django.conf import settings

from apps.cells.h3_utils import latlng_to_cell
from apps.cells.models import CellStat
from apps.predictions.features import extract_cell_features
from apps.predictions.trainer import load_active_model

try:
    import xgboost as xgb
    XGBOOST_AVAILABLE = True
except ImportError:
    xgb = None
    XGBOOST_AVAILABLE = False

logger = logging.getLogger(__name__)


RISK_LEVELS = {
    (0.0, 0.2): "LOW",
    (0.2, 0.4): "MEDIUM",
    (0.4, 1.0): "HIGH",
}


def _risk_level(prob: float) -> str:
    for (lo, hi), label in RISK_LEVELS.items():
        if lo <= prob < hi:
            return label
    return "HIGH"


def _interpolate_points(start, end, n_points=5):
    """Linear interpolation between two (lon, lat) points."""
    lons = [start[0] + (end[0] - start[0]) * i / (n_points - 1) for i in range(n_points)]
    lats = [start[1] + (end[1] - start[1]) * i / (n_points - 1) for i in range(n_points)]
    return list(zip(lons, lats))


def _score_segment_baseline(h3_indices: list[str], altitude_band: str) -> tuple[float, float | None, float, str]:
    """Compute segment risk using historical CellStat fraction_below_threshold."""
    cell_stats = CellStat.objects.filter(
        h3_index__in=h3_indices,
        altitude_band=altitude_band,
    )

    if cell_stats.exists():
        fractions = [c.fraction_below_threshold for c in cell_stats if c.fraction_below_threshold is not None]
        if not fractions:
            return 0.0, None, 0.0, "UNKNOWN"
        mean_rsrps = [c.mean_rsrp for c in cell_stats if c.mean_rsrp is not None]
        prob = float(sum(fractions) / len(fractions))
        mean_rsrp = float(sum(mean_rsrps) / len(mean_rsrps)) if mean_rsrps else None
        data_coverage = len(cell_stats) / max(len(h3_indices), 1)
        risk_level = _risk_level(prob)
        return prob, mean_rsrp, data_coverage, risk_level

    return 0.0, None, 0.0, "UNKNOWN"


def _score_segment_model(
    booster,
    h3_indices: list[str],
    altitude_band: str,
) -> tuple[float, float | None, float, str]:
    """Compute segment risk using the loaded XGBoost Booster."""
    feature_rows = []
    for h3_idx in h3_indices:
        feats = extract_cell_features(h3_idx, altitude_band)
        if feats is not None:
            feature_rows.append(feats)

    if not feature_rows:
        return 0.0, None, 0.0, "UNKNOWN"

    df_features = pd.DataFrame(feature_rows)
    if booster.feature_names and all(col in df_features.columns for col in booster.feature_names):
        df_features = df_features[booster.feature_names]

    dmatrix = xgb.DMatrix(df_features)
    preds = booster.predict(dmatrix)
    probs = [float(p) for p in preds]
    prob = max(0.0, min(1.0, float(sum(probs) / len(probs))))

    mean_rsrps = list(
        CellStat.objects.filter(
            h3_index__in=h3_indices,
            altitude_band=altitude_band,
            mean_rsrp__isnull=False,
        ).values_list("mean_rsrp", flat=True)
    )
    mean_rsrp = float(sum(mean_rsrps) / len(mean_rsrps)) if mean_rsrps else None
    data_coverage = len(feature_rows) / max(len(h3_indices), 1)
    risk_level = _risk_level(prob)
    return prob, mean_rsrp, data_coverage, risk_level


def compute_route_risk(route_geojson: dict, altitude_band: str) -> dict:
    """
    Compute link-loss risk per route segment.
    Uses the active trained XGBoost model if available; otherwise uses the
    baseline CellStat fraction_below_threshold lookup.
    """
    resolution = getattr(settings, "H3_RESOLUTION", 8)
    coords = route_geojson["coordinates"]

    booster, model_version = load_active_model()
    use_model = booster is not None and XGBOOST_AVAILABLE

    segments = []
    for i in range(len(coords) - 1):
        start = coords[i]
        end = coords[i + 1]

        # Sample contiguous H3 cells along this segment via grid_path_cells
        start_cell = latlng_to_cell(start[1], start[0], resolution)
        end_cell = latlng_to_cell(end[1], end[0], resolution)
        try:
            h3_indices = list(dict.fromkeys(h3.grid_path_cells(start_cell, end_cell)))
        except Exception:
            interp_pts = _interpolate_points(start, end, n_points=10)
            h3_indices = list({
                latlng_to_cell(lat, lon, resolution)
                for lon, lat in interp_pts
            })

        if use_model:
            try:
                prob, mean_rsrp, data_coverage, risk_level = _score_segment_model(
                    booster,
                    h3_indices,
                    altitude_band,
                )
            except Exception as exc:
                logger.warning(
                    "Model inference failed on segment %d (%s); falling back to baseline.",
                    i,
                    exc,
                )
                use_model = False
                model_version = "baseline_v1"
                prob, mean_rsrp, data_coverage, risk_level = _score_segment_baseline(
                    h3_indices,
                    altitude_band,
                )
        else:
            prob, mean_rsrp, data_coverage, risk_level = _score_segment_baseline(
                h3_indices,
                altitude_band,
            )

        segments.append({
            "segment_index": i,
            "start_lon": start[0],
            "start_lat": start[1],
            "end_lon": end[0],
            "end_lat": end[1],
            "h3_indices": h3_indices,
            "link_loss_probability": round(prob, 4),
            "mean_rsrp": round(mean_rsrp, 2) if mean_rsrp is not None else None,
            "data_coverage": round(data_coverage, 3),
            "risk_level": risk_level,
        })

    # Overall risk = max segment risk (never treat missing/partial coverage as safe GO)
    known_segments = [s for s in segments if s["risk_level"] != "UNKNOWN"]
    unknown_segments = [s for s in segments if s["risk_level"] == "UNKNOWN"]
    known_probs = [s["link_loss_probability"] for s in known_segments]
    avg_coverage = (
        sum(s["data_coverage"] for s in segments) / len(segments)
        if segments
        else 0.0
    )
    overall = max(known_probs) if known_probs else 1.0
    has_sufficient_data = bool(known_segments) and not unknown_segments and avg_coverage >= 0.5

    worst_idx = None
    if segments:
        worst_idx = max(range(len(segments)), key=lambda idx: segments[idx]["link_loss_probability"])

    return {
        "altitude_band": altitude_band,
        "overall_risk": round(overall, 4),
        "data_coverage": round(avg_coverage, 3),
        "has_sufficient_data": has_sufficient_data,
        "worst_segment_index": worst_idx,
        "segments": segments,
        "model_version": model_version,
        "advisory": (
            "AltiSignal results are advisory only. "
            "Always comply with local regulations and perform independent safety checks."
        ),
    }


def compute_mission_brief(route_geojson: dict, altitude_band: str) -> dict:
    """
    Unified Pre-Flight Mission Brief combining:
      1. AltiSignal 3D RF link-loss prediction (XGBoost / 3GPP baseline)
      2. Exact PostGIS AirspaceZone geometry intersection (regulatory + temporary notices)
      3. Safe-Altitude Optimizer across ["0", "30", "60", "90", "120"]
    """
    from datetime import timedelta
    import json
    from django.contrib.gis.geos import GEOSGeometry
    from django.db.models import Q
    from django.utils import timezone
    from apps.cells.models import AirspaceZone

    rf_result = compute_route_risk(route_geojson, altitude_band)
    requested_alt_m = int(altitude_band)

    now = timezone.now()
    stale_cutoff = now - timedelta(days=30)
    route_geom = GEOSGeometry(json.dumps(route_geojson), srid=4326)
    all_active_zones = (
        AirspaceZone.objects.filter(is_active=True)
        .filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now))
        .filter(Q(ends_at__isnull=True) | Q(ends_at__gte=now))
    )
    active_zones = all_active_zones.filter(geometry__intersects=route_geom)

    airspace_hits = []
    has_red = False
    has_permission_required = False
    has_alt_conflict = False
    min_permitted_alt = 120

    for z in active_zones:
        exceeds = requested_alt_m > z.max_altitude_m
        if z.zone_type == AirspaceZone.ZONE_RED_NFZ:
            has_red = True
            min_permitted_alt = 0
        elif z.zone_type == AirspaceZone.ZONE_YELLOW_AUTH:
            if z.max_altitude_m == 0:
                has_permission_required = True
                min_permitted_alt = 0
            elif exceeds:
                has_alt_conflict = True
                min_permitted_alt = min(min_permitted_alt, z.max_altitude_m)
            else:
                min_permitted_alt = min(min_permitted_alt, z.max_altitude_m)
        elif z.max_altitude_m == 0:
            has_red = True
            min_permitted_alt = 0
        elif exceeds:
            has_alt_conflict = True
            min_permitted_alt = min(min_permitted_alt, z.max_altitude_m)
        else:
            min_permitted_alt = min(min_permitted_alt, z.max_altitude_m)

        airspace_hits.append({
            "name": z.name,
            "zone_type": z.zone_type,
            "max_altitude_m": z.max_altitude_m,
            "exceeds_limit": exceeds,
            "rule_citation": z.rule_citation,
            "source": z.source,
            "source_url": z.source_url,
            "data_version": z.data_version,
            "last_verified_at": z.last_verified_at.isoformat() if z.last_verified_at else None,
            "is_authoritative": z.is_authoritative,
        })

    # Safe-Altitude Optimizer: find lowest-risk band within airspace limit, preferring sufficient data
    recommended_band = altitude_band
    if not has_red and not has_permission_required:
        best_score = (2, float("inf"))
        for candidate in ("30", "60", "90", "120", "0"):
            if int(candidate) > min_permitted_alt:
                continue
            cand_rf = rf_result if candidate == altitude_band else compute_route_risk(route_geojson, candidate)
            score = (0 if cand_rf.get("has_sufficient_data") else 1, cand_rf["overall_risk"])
            if score < best_score:
                best_score = score
                recommended_band = candidate

    overall_rf = rf_result["overall_risk"]
    has_sufficient_data = rf_result.get("has_sufficient_data", False)
    has_unverified_airspace = (
        not all_active_zones.exists()
        or all_active_zones.filter(
            Q(is_authoritative=False)
            | Q(last_verified_at__isnull=True)
            | Q(last_verified_at__lt=stale_cutoff)
        ).exists()
    )

    if has_red:
        verdict = "NO_GO"
        summary = (
            "Route intersects a prohibited Red No-Fly Zone. "
            "Permission from the Central Government is required before flight."
        )
    elif has_permission_required:
        verdict = "PERMISSION_REQUIRED"
        summary = (
            f"Route enters an Airport Yellow Zone (0 m AGL ceiling) at {altitude_band}m. "
            "Permission from the ATC authority is required before flight."
        )
    elif has_alt_conflict:
        verdict = "CAUTION"
        summary = (
            f"Airspace ceiling conflict at {altitude_band}m AGL (RF link-loss {round(overall_rf * 100)}%). "
            f"Recommended safer altitude: {recommended_band}m."
        )
    elif not has_sufficient_data:
        verdict = "INSUFFICIENT_DATA"
        summary = (
            f"Insufficient RF telemetry coverage at {altitude_band}m AGL "
            f"({round(rf_result.get('data_coverage', 0.0) * 100)}% corridor coverage). "
            "Cannot certify safe connectivity; conduct local signal check before flight."
        )
    elif overall_rf >= 0.2:
        verdict = "CAUTION"
        summary = (
            f"Elevated RF link-loss risk at {altitude_band}m ({round(overall_rf * 100)}%). "
            f"Recommended safer altitude: {recommended_band}m."
        )
    elif has_unverified_airspace:
        verdict = "UNVERIFIED_AIRSPACE"
        summary = (
            f"RF link-loss is acceptable ({round(overall_rf * 100)}%) at {altitude_band}m AGL, "
            "but airspace zones are derived/unverified or older than 30 days. Verify on DigitalSky before flight."
        )
    else:
        verdict = "GO"
        summary = (
            f"No active airspace conflicts and acceptable RF link-loss ({round(overall_rf * 100)}%) "
            f"at {altitude_band}m AGL."
        )

    return {
        "verdict": verdict,
        "summary": summary,
        "recommended_altitude_band": None if (has_red or has_permission_required) else recommended_band,
        "airspace_hits": airspace_hits,
        "airspace_authoritative": not has_unverified_airspace,
        "rf_risk": rf_result,
    }
