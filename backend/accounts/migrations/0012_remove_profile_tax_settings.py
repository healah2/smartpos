from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("accounts", "0011_pos_tax_settings")]

    operations = [
        migrations.RemoveField(model_name="companyprofile", name="tax_rate"),
        migrations.RemoveField(model_name="companyprofile", name="prices_tax_inclusive"),
    ]
