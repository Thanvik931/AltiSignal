from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0002_contributor_phone_number"),
    ]

    operations = [
        migrations.AddField(
            model_name="contributor",
            name="privacy_accepted",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="contributor",
            name="privacy_accepted_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name="contributor",
            name="role",
            field=models.CharField(
                choices=[("contributor", "Contributor"), ("admin", "Admin")],
                default="contributor",
                max_length=20,
            ),
        ),
    ]
