import uuid
from pathlib import Path

from django.db import models
from django.db.models.functions import Lower


def company_logo_upload_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f"company-logos/{uuid.uuid4()}{extension}"


def product_image_upload_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f"products/{uuid.uuid4()}{extension}"


class CompanyProfile(models.Model):
    class BusinessType(models.TextChoices):
        RETAIL = "RETAIL", "Retail"
        WHOLESALE = "WHOLESALE", "Wholesale"
        BOTH = "BOTH", "Both"

    name = models.CharField(max_length=200)
    logo = models.FileField(upload_to=company_logo_upload_path, blank=True)
    phone = models.CharField(max_length=40)
    address = models.TextField()
    email = models.EmailField()
    tax_registration_number = models.CharField(max_length=100)
    business_type = models.CharField(max_length=20, choices=BusinessType.choices)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "company profile"
        verbose_name_plural = "company profile"

    def __str__(self):
        return self.name


class StoreBranch(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        INACTIVE = "INACTIVE", "Inactive"

    name = models.CharField(max_length=200)
    location = models.CharField(max_length=255)
    phone = models.CharField(max_length=40)
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.ACTIVE,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class POSUser(models.Model):
    class Occupation(models.TextChoices):
        STOCKKEEPER = "STOCKKEEPER", "Stockkeeper"
        MANAGER = "MANAGER", "Manager"
        CASHIER = "CASHIER", "Cashier"

    full_name = models.CharField(max_length=200)
    username = models.CharField(max_length=150, unique=True)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=40)
    occupation = models.CharField(
        max_length=20,
        choices=Occupation.choices,
        default=Occupation.STOCKKEEPER,
    )
    store = models.ForeignKey(
        StoreBranch,
        on_delete=models.PROTECT,
        related_name="users",
        null=True,
        blank=True,
    )
    password_hash = models.CharField(max_length=128)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.username


class Supplier(models.Model):
    name = models.CharField(max_length=200)
    company = models.CharField(max_length=200)
    email = models.EmailField()
    phone = models.CharField(max_length=40)
    address = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Category(models.Model):
    name = models.CharField(max_length=150, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Product(models.Model):
    batch = models.CharField(max_length=100)
    name = models.CharField(max_length=200)
    image = models.FileField(upload_to=product_image_upload_path, blank=True)
    description = models.TextField()
    cost_price = models.DecimalField(max_digits=12, decimal_places=2)
    selling_price = models.DecimalField(max_digits=12, decimal_places=2)
    quantity = models.PositiveIntegerField()
    initial_quantity = models.PositiveIntegerField()
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name="products")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    store = models.ForeignKey(StoreBranch, on_delete=models.PROTECT, related_name="products")
    manufacture_date = models.DateField()
    expiry_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name", "batch"]
        constraints = [
            models.UniqueConstraint(Lower("batch"), name="unique_product_batch_ci"),
        ]

    def __str__(self):
        return f"{self.name} ({self.batch})"


class CashierShift(models.Model):
    cashier_key = models.CharField(max_length=100)
    cashier_name = models.CharField(max_length=200)
    store = models.ForeignKey(
        StoreBranch,
        on_delete=models.PROTECT,
        related_name="cashier_shifts",
        null=True,
        blank=True,
    )
    opening_cash = models.DecimalField(max_digits=14, decimal_places=2)
    closing_cash = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    expected_cash = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    opened_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-opened_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["cashier_key"],
                condition=models.Q(closed_at__isnull=True),
                name="one_open_shift_per_cashier",
            ),
        ]


class Sale(models.Model):
    class PaymentMethod(models.TextChoices):
        CASH = "CASH", "Cash"
        MPESA = "MPESA", "M-Pesa"
        CARD = "CARD", "Card payment"
        PAYPAL = "PAYPAL", "PayPal"

    receipt_number = models.CharField(max_length=40, unique=True)
    cashier_name = models.CharField(max_length=200)
    cashier_key = models.CharField(max_length=100, blank=True, default="")
    shift = models.ForeignKey(
        CashierShift,
        on_delete=models.SET_NULL,
        related_name="sales",
        null=True,
        blank=True,
    )
    store = models.ForeignKey(StoreBranch, on_delete=models.PROTECT, related_name="sales")
    subtotal = models.DecimalField(max_digits=14, decimal_places=2)
    tax_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=14, decimal_places=2)
    payment_method = models.CharField(max_length=10, choices=PaymentMethod.choices)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2)
    change_due = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=24, default="COMPLETED")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="sale_items")
    product_name = models.CharField(max_length=200)
    batch = models.CharField(max_length=100)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    line_total = models.DecimalField(max_digits=14, decimal_places=2)


class SaleReturn(models.Model):
    class Kind(models.TextChoices):
        REFUND = "REFUND", "Refund"
        VOID = "VOID", "Void sale"

    sale = models.ForeignKey(Sale, on_delete=models.PROTECT, related_name="returns")
    shift = models.ForeignKey(
        CashierShift,
        on_delete=models.SET_NULL,
        related_name="returns",
        null=True,
        blank=True,
    )
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.REFUND)
    refund_method = models.CharField(max_length=10, default="CASH")
    cashier_key = models.CharField(max_length=100)
    cashier_name = models.CharField(max_length=200)
    reason = models.CharField(max_length=500)
    refund_amount = models.DecimalField(max_digits=14, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SaleReturnItem(models.Model):
    return_record = models.ForeignKey(SaleReturn, on_delete=models.CASCADE, related_name="items")
    sale_item = models.ForeignKey(SaleItem, on_delete=models.PROTECT, related_name="return_entries")
    quantity = models.PositiveIntegerField()
    subtotal = models.DecimalField(max_digits=14, decimal_places=2)
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    refund_amount = models.DecimalField(max_digits=14, decimal_places=2)


class SupplierDelivery(models.Model):
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name="deliveries")
    store = models.ForeignKey(StoreBranch, on_delete=models.PROTECT, related_name="deliveries")
    reference = models.CharField(max_length=100, blank=True)
    note = models.CharField(max_length=500, blank=True)
    received_by = models.CharField(max_length=200)
    received_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-received_at"]


class SupplierDeliveryItem(models.Model):
    delivery = models.ForeignKey(SupplierDelivery, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="deliveries")
    batch = models.CharField(max_length=100)
    product_name = models.CharField(max_length=200)
    quantity = models.PositiveIntegerField()
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2)
