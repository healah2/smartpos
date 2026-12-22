from django.urls import path

from . import management_views


urlpatterns = [
    path("stores/", management_views.stores, name="stores"),
    path("stores/<int:store_id>/", management_views.store_detail, name="store-detail"),
    path("users/", management_views.users, name="pos-users"),
    path("users/<int:user_id>/", management_views.user_detail, name="pos-user-detail"),
    path("suppliers/", management_views.suppliers, name="suppliers"),
    path(
        "suppliers/<int:supplier_id>/",
        management_views.supplier_detail,
        name="supplier-detail",
    ),
    path("categories/", management_views.categories, name="categories"),
    path(
        "categories/<int:category_id>/",
        management_views.category_detail,
        name="category-detail",
    ),
    path("products/", management_views.products, name="products"),
    path("products/stock/", management_views.product_stock, name="product-stock"),
    path("products/<int:product_id>/", management_views.product_detail, name="product-detail"),
    path("product-images/<str:filename>", management_views.product_image, name="product-image"),
    path("sales/", management_views.sales, name="sales"),
    path("sales/<int:sale_id>/returns/", management_views.sale_return, name="sale-return"),
    path("reports/sales/", management_views.sales_report, name="sales-report"),
    path("shifts/", management_views.cashier_shifts, name="cashier-shifts"),
    path("shifts/<int:shift_id>/close/", management_views.close_cashier_shift, name="close-cashier-shift"),
    path("inventory/alerts/", management_views.inventory_alerts, name="inventory-alerts"),
    path("deliveries/", management_views.supplier_deliveries, name="supplier-deliveries"),
]
