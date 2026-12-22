"""
Utilities for recomputing barometric altitude from stored raw pressure (hPa)
and a launch reference pressure (hPa). Never invoked automatically.
"""
from django.db import transaction

from .models import Measurement, classify_altitude_band


def barometric_altitude_m(
    raw_pressure_hpa: float,
    reference_pressure_hpa: float,
    clamp_non_negative: bool = False,
) -> float:
    """
    Compute relative altitude in metres using the standard barometric formula
    (matching Android SensorManager.getAltitude). Negative altitudes are
    preserved unless `clamp_non_negative=True`.
    """
    altitude = 44330.0 * (1.0 - (raw_pressure_hpa / reference_pressure_hpa) ** (1.0 / 5.255))
    if clamp_non_negative:
        return max(0.0, altitude)
    return altitude


def recompute_altitudes_from_pressure(
    queryset=None,
    reference_pressure_hpa: float | None = None,
    clamp_non_negative: bool = False,
    dry_run: bool = True,
) -> dict:
    """
    Recompute `altitude` (and `altitude_band`) for Measurement rows that have
    `raw_pressure_hpa` and a reference pressure (`reference_pressure_hpa` arg
    or `row.reference_pressure_hpa`). Rows missing either value are skipped.
    """
    qs = queryset if queryset is not None else Measurement.objects.all()
    processed = 0
    updated = 0
    skipped = 0
    to_update = []

    for row in qs.iterator(chunk_size=500):
        processed += 1
        ref = reference_pressure_hpa if reference_pressure_hpa is not None else row.reference_pressure_hpa
        if row.raw_pressure_hpa is None or ref is None:
            skipped += 1
            continue
        new_alt = barometric_altitude_m(
            row.raw_pressure_hpa,
            ref,
            clamp_non_negative=clamp_non_negative,
        )
        row.altitude = new_alt
        row.altitude_band = classify_altitude_band(new_alt)
        to_update.append(row)
        updated += 1

    if not dry_run and to_update:
        with transaction.atomic():
            Measurement.objects.bulk_update(to_update, ["altitude", "altitude_band"], batch_size=500)

    return {
        "processed": processed,
        "updated": updated,
        "skipped": skipped,
        "dry_run": dry_run,
    }
