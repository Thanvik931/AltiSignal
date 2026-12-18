"""
Feature engineering for H3 cell link-loss prediction.
"""
import logging

import h3
import pandas as pd

from apps.cells.h3_utils import cell_to_latlng
from apps.cells.models import CellStat

logger = logging.getLogger(__name__)

ALTITUDE_BAND_MAP = {
    "0": 0,
    "30": 30,
    "60": 60,
    "90": 90,
    "120": 120,
}

FEATURE_COLUMNS = [
    "altitude_meters",
    "lat",
    "lon",
    "neighbor_mean_rsrp",
]


def _get_neighbor_mean_rsrp(h3_index: str, altitude_band: str) -> float:
    """Spatial context from adjacent H3 k-ring=1 cells, excluding the target cell itself."""
    try:
        neighbors = [n for n in h3.grid_disk(h3_index, 1) if n != h3_index]
        vals = list(
            CellStat.objects.filter(
                h3_index__in=neighbors,
                altitude_band=altitude_band,
                mean_rsrp__isnull=False,
            ).values_list("mean_rsrp", flat=True)
        )
        if vals:
            return float(sum(vals) / len(vals))
    except Exception:
        pass
    return -95.0


def extract_cell_features(
    h3_index: str,
    altitude_band: str,
    allow_unseen: bool = False,
) -> dict | None:
    """
    Extract non-leaky spatial/environmental feature dictionary for a single
    (h3_index, altitude_band) cell.
    Returns None if no matching CellStat exists unless allow_unseen=True.
    """
    band_str = str(altitude_band)
    cell_stat = CellStat.objects.filter(
        h3_index=h3_index,
        altitude_band=band_str,
    ).first()

    if cell_stat is None and not allow_unseen:
        return None

    if cell_stat is not None and cell_stat.centroid is not None:
        lon = float(cell_stat.centroid.x)
        lat = float(cell_stat.centroid.y)
    else:
        try:
            lat, lon = cell_to_latlng(h3_index)
        except Exception as exc:
            logger.warning("Failed centroid fallback for H3 '%s': %s", h3_index, exc)
            lat, lon = 0.0, 0.0

    altitude_meters = ALTITUDE_BAND_MAP.get(band_str)
    if altitude_meters is None:
        try:
            altitude_meters = int(float(band_str))
        except (TypeError, ValueError):
            altitude_meters = 0

    return {
        "altitude_meters": int(altitude_meters),
        "lat": float(lat),
        "lon": float(lon),
        "neighbor_mean_rsrp": _get_neighbor_mean_rsrp(h3_index, band_str),
    }


def build_training_dataset() -> pd.DataFrame:
    """
    Build the supervised training DataFrame from CellStat records with count >= 5.
    Target label `link_loss` is 1 when fraction_below_threshold > 0.5 else 0.
    """
    queryset = CellStat.objects.filter(count__gte=5).order_by("id")
    rows = []
    cell_keys = []
    skipped_missing_target = 0

    for h3_index, altitude_band, fraction_below in queryset.values_list(
        "h3_index", "altitude_band", "fraction_below_threshold"
    ):
        if fraction_below is None:
            skipped_missing_target += 1
            continue

        feats = extract_cell_features(h3_index, altitude_band)
        if feats is None:
            continue

        feats["link_loss"] = 1 if float(fraction_below) > 0.5 else 0
        rows.append(feats)
        cell_keys.append((h3_index, altitude_band))

    if skipped_missing_target:
        logger.warning(
            "Skipped %d CellStat rows with missing fraction_below_threshold",
            skipped_missing_target,
        )

    df = pd.DataFrame(rows, columns=FEATURE_COLUMNS + ["link_loss"])
    df.attrs["cell_keys"] = cell_keys

    if df.empty:
        logger.info("Built training dataset: 0 samples (no eligible CellStat rows with count >= 5)")
    else:
        pos_count = int(df["link_loss"].sum())
        neg_count = len(df) - pos_count
        logger.info(
            "Built training dataset: %d samples (link_loss=1: %d, link_loss=0: %d)",
            len(df),
            pos_count,
            neg_count,
        )

    return df
