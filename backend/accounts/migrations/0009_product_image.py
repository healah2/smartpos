from django.db import migrations, models
import accounts.models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0008_sale_payment")]

    operations = [
        migrations.AddField(
            model_name="product",
            name="image",
            field=models.FileField(blank=True, upload_to=accounts.models.product_image_upload_path),
        ),
    ]
