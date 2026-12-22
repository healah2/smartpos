from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("accounts", "0012_remove_profile_tax_settings")]

    operations = [
        migrations.RemoveField(model_name="sale", name="prices_tax_inclusive"),
    ]
