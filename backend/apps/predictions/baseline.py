"""
3GPP TR 36.777 path-loss baseline model for drone link-loss estimation.
"""
import logging
import math

from django.conf import settings

from apps.cells.models import CellStat

logger = logging.getLogger(__name__)

_ALTITUDE_BAND_METERS = {
    "0": 0.0,
    "30": 30.0,
    "60": 60.0,
    "90": 90.0,
    "120": 120.0,
}

_ROOFTOP_HEIGHT_M = 20.0
_ALTITUDE_PENALTY_DB_PER_M = 0.6
_DEFAULT_TOWER_DISTANCE_M = 500.0


def _altitude_band_to_meters(altitude_band: str) -> float:
    """Convert an altitude band label to metres."""
    band_str = str(altitude_band).strip()
    if band_str in _ALTITUDE_BAND_METERS:
        return _ALTITUDE_BAND_METERS[band_str]
    try:
        return max(0.0, float(band_str))
    except (TypeError, ValueError):
        logger.warning("Unknown altitude_band '%s'; defaulting to 0.0m", altitude_band)
        return 0.0


def compute_baseline_path_loss(
    altitude_m: float,
    distance_m: float,
    frequency_ghz: float = 2.1,
) -> float:
    """
    Compute 3GPP TR 36.777 inspired aerial path loss in dB.

    PL = 28.0 + 22*log10(d_3d) + 20*log10(f) + altitude_correction
    where altitude_correction increases by 0.6 dB/m above average rooftop (20m)
    and is clamped at 0 for below-rooftop altitudes.
    """
    d_3d = max(1.0, math.sqrt(float(distance_m) ** 2 + float(altitude_m) ** 2))
    freq = max(0.1, float(frequency_ghz))
    altitude_correction = max(0.0, _ALTITUDE_PENALTY_DB_PER_M * (float(altitude_m) - _ROOFTOP_HEIGHT_M))
    return 28.0 + 22.0 * math.log10(d_3d) + 20.0 * math.log10(freq) + altitude_correction


def baseline_link_loss_probability(h3_index: str, altitude_band: str) -> float:
    """
    Estimate link-loss probability in [0, 1] for an (h3_index, altitude_band) cell.

    Combines the 3GPP path-loss sigmoid probability with empirical CellStat
    observations when available.
    """
    altitude_m = _altitude_band_to_meters(altitude_band)
    path_loss = compute_baseline_path_loss(
        altitude_m=altitude_m,
        distance_m=_DEFAULT_TOWER_DISTANCE_M,
    )

    rsrp_threshold = float(getattr(settings, "LINK_LOSS_RSRP_THRESHOLD", -110))
    # Convert negative RSRP threshold (dBm) to path-loss midpoint (dB) so the
    # sigmoid stays responsive across 0m-120m instead of saturating near 1.0.
    pl_threshold = abs(rsrp_threshold)
    exponent = max(-60.0, min(60.0, -(path_loss - pl_threshold) / 10.0))
    formula_prob = 1.0 / (1.0 + math.exp(exponent))

    try:
        cell_stat = CellStat.objects.filter(
            h3_index=h3_index,
            altitude_band=str(altitude_band),
        ).first()
    except Exception as exc:
        logger.debug("CellStat lookup skipped for (%s, %s): %s", h3_index, altitude_band, exc)
        cell_stat = None

    if cell_stat is not None and cell_stat.fraction_below_threshold is not None:
        confidence = (
            cell_stat.confidence
            if cell_stat.confidence is not None
            else min(1.0, (cell_stat.count or 0) / 100.0)
        )
        empirical_weight = max(0.2, min(0.5, float(confidence)))
        blended = (
            empirical_weight * float(cell_stat.fraction_below_threshold)
            + (1.0 - empirical_weight) * formula_prob
        )
        return float(max(0.0, min(1.0, blended)))

    return float(max(0.0, min(1.0, formula_prob)))
