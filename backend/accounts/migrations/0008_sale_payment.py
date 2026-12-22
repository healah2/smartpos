from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0007_sale")]

    operations = [
        migrations.AddField(
            model_name="sale",
            name="payment_method",
            field=models.CharField(
                choices=[("CASH", "Cash"), ("MPESA", "M-Pesa"), ("CARD", "Card payment"), ("PAYPAL", "PayPal")],
                default="CASH",
                max_length=10,
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="sale",
            name="amount_paid",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=14),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="sale",
            name="change_due",
            field=models.DecimalField(decimal_places=2, default=0, max_digits=14),
        ),
    ]
