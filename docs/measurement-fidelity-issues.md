# Measurement Fidelity Follow-Up Issues

## Issue 1 (Phase 1): Add management command wrapper for barometric altitude recomputation
- **Labels:** `enhancement`, `backend`, `good first issue`
- **Problem Statement:** `recompute_altitudes_from_pressure()` exists in `backend/apps/measurements/pressure_utils.py`, but operators currently have to invoke it from `manage.py shell`.
- **Acceptance Criteria:**
  - Add `python manage.py recompute_altitudes` accepting `--reference-hpa`, `--clamp-non-negative`, and `--apply` (defaulting to `--dry-run`).
  - Skip rows missing either `raw_pressure_hpa` or reference pressure and print `processed / updated / skipped` counts.
  - Add a unit test covering dry-run vs `--apply`.
- **Good First Issue Suggestion:** Great starter task — the core `recompute_altitudes_from_pressure()` helper and tests already exist, so only a thin Django `BaseCommand` wrapper is needed.

---

## Issue 2 (Phase 2): Surface cell-info freshness & OEM throttling diagnostics in Android UI
- **Labels:** `enhancement`, `android`, `good first issue`
- **Problem Statement:** `TelephonyCollector.stats()` tracks `refreshedCount`, `fallbackCount`, and `identicalConsecutiveCount`, but these counts are only emitted to Logcat every 30 samples.
- **Acceptance Criteria:**
  - Expose `CollectionStats` from `RecordingService` into `DashboardScreen` as a compact debug/status line (counts only, no PII).
  - Verify on a physical Android 10+ device that `refreshedCount` increments during 1 Hz walks and `fallbackCount` handles OEM throttling without stretching the 1 Hz loop.
- **Good First Issue Suggestion:** Self-contained UI wiring task on top of the existing `CollectionStats` state.

---

## Issue 3 (Phase 3): Evaluate LTE anchor vs. NR secondary signal in H3 aggregation & XGBoost
- **Labels:** `ml`, `research`, `needs-real-data`
- **Problem Statement:** In 5G NSA mode, `Measurement` now stores both the LTE anchor (`rsrp`, `rsrq`, `sinr`) and NR secondary (`nr_rsrp`, `nr_rsrq`, `nr_sinr`), while H3 `CellStat` aggregation and XGBoost features still use only the primary LTE anchor.
- **Acceptance Criteria:**
  - Collect real-world multi-altitude NSA flight telemetry across LTE anchor + NR n78 secondary cells.
  - Compare link-loss prediction calibration (Brier score) and spatial cross-validation AUC using LTE-only, NR-only, and joint anchor+NR features.
  - Document findings before modifying `cells/tasks.py` or `predictions/features.py`.
