"""
Management command: train the XGBoost link-loss prediction model.

Usage: python manage.py train_model
"""
import logging

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.cells.models import ModelRun
from apps.predictions.trainer import train_model

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Train the XGBoost link-loss prediction model and activate it."

    def handle(self, *args, **options):
        self.stdout.write("Starting link-loss model training...")
        result = train_model()
        status = result.get("status")

        if status == "trained":
            version = result["version"]
            with transaction.atomic():
                ModelRun.objects.exclude(version=version).update(is_active=False)
                ModelRun.objects.filter(version=version).update(is_active=True)

            self.stdout.write(
                self.style.SUCCESS(
                    f"Trained and activated model v{version}: "
                    f"samples={result['n_samples']}, "
                    f"auc={result['auc']:.4f}, "
                    f"baseline_auc={result['baseline_auc']:.4f}, "
                    f"improvement={result['improvement_pct']:+.2f}%"
                )
            )
            return

        if status == "insufficient_data":
            self.stdout.write(
                self.style.WARNING(
                    f"Training skipped: insufficient data ({result.get('n_samples', 0)} samples; "
                    "minimum 50 CellStat rows with count >= 5 required)."
                )
            )
            return

        self.stdout.write(
            self.style.ERROR(f"Model training did not complete (status={status}).")
        )
