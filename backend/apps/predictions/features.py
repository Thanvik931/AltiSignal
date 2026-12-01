"""
Feature engineering for H3 cell link-loss prediction.
"""
from functools import lru_cache
import logging

import pandas as pd
from django.conf import settings

from apps.cells.h3_utils import cell_to_latlng
from apps.cells.models import CellStat

try:
    import osmnx as ox
except ImportError:
    ox = None

logger = logging.getLogger(__name__)

ALTITUDE_BAND_MAP = {
    "0": 0,
    "30": 30,
    "60": 60,
    "90": 90,
    "120": 120,
}

DEFAULT_BUILDING_HEIGHT_M = 15.0
DEFAULT_TOWER_DISTANCE_M = 500.0

FEATURE_COLUMNS = [
    "mean_rsrp",
    "p10_rsrp",
    "p50_rsrp",
    "variance_rsrp",
    "mean_rsrq",
    "mean_sinr",
    "sample_count",
    "altitude_meters",
    "fraction_below_threshold",
    "h3_resolution",
    "lat",
    "lon",
    "building_height_estimate",
    "distance_to_nearest_tower",
]


@lru_cache(maxsize=512)
def _estimate_building_height_cached(lat_rounded: float, lon_rounded: float) -> float:
    """Query OSMnx for nearby building heights, falling back to 15.0m."""
    if ox is None:
        return DEFAULT_BUILDING_HEIGHT_M

    try:
        gdf = ox.features_from_point(
            (lat_rounded, lon_rounded),
            tags={"building": True},
            dist=150,
        )
        if gdf is None or gdf.empty:
            return DEFAULT_BUILDING_HEIGHT_M

        heights = []
        if "height" in gdf.columns:
            for val in gdf["height"].dropna():
                try:
                    heights.append(float(str(val).replace("m", "").strip()))
                except ValueError:
                    continue

        if not heights and "building:levels" in gdf.columns:
            for val in gdf["building:levels"].dropna():
                try:
                    heights.append(float(val) * 3.0)
                except ValueError:
                    continue

        if heights:
            return float(sum(heights) / len(heights))
    except Exception as exc:
        logger.debug("OSMnx building height lookup failed at (%s, %s): %s", lat_rounded, lon_rounded, exc)

    return DEFAULT_BUILDING_HEIGHT_M


def _get_building_height_estimate(lat: float, lon: float) -> float:
    return _estimate_building_height_cached(round(float(lat), 3), round(float(lon), 3))


def extract_cell_features(h3_index: str, altitude_band: str) -> dict | None:
    """
    Extract feature dictionary for a single (h3_index, altitude_band) cell.
    Returns None if no matching CellStat exists.
    """
    band_str = str(altitude_band)
    cell_stat = CellStat.objects.filter(
        h3_index=h3_index,
        altitude_band=band_str,
    ).first()

    if cell_stat is None:
        return None

    if cell_stat.centroid is not None:
        lon = float(cell_stat.centroid.x)
        lat = float(cell_stat.centroid.y)
    else:
        try:
            lat, lon = cell_to_latlng(h3_index)
        except Exception as exc:
            logger.warning("Failed centroid fallback for H3 '%s': %s", h3_index, exc)
            lat, lon = 0.0, 0.0

    mean_rsrp = float(cell_stat.mean_rsrp) if cell_stat.mean_rsrp is not None else -100.0
    p10_rsrp = float(cell_stat.p10_rsrp) if cell_stat.p10_rsrp is not None else mean_rsrp
    p50_rsrp = float(cell_stat.p50_rsrp) if cell_stat.p50_rsrp is not None else mean_rsrp
    variance_rsrp = float(cell_stat.variance_rsrp) if cell_stat.variance_rsrp is not None else 0.0
    mean_rsrq = float(cell_stat.mean_rsrq) if cell_stat.mean_rsrq is not None else -10.0
    mean_sinr = float(cell_stat.mean_sinr) if cell_stat.mean_sinr is not None else 0.0
    fraction_below = (
        float(cell_stat.fraction_below_threshold)
        if cell_stat.fraction_below_threshold is not None
        else 0.0
    )

    altitude_meters = ALTITUDE_BAND_MAP.get(band_str)
    if altitude_meters is None:
        try:
            altitude_meters = int(float(band_str))
        except (TypeError, ValueError):
            altitude_meters = 0

    h3_resolution = int(getattr(settings, "H3_RESOLUTION", 8))

    return {
        "mean_rsrp": mean_rsrp,
        "p10_rsrp": p10_rsrp,
        "p50_rsrp": p50_rsrp,
        "variance_rsrp": variance_rsrp,
        "mean_rsrq": mean_rsrq,
        "mean_sinr": mean_sinr,
        "sample_count": int(cell_stat.count),
        "altitude_meters": int(altitude_meters),
        "fraction_below_threshold": fraction_below,
        "h3_resolution": h3_resolution,
        "lat": float(lat),
        "lon": float(lon),
        "building_height_estimate": _get_building_height_estimate(lat, lon),
        "distance_to_nearest_tower": DEFAULT_TOWER_DISTANCE_M,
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
