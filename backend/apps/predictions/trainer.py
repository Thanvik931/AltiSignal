"""
XGBoost training and loading pipeline for link-loss prediction.
"""
from __future__ import annotations

import logging
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupShuffleSplit, train_test_split

from apps.cells.h3_utils import latlng_to_cell
from apps.cells.models import ModelRun
from apps.predictions.baseline import baseline_link_loss_probability
from apps.predictions.features import build_training_dataset

try:
    import xgboost as xgb
    from xgboost import XGBClassifier
    XGBOOST_AVAILABLE = True
except ImportError:
    xgb = None
    XGBClassifier = None
    XGBOOST_AVAILABLE = False

logger = logging.getLogger(__name__)

MIN_TRAINING_SAMPLES = 50
_MODEL_CACHE: dict[str, object] = {"version": None, "path": None, "booster": None}


def _safe_roc_auc(y_true, y_score) -> float:
    """Compute ROC AUC, returning 0.5 if fewer than two classes are present."""
    unique_classes = set(int(val) for val in y_true)
    if len(unique_classes) < 2:
        logger.warning("Only one class (%s) in evaluation split; ROC AUC defaults to 0.5.", unique_classes)
        return 0.5
    return float(roc_auc_score(y_true, y_score))


def _next_model_version() -> str:
    """Generate a unique sequential version string for ModelRun."""
    existing = set(ModelRun.objects.values_list("version", flat=True))
    idx = ModelRun.objects.count() + 1
    while str(idx) in existing:
        idx += 1
    return str(idx)


def train_model() -> dict:
    """
    Train an XGBoost binary classifier on aggregated CellStat features.
    Saves the model artifact, evaluates against the 3GPP baseline, and records a ModelRun.
    """
    if not XGBOOST_AVAILABLE:
        logger.error("Cannot train model: xgboost is not installed.")
        return {"status": "xgboost_unavailable", "n_samples": 0}

    df = build_training_dataset()
    n_samples = len(df)
    if n_samples < MIN_TRAINING_SAMPLES:
        logger.warning(
            "Insufficient training data: %d samples (minimum %d required).",
            n_samples,
            MIN_TRAINING_SAMPLES,
        )
        return {"status": "insufficient_data", "n_samples": n_samples}

    feature_cols = [col for col in df.columns if col != "link_loss"]
    X = df[feature_cols]
    y = df["link_loss"].astype(int)

    cell_keys = df.attrs.get("cell_keys") or []
    groups = [k[0] for k in cell_keys] if len(cell_keys) == len(df) else []
    unique_groups = len(set(groups))
    if unique_groups >= 5:
        gss = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
        train_idx, test_idx = next(gss.split(X, y, groups=groups))
        X_train, X_test = X.iloc[train_idx], X.iloc[test_idx]
        y_train, y_test = y.iloc[train_idx], y.iloc[test_idx]
    else:
        stratify_target = y if (y.nunique() >= 2 and y.value_counts().min() >= 2) else None
        X_train, X_test, y_train, y_test = train_test_split(
            X,
            y,
            test_size=0.2,
            random_state=42,
            stratify=stratify_target,
        )

    if y_train.nunique() < 2:
        logger.warning("Training split has only one class; cannot train binary classifier.")
        return {"status": "insufficient_class_variety", "n_samples": n_samples}

    n_pos = int((y_train == 1).sum())
    n_neg = int((y_train == 0).sum())
    scale_pos_weight = float(n_neg / n_pos) if (n_pos > 0 and n_neg > 0) else 1.0

    hyperparameters = {
        "n_estimators": 200,
        "max_depth": 6,
        "learning_rate": 0.1,
        "min_child_weight": 5,
        "scale_pos_weight": round(scale_pos_weight, 4),
        "eval_metric": "auc",
    }

    model = XGBClassifier(
        n_estimators=200,
        max_depth=6,
        learning_rate=0.1,
        min_child_weight=5,
        scale_pos_weight=scale_pos_weight,
        eval_metric="auc",
        random_state=42,
    )
    model.fit(X_train, y_train)

    y_pred_proba = model.predict_proba(X_test)[:, 1]
    auc = _safe_roc_auc(y_test, y_pred_proba)

    cell_keys = df.attrs.get("cell_keys")
    resolution = int(getattr(settings, "H3_RESOLUTION", 8))
    baseline_probs = []
    for idx, row in X_test.iterrows():
        try:
            pos_idx = int(idx)
        except (TypeError, ValueError):
            pos_idx = -1
        if cell_keys is not None and 0 <= pos_idx < len(cell_keys):
            h3_index, altitude_band = cell_keys[pos_idx]
        else:
            h3_index = latlng_to_cell(float(row["lat"]), float(row["lon"]), resolution)
            altitude_band = str(int(round(float(row["altitude_meters"]))))
        baseline_probs.append(baseline_link_loss_probability(h3_index, altitude_band))

    baseline_auc = _safe_roc_auc(y_test, baseline_probs)
    improvement_pct = (
        round(((auc - baseline_auc) / baseline_auc) * 100.0, 2)
        if baseline_auc > 0
        else 0.0
    )

    version = _next_model_version()
    models_dir = Path(settings.BASE_DIR) / "ml_models"
    models_dir.mkdir(parents=True, exist_ok=True)
    model_path = models_dir / f"xgb_link_loss_v{version}.json"
    model.save_model(str(model_path))

    should_activate = auc >= baseline_auc or not ModelRun.objects.filter(is_active=True).exists()
    with transaction.atomic():
        if should_activate:
            ModelRun.objects.filter(is_active=True).update(is_active=False)
        ModelRun.objects.create(
            version=version,
            training_date=timezone.now(),
            auc_score=round(auc, 4),
            baseline_auc=round(baseline_auc, 4),
            n_training_samples=len(X_train),
            feature_list=list(feature_cols),
            hyperparameters=hyperparameters,
            model_path=str(model_path),
            is_active=should_activate,
            notes=(
                f"Total dataset samples: {n_samples}; test split: {len(X_test)}; "
                f"improvement: {improvement_pct:.2f}%"
            ),
        )

    logger.info(
        "Trained model v%s on %d samples (AUC=%.4f, baseline_AUC=%.4f, improvement=%.2f%%)",
        version,
        n_samples,
        auc,
        baseline_auc,
        improvement_pct,
    )

    return {
        "version": version,
        "auc": round(auc, 4),
        "baseline_auc": round(baseline_auc, 4),
        "n_samples": n_samples,
        "improvement_pct": improvement_pct,
        "status": "trained",
    }


