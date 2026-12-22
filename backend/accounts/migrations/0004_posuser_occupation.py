from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0003_category_product"),
    ]

    operations = [
        migrations.AddField(
            model_name="posuser",
            name="occupation",
            field=models.CharField(
                choices=[
                    ("STOCKKEEPER", "Stockkeeper"),
                    ("MANAGER", "Manager"),
                    ("CASHIER", "Cashier"),
                ],
                default="STOCKKEEPER",
                max_length=20,
            ),
        ),
    ]
