# Generated manually for Phase 3 5G NSA secondary carrier fields

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("measurements", "0003_measurement_cell_info_freshness"),
    ]

    operations = [
        migrations.AddField(
            model_name="measurement",
            name="connection_mode",
            field=models.CharField(
                blank=True,
                choices=[("LTE", "LTE"), ("NSA", "NSA"), ("SA", "SA"), ("unknown", "unknown")],
                help_text="Detected radio mode: LTE, NSA, SA, or unknown.",
                max_length=16,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="nr_band",
            field=models.CharField(
                blank=True,
                help_text="NR band e.g. 'n78' (NSA/SA).",
                max_length=20,
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="nr_pci",
            field=models.IntegerField(
                blank=True,
                help_text="NR Physical Cell ID (NSA/SA).",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="nr_rsrp",
            field=models.FloatField(
                blank=True,
                help_text="Secondary NR SS-RSRP in dBm (NSA/SA).",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="nr_rsrq",
            field=models.FloatField(
                blank=True,
                help_text="Secondary NR SS-RSRQ in dB (NSA/SA).",
                null=True,
            ),
        ),
        migrations.AddField(
            model_name="measurement",
            name="nr_sinr",
            field=models.FloatField(
                blank=True,
                help_text="Secondary NR SS-SINR in dB (NSA/SA).",
                null=True,
            ),
        ),
    ]
