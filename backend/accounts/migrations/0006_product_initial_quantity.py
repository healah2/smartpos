from django.db import migrations, models


def copy_quantity_to_initial_quantity(apps, schema_editor):
    Product = apps.get_model("accounts", "Product")
    database = schema_editor.connection.alias
    Product.objects.using(database).update(initial_quantity=models.F("quantity"))


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0005_posuser_store"),
    ]

    operations = [
        migrations.AddField(
            model_name="product",
            name="initial_quantity",
            field=models.PositiveIntegerField(default=0),
            preserve_default=False,
        ),
        migrations.RunPython(
            copy_quantity_to_initial_quantity,
            migrations.RunPython.noop,
        ),
    ]
