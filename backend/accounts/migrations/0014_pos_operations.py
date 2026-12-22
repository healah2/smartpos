import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0013_remove_sale_tax_inclusive_flag")]

    operations = [
        migrations.CreateModel(
            name="CashierShift",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("cashier_key", models.CharField(max_length=100)),
                ("cashier_name", models.CharField(max_length=200)),
                ("opening_cash", models.DecimalField(decimal_places=2, max_digits=14)),
                ("closing_cash", models.DecimalField(blank=True, decimal_places=2, max_digits=14, null=True)),
                ("expected_cash", models.DecimalField(blank=True, decimal_places=2, max_digits=14, null=True)),
                ("opened_at", models.DateTimeField(auto_now_add=True)),
                ("closed_at", models.DateTimeField(blank=True, null=True)),
                ("store", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="cashier_shifts", to="accounts.storebranch")),
            ],
            options={"ordering": ["-opened_at"]},
        ),
        migrations.AddConstraint(
            model_name="cashiershift",
            constraint=models.UniqueConstraint(condition=models.Q(("closed_at__isnull", True)), fields=("cashier_key",), name="one_open_shift_per_cashier"),
        ),
        migrations.AddField(
            model_name="sale",
            name="cashier_key",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
        migrations.AddField(
            model_name="sale",
            name="status",
            field=models.CharField(default="COMPLETED", max_length=24),
        ),
        migrations.AddField(
            model_name="sale",
            name="shift",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="sales", to="accounts.cashiershift"),
        ),
        migrations.CreateModel(
            name="SaleReturn",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("kind", models.CharField(choices=[("REFUND", "Refund"), ("VOID", "Void sale")], default="REFUND", max_length=10)),
                ("refund_method", models.CharField(default="CASH", max_length=10)),
                ("cashier_key", models.CharField(max_length=100)),
                ("cashier_name", models.CharField(max_length=200)),
                ("reason", models.CharField(max_length=500)),
                ("refund_amount", models.DecimalField(decimal_places=2, max_digits=14)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("sale", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="returns", to="accounts.sale")),
                ("shift", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="returns", to="accounts.cashiershift")),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="SaleReturnItem",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("quantity", models.PositiveIntegerField()),
                ("subtotal", models.DecimalField(decimal_places=2, max_digits=14)),
                ("tax_amount", models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ("refund_amount", models.DecimalField(decimal_places=2, max_digits=14)),
                ("return_record", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="accounts.salereturn")),
                ("sale_item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="return_entries", to="accounts.saleitem")),
            ],
        ),
        migrations.CreateModel(
            name="SupplierDelivery",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("reference", models.CharField(blank=True, max_length=100)),
                ("note", models.CharField(blank=True, max_length=500)),
                ("received_by", models.CharField(max_length=200)),
                ("received_at", models.DateTimeField(auto_now_add=True)),
                ("store", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="deliveries", to="accounts.storebranch")),
                ("supplier", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="deliveries", to="accounts.supplier")),
            ],
            options={"ordering": ["-received_at"]},
        ),
        migrations.CreateModel(
            name="SupplierDeliveryItem",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("batch", models.CharField(max_length=100)),
                ("product_name", models.CharField(max_length=200)),
                ("quantity", models.PositiveIntegerField()),
                ("unit_cost", models.DecimalField(decimal_places=2, max_digits=12)),
                ("delivery", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="items", to="accounts.supplierdelivery")),
                ("product", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="deliveries", to="accounts.product")),
            ],
        ),
    ]