def load_active_model() -> tuple[xgb.Booster | None, str]:
    """
    Load the currently active XGBoost Booster from ModelRun metadata.
    Returns (None, "baseline_v1") if no active model is available.
    """
    if not XGBOOST_AVAILABLE:
        logger.warning("xgboost is not installed; falling back to baseline_v1.")
        return None, "baseline_v1"

    try:
        model_run = ModelRun.objects.filter(is_active=True).order_by("-training_date").first()
    except Exception as exc:
        logger.warning("Failed to query active ModelRun: %s", exc)
        return None, "baseline_v1"

    if model_run is None:
        return None, "baseline_v1"

    candidate_paths = []
    if model_run.model_path:
        candidate_paths.append(Path(model_run.model_path))
    candidate_paths.append(
        Path(settings.BASE_DIR) / "ml_models" / f"xgb_link_loss_v{model_run.version}.json"
    )

    resolved_path = next((path for path in candidate_paths if path.is_file()), None)
    if resolved_path is None:
        logger.warning(
            "Model file missing for active ModelRun v%s; falling back to baseline_v1.",
            model_run.version,
        )
        return None, "baseline_v1"

    resolved_str = str(resolved_path)
    if (
        _MODEL_CACHE["booster"] is not None
        and _MODEL_CACHE["version"] == model_run.version
        and _MODEL_CACHE["path"] == resolved_str
    ):
        return _MODEL_CACHE["booster"], model_run.version

    try:
        booster = xgb.Booster()
        booster.load_model(resolved_str)
        _MODEL_CACHE["version"] = model_run.version
        _MODEL_CACHE["path"] = resolved_str
        _MODEL_CACHE["booster"] = booster
        return booster, model_run.version
    except Exception as exc:
        logger.exception("Failed to load XGBoost model from '%s': %s", resolved_path, exc)
        return None, "baseline_v1"
