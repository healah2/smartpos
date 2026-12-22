import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0004_posuser_occupation"),
    ]

    operations = [
        migrations.AddField(
            model_name="posuser",
            name="store",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="users",
                to="accounts.storebranch",
            ),
        ),
    ]
