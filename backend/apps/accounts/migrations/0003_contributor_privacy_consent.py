from django.db import migrations, models
from django.db.models import Q
from django.db.models.functions import Lower


def deduplicate_contributor_emails(apps, schema_editor):
    Contributor = apps.get_model("accounts", "Contributor")
    seen = set()
    for user in Contributor.objects.exclude(email="").order_by("id"):
        norm = user.email.strip().lower()
        if norm in seen:
            user.email = f"dup_{user.id}_{norm}"
            user.save(update_fields=["email"])
        else:
            seen.add(norm)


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
        migrations.AddField(
            model_name="contributor",
            name="privacy_policy_version",
            field=models.CharField(default="2026-12", max_length=20),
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
        migrations.RunPython(deduplicate_contributor_emails, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="contributor",
            constraint=models.UniqueConstraint(
                Lower("email"),
                condition=~Q(email=""),
                name="uniq_contributor_email_ci",
            ),
        ),
    ]
