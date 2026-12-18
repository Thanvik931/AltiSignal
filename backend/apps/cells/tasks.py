"""
Celery tasks for H3 aggregation.
FR-7, FR-8: Aggregate measurements into CellStat after each batch upload.
"""
from celery import shared_task
from django.db import transaction
from django.contrib.gis.geos import Point
import math
import numpy as np
import logging
from apps.cells.h3_utils import cell_to_latlng

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def trigger_aggregation(self, h3_indices: list, altitude_bands: list):
    """
    Triggered after a measurement batch upload.
    Recomputes CellStat for affected (h3_index, altitude_band) pairs.
    """
    try:
        from apps.measurements.models import Measurement
        from apps.cells.models import CellStat
        from django.conf import settings

        threshold = getattr(settings, "LINK_LOSS_RSRP_THRESHOLD", -110)

        existing_pairs = (
            Measurement.objects.filter(
                h3_index__in=h3_indices,
                altitude_band__in=altitude_bands,
                is_flagged=False,
            )
            .order_by()
            .values_list("h3_index", "altitude_band")
            .distinct()
        )
        for h3_idx, band in existing_pairs:
            _aggregate_cell(h3_idx, band, threshold, Measurement, CellStat)

        logger.info(
            "Aggregation complete: %d active (cell, band) pairs",
            len(existing_pairs),
        )
    except Exception as exc:
        logger.exception("Aggregation task failed: %s", exc)
        raise self.retry(exc=exc)


def _aggregate_cell(h3_idx, altitude_band, threshold, Measurement, CellStat):
    """Compute reputation-weighted aggregated stats for one (H3, altitude_band) pair."""
    readings = Measurement.objects.filter(
        h3_index=h3_idx,
        altitude_band=altitude_band,
        is_flagged=False,
        contributor__is_flagged=False,
        contributor__reputation_weight__gt=0.0,
    ).values_list("rsrp", "rsrq", "sinr", "contributor__reputation_weight")

    rsrp_pairs = [
        (r[0], float(r[3] or 1.0))
        for r in readings
        if r[0] is not None and math.isfinite(r[0])
    ]
    rsrq_vals = [r[1] for r in readings if r[1] is not None and math.isfinite(r[1])]
    sinr_vals = [r[2] for r in readings if r[2] is not None and math.isfinite(r[2])]

    if not rsrp_pairs:
        CellStat.objects.filter(h3_index=h3_idx, altitude_band=altitude_band).delete()
        return

    rsrp_vals = [p[0] for p in rsrp_pairs]
    weights = np.array([p[1] for p in rsrp_pairs], dtype=float)
    n = len(rsrp_vals)
    arr = np.array(rsrp_vals, dtype=float)
    weighted_mean = float(np.average(arr, weights=weights))
    fraction_below = float(np.average((arr < threshold).astype(float), weights=weights))
    # Confidence: saturates at 1.0 around 100 weighted readings
    confidence = float(min(1.0, float(np.sum(weights)) / 100.0))

    # H3 centroid
    lat, lon = cell_to_latlng(h3_idx)
    centroid = Point(lon, lat, srid=4326)

    with transaction.atomic():
        CellStat.objects.update_or_create(
            h3_index=h3_idx,
            altitude_band=altitude_band,
            defaults={
                "centroid": centroid,
                "count": n,
                "mean_rsrp": weighted_mean,
                "p10_rsrp": float(np.percentile(arr, 10)),
                "p50_rsrp": float(np.percentile(arr, 50)),
                "variance_rsrp": float(np.var(arr)),
                "mean_rsrq": float(np.mean(rsrq_vals)) if rsrq_vals else None,
                "mean_sinr": float(np.mean(sinr_vals)) if sinr_vals else None,
                "fraction_below_threshold": fraction_below,
                "confidence": confidence,
            },
        )
