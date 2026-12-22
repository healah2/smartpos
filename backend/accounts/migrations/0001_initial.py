import accounts.models
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="CompanyProfile",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("name", models.CharField(max_length=200)),
                (
                    "logo",
                    models.FileField(
                        blank=True,
                        upload_to=accounts.models.company_logo_upload_path,
                    ),
                ),
                ("phone", models.CharField(max_length=40)),
                ("address", models.TextField()),
                ("email", models.EmailField(max_length=254)),
                ("tax_registration_number", models.CharField(max_length=100)),
                (
                    "business_type",
                    models.CharField(
                        choices=[
                            ("RETAIL", "Retail"),
                            ("WHOLESALE", "Wholesale"),
                            ("BOTH", "Both"),
                        ],
                        max_length=20,
                    ),
                ),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "verbose_name": "company profile",
                "verbose_name_plural": "company profile",
            },
        ),
    ]
