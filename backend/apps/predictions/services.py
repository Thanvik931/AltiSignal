"""
Route risk computation service.
Uses the active trained XGBoost model when available, falling back to CellStat baseline.
"""
import logging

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
        mean_rsrps = [c.mean_rsrp for c in cell_stats if c.mean_rsrp is not None]
        prob = float(sum(fractions) / len(fractions)) if fractions else 0.0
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

    mean_rsrps = [row["mean_rsrp"] for row in feature_rows if row.get("mean_rsrp") is not None]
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

        # Sample H3 cells along this segment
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

    # Overall risk = max segment risk
    known_probs = [s["link_loss_probability"] for s in segments if s["risk_level"] != "UNKNOWN"]
    overall = max(known_probs) if known_probs else 0.0

    worst_idx = None
    if segments:
        worst_idx = max(range(len(segments)), key=lambda idx: segments[idx]["link_loss_probability"])

    return {
        "altitude_band": altitude_band,
        "overall_risk": round(overall, 4),
        "worst_segment_index": worst_idx,
        "segments": segments,
        "model_version": model_version,
        "advisory": (
            "AltiSignal results are advisory only. "
            "Always comply with local regulations and perform independent safety checks."
        ),
    }
