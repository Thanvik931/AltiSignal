from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("cells", "0004_dronesession"),
    ]

    operations = [
        migrations.AddField(
            model_name="airspacezone",
            name="data_version",
            field=models.CharField(default="2026.1", max_length=40),
        ),
        migrations.AddField(
            model_name="airspacezone",
            name="is_authoritative",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="airspacezone",
            name="last_verified_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="airspacezone",
            name="source",
            field=models.CharField(
                default="AltiSignal Derived (DGCA Drone Rules 2021)",
                max_length=120,
            ),
        ),
        migrations.AddField(
            model_name="airspacezone",
            name="source_url",
            field=models.CharField(
                default="https://digitalsky.dgca.gov.in/home",
                max_length=300,
            ),
        ),
        migrations.AddField(
            model_name="airspacezone",
            name="valid_until",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
