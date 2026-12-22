from django.db import migrations, models
from django.db.models import F


def copy_sale_total_to_subtotal(apps, schema_editor):
    Sale = apps.get_model("accounts", "Sale")
    Sale.objects.using(schema_editor.connection.alias).update(subtotal=F("total"))


class Migration(migrations.Migration):
    dependencies = [("accounts", "0010_unique_product_batch")]

    operations = [
        migrations.AddField(
            model_name="companyprofile",
            name="tax_rate",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=5),
        ),
        migrations.AddField(
            model_name="companyprofile",
            name="prices_tax_inclusive",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="sale",
            name="subtotal",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=14),
            preserve_default=False,
        ),
        migrations.RunPython(copy_sale_total_to_subtotal, migrations.RunPython.noop),
        migrations.AddField(
            model_name="sale",
            name="tax_total",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=14),
        ),
        migrations.AddField(
            model_name="sale",
            name="tax_rate",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=5),
        ),
        migrations.AddField(
            model_name="sale",
            name="prices_tax_inclusive",
            field=models.BooleanField(default=False),
        ),
    ]
