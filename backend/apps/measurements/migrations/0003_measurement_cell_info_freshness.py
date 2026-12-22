# Generated manually for Phase 2 cell-info freshness metadata

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("measurements", "0002_measurement_pressure_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="measurement",
            name="cell_info_timestamp",
            field=models.BigIntegerField(
                blank=True,
                help_text="CellInfo hardware timestamp in milliseconds since boot (timestampMillis on API 30+, timeStamp/1e6 on older APIs).",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="is_registered",
            field=models.BooleanField(
                blank=True,
                help_text="Whether the chosen cell was marked registered (CellInfo.isRegistered).",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="was_refreshed",
            field=models.BooleanField(
                blank=True,
                help_text="True only when API 29+ requestCellInfoUpdate() callback supplied a fresh snapshot.",
                null=True,
            ),
        ),
    ]
