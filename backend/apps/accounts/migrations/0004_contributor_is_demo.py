from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0003_contributor_privacy_consent"),
    ]

    operations = [
        migrations.AddField(
            model_name="contributor",
            name="is_demo",
            field=models.BooleanField(default=False),
        ),
    ]
