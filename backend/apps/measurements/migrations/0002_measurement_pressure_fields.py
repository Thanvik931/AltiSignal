from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("measurements", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="measurement",
            name="raw_pressure_hpa",
            field=models.FloatField(
                blank=True,
                help_text="Raw TYPE_PRESSURE reading in hPa (plausible range 300–1100).",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="reference_pressure_hpa",
            field=models.FloatField(
                blank=True,
                help_text="Launch ground reference pressure in hPa (plausible range 300–1100).",
                null=True,
            ),
        ),
    ]
