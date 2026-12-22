import json
import re
import calendar
from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.db.models.deletion import ProtectedError
from django.db.models.functions import TruncDate, TruncHour, TruncMonth
from django.http import FileResponse, JsonResponse
from django.http.multipartparser import MultiPartParser
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.utils import timezone

from .api_auth import get_auth_payload, has_pos_role, is_admin_request
from .models import (
    CashierShift,
    Category,
    POSUser,
    Product,
    Sale,
    SaleItem,
    SaleReturn,
    SaleReturnItem,
    StoreBranch,
    Supplier,
    SupplierDelivery,
    SupplierDeliveryItem,
)


def _read_json(request):
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return None, JsonResponse({"error": "Invalid JSON request."}, status=400)

    if not isinstance(data, dict):
        return None, JsonResponse({"error": "Request body must be a JSON object."}, status=400)
    return data, None


def _unauthorized():
    return JsonResponse({"error": "Admin authentication required."}, status=401)


def _forbidden():
    return JsonResponse({"error": "You do not have permission to perform this action."}, status=403)


def _permission_error(request, allowed_roles=()):
    if is_admin_request(request) or has_pos_role(request, allowed_roles):
        return None
    if get_auth_payload(request) is None:
        return _unauthorized()
    return _forbidden()


def _find_record(model, record_id, label):
    try:
        return model.objects.get(pk=record_id), None
    except model.DoesNotExist:
        return None, JsonResponse({"error": f"{label} not found."}, status=404)


def _serialize_store(store):
    return {
        "id": store.id,
        "name": store.name,
        "location": store.location,
        "phone": store.phone,
        "status": store.status,
    }


def _store_values(data):
    name = str(data.get("name", "")).strip()
    location = str(data.get("location", "")).strip()
    phone = str(data.get("phone", "")).strip()
    status = str(data.get("status", StoreBranch.Status.ACTIVE)).strip().upper()

    if not all((name, location, phone)):
        return None, JsonResponse({"error": "Name, location, and phone are required."}, status=400)
    if len(name) > 200 or len(location) > 255 or len(phone) > 40:
        return None, JsonResponse({"error": "One or more store fields are too long."}, status=400)
    if status not in StoreBranch.Status.values:
        return None, JsonResponse({"error": "Choose a valid store status."}, status=400)

    return {"name": name, "location": location, "phone": phone, "status": status}, None


@csrf_exempt
@require_http_methods(["GET", "POST"])
def stores(request):
    allowed_roles = {"MANAGER", "STOCKKEEPER"} if request.method == "GET" else {"MANAGER"}
    error = _permission_error(request, allowed_roles)
    if error:
        return error

    if request.method == "GET":
        items = [_serialize_store(item) for item in StoreBranch.objects.order_by("name")]
        return JsonResponse({"stores": items})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _store_values(data)
    if error:
        return error
    store = StoreBranch.objects.create(**values)
    return JsonResponse({"store": _serialize_store(store)}, status=201)


@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def store_detail(request, store_id):
    error = _permission_error(request, {"MANAGER"})
    if error:
        return error

    store, error = _find_record(StoreBranch, store_id, "Store")
    if error:
        return error
    if request.method == "DELETE":
        try:
            store.delete()
        except ProtectedError:
            return JsonResponse(
                {"error": "This store is assigned to users or products and cannot be deleted."},
                status=409,
            )
        return JsonResponse({"message": "Store deleted."})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _store_values(data)
    if error:
        return error
    for field, value in values.items():
        setattr(store, field, value)
    store.save()
    return JsonResponse({"store": _serialize_store(store)})


def _serialize_user(user):
    return {
        "id": user.id,
        "fullName": user.full_name,
        "username": user.username,
        "email": user.email,
        "phone": user.phone,
        "occupation": user.occupation,
        "storeId": user.store_id,
        "storeName": user.store.name if user.store_id else None,
    }


def _user_values(data, existing=None):
    full_name = str(data.get("fullName", "")).strip()
    username = str(data.get("username", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    phone = str(data.get("phone", "")).strip()
    occupation = str(
        data.get("occupation", POSUser.Occupation.STOCKKEEPER)
    ).strip().upper()
    try:
        store_id = int(str(data.get("storeId", "")).strip())
        store = StoreBranch.objects.get(pk=store_id)
    except (TypeError, ValueError, StoreBranch.DoesNotExist):
        return None, JsonResponse({"error": "Choose a valid store or warehouse."}, status=400)
    password = str(data.get("password", ""))
    confirm_password = str(data.get("confirmPassword", ""))

    if not all((full_name, username, email, phone)):
        return None, JsonResponse(
            {"error": "Full name, username, email, and phone are required."},
            status=400,
        )
    if len(full_name) > 200 or len(username) > 150 or len(phone) > 40:
        return None, JsonResponse({"error": "One or more user fields are too long."}, status=400)
    if occupation not in POSUser.Occupation.values:
        return None, JsonResponse({"error": "Choose a valid occupation."}, status=400)
    try:
        validate_email(email)
    except ValidationError:
        return None, JsonResponse({"error": "Enter a valid user email address."}, status=400)

    if POSUser.objects.filter(username=username).exclude(pk=getattr(existing, "pk", None)).exists():
        return None, JsonResponse({"error": "That username is already in use."}, status=409)
    if POSUser.objects.filter(email=email).exclude(pk=getattr(existing, "pk", None)).exists():
        return None, JsonResponse({"error": "That email address is already in use."}, status=409)

    password_values = {}
    if existing is None or password or confirm_password:
        if not password or password != confirm_password:
            return None, JsonResponse({"error": "Passwords must be provided and match."}, status=400)
        try:
            validate_password(password)
        except ValidationError as exc:
            return None, JsonResponse({"error": " ".join(exc.messages)}, status=400)
        password_values["password_hash"] = make_password(password)

    return {
        "full_name": full_name,
        "username": username,
        "email": email,
        "phone": phone,
        "occupation": occupation,
        "store": store,
        **password_values,
    }, None


@csrf_exempt
@require_http_methods(["GET", "POST"])
def users(request):
    error = _permission_error(request)
    if error:
        return error

    if request.method == "GET":
        items = [
            _serialize_user(item)
            for item in POSUser.objects.select_related("store").order_by("full_name")
        ]
        return JsonResponse({"users": items})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _user_values(data)
    if error:
        return error
    try:
        user = POSUser.objects.create(**values)
    except IntegrityError:
        return JsonResponse({"error": "Username or email is already in use."}, status=409)
    return JsonResponse({"user": _serialize_user(user)}, status=201)


@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def user_detail(request, user_id):
    error = _permission_error(request)
    if error:
        return error

    user, error = _find_record(POSUser, user_id, "User")
    if error:
        return error
    if request.method == "DELETE":
        user.delete()
        return JsonResponse({"message": "User deleted."})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _user_values(data, existing=user)
    if error:
        return error
    for field, value in values.items():
        setattr(user, field, value)
    try:
        user.save()
    except IntegrityError:
        return JsonResponse({"error": "Username or email is already in use."}, status=409)
    return JsonResponse({"user": _serialize_user(user)})


def _serialize_supplier(supplier):
    return {
        "id": supplier.id,
        "name": supplier.name,
        "company": supplier.company,
        "email": supplier.email,
        "phone": supplier.phone,
        "address": supplier.address,
    }


def _supplier_values(data):
    values = {
        "name": str(data.get("name", "")).strip(),
        "company": str(data.get("company", "")).strip(),
        "email": str(data.get("email", "")).strip().lower(),
        "phone": str(data.get("phone", "")).strip(),
        "address": str(data.get("address", "")).strip(),
    }
    if not all(values.values()):
        return None, JsonResponse(
            {"error": "Supplier name, company, email, phone, and address are required."},
            status=400,
        )
    if len(values["name"]) > 200 or len(values["company"]) > 200 or len(values["phone"]) > 40:
        return None, JsonResponse({"error": "One or more supplier fields are too long."}, status=400)
    try:
        validate_email(values["email"])
    except ValidationError:
        return None, JsonResponse({"error": "Enter a valid supplier email address."}, status=400)
    return values, None


@csrf_exempt
@require_http_methods(["GET", "POST"])
def suppliers(request):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error

    if request.method == "GET":
        items = [_serialize_supplier(item) for item in Supplier.objects.order_by("name")]
        return JsonResponse({"suppliers": items})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _supplier_values(data)
    if error:
        return error
    supplier = Supplier.objects.create(**values)
    return JsonResponse({"supplier": _serialize_supplier(supplier)}, status=201)


@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def supplier_detail(request, supplier_id):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error

    supplier, error = _find_record(Supplier, supplier_id, "Supplier")
    if error:
        return error
    if request.method == "DELETE":
        try:
            supplier.delete()
        except ProtectedError:
            return JsonResponse(
                {"error": "This supplier is assigned to products and cannot be deleted."},
                status=409,
            )
        return JsonResponse({"message": "Supplier deleted."})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _supplier_values(data)
    if error:
        return error
    for field, value in values.items():
        setattr(supplier, field, value)
    supplier.save()
    return JsonResponse({"supplier": _serialize_supplier(supplier)})


def _serialize_category(category):
    return {"id": category.id, "name": category.name}


def _category_values(data):
    name = str(data.get("name", "")).strip()
    if not name:
        return None, JsonResponse({"error": "Category name is required."}, status=400)
    if len(name) > 150:
        return None, JsonResponse({"error": "Category name must be 150 characters or fewer."}, status=400)
    return {"name": name}, None


@csrf_exempt
@require_http_methods(["GET", "POST"])
def categories(request):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error

    if request.method == "GET":
        items = [_serialize_category(item) for item in Category.objects.order_by("name")]
        return JsonResponse({"categories": items})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _category_values(data)
    if error:
        return error
    try:
        category = Category.objects.create(**values)
    except IntegrityError:
        return JsonResponse({"error": "A category with this name already exists."}, status=409)
    return JsonResponse({"category": _serialize_category(category)}, status=201)


@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def category_detail(request, category_id):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error

    category, error = _find_record(Category, category_id, "Category")
    if error:
        return error
    if request.method == "DELETE":
        try:
            category.delete()
        except ProtectedError:
            return JsonResponse(
                {"error": "This category is assigned to products and cannot be deleted."},
                status=409,
            )
        return JsonResponse({"message": "Category deleted."})

    data, error = _read_json(request)
    if error:
        return error
    values, error = _category_values(data)
    if error:
        return error
    category.name = values["name"]
    try:
        category.save()
    except IntegrityError:
        return JsonResponse({"error": "A category with this name already exists."}, status=409)
    return JsonResponse({"category": _serialize_category(category)})


def _product_values(data, existing=None):
    batch = str(data.get("batch", "")).strip()
    name = str(data.get("name", "")).strip()
    description = str(data.get("description", "")).strip()
    if not all((batch, name, description)):
        return None, JsonResponse(
            {"error": "Product batch, name, and description are required."},
            status=400,
        )
    if len(batch) > 100 or len(name) > 200:
        return None, JsonResponse({"error": "Batch or product name is too long."}, status=400)

    try:
        cost_price = Decimal(str(data.get("costPrice", "")))
        selling_price = Decimal(str(data.get("sellingPrice", "")))
    except (InvalidOperation, ValueError, TypeError):
        return None, JsonResponse(
            {"error": "Enter valid prices and a whole-number quantity."},
            status=400,
        )
    raw_quantity = str(data.get("quantity", "")).strip()
    if not raw_quantity.isdigit():
        return None, JsonResponse(
            {"error": "Enter valid prices and a whole-number quantity."},
            status=400,
        )
    quantity = int(raw_quantity)
    initial_quantity = (
        quantity
        if existing is None
        else max(0, existing.initial_quantity + quantity - existing.quantity)
    )
    if not cost_price.is_finite() or not selling_price.is_finite():
        return None, JsonResponse({"error": "Prices must be finite numbers."}, status=400)
    if cost_price < 0 or selling_price <= 0 or quantity < 0:
        return None, JsonResponse(
            {"error": "Cost cannot be negative; selling price must be positive; quantity cannot be negative."},
            status=400,
        )
    if cost_price.as_tuple().exponent < -2 or selling_price.as_tuple().exponent < -2:
        return None, JsonResponse({"error": "Prices can have at most two decimal places."}, status=400)

    try:
        manufacture_date = date.fromisoformat(str(data.get("manufactureDate", "")))
        expiry_date = date.fromisoformat(str(data.get("expiryDate", "")))
    except ValueError:
        return None, JsonResponse(
            {"error": "Enter valid manufacture and expiry dates."},
            status=400,
        )
    if expiry_date < manufacture_date:
        return None, JsonResponse(
            {"error": "Expiry date cannot be earlier than manufacture date."},
            status=400,
        )

    related = {}
    for field, model, key, label in (
        ("supplier", Supplier, "supplierId", "Supplier"),
        ("category", Category, "categoryId", "Category"),
        ("store", StoreBranch, "storeId", "Store / branch"),
    ):
        try:
            related_id = int(data.get(key, ""))
            related[field] = model.objects.get(pk=related_id)
        except (ValueError, TypeError, model.DoesNotExist):
            return None, JsonResponse(
                {"error": f"Choose a valid {label.lower()}."},
                status=400,
            )

    return {
        "batch": batch,
        "name": name,
        "description": description,
        "cost_price": cost_price,
        "selling_price": selling_price,
        "quantity": quantity,
        "initial_quantity": initial_quantity,
        "manufacture_date": manufacture_date,
        "expiry_date": expiry_date,
        **related,
    }, None


def _read_product_request(request):
    if request.content_type == "multipart/form-data":
        if request.method == "POST":
            post_data, files = request.POST, request.FILES
        else:
            post_data, files = MultiPartParser(
                request.META,
                request,
                request.upload_handlers,
                request.encoding,
            ).parse()
        return post_data.dict(), None, files.get("image")
    data, error = _read_json(request)
    return data, error, None


def _validate_product_image(upload):
    if upload is None:
        return JsonResponse({"error": "Choose a product image to upload."}, status=400)
    if upload.size > 5 * 1024 * 1024:
        return JsonResponse({"error": "Product images must be 5 MB or smaller."}, status=400)
    allowed_types = {
        "image/jpeg": {".jpg", ".jpeg"},
        "image/png": {".png"},
        "image/webp": {".webp"},
    }
    extensions = allowed_types.get(upload.content_type)
    if not extensions or Path(upload.name).suffix.lower() not in extensions:
        return JsonResponse({"error": "Upload a JPEG, PNG, or WebP product image."}, status=400)
    signature = upload.read(32)
    upload.seek(0)
    valid_signature = (
        signature.startswith(b"\xff\xd8\xff")
        if upload.content_type == "image/jpeg"
        else signature.startswith(b"\x89PNG\r\n\x1a\n") and signature[12:16] == b"IHDR"
        if upload.content_type == "image/png"
        else signature.startswith(b"RIFF") and signature[8:12] == b"WEBP"
    )
    if not valid_signature:
        return JsonResponse({"error": "The uploaded product image is invalid."}, status=400)
    return None


def _serialize_product(product, include_sensitive=True):
    serialized = {
        "id": product.id,
        "batch": product.batch,
        "name": product.name,
        "imageUrl": f"/api/product-images/{product.image.name}" if product.image else None,
        "description": product.description,
        "costPrice": format(product.cost_price, ".2f"),
        "sellingPrice": format(product.selling_price, ".2f"),
        "quantity": product.quantity,
        "initialQuantity": product.initial_quantity,
        "supplierId": product.supplier_id,
        "supplierName": product.supplier.name,
        "categoryId": product.category_id,
        "categoryName": product.category.name,
        "storeId": product.store_id,
        "storeName": product.store.name,
        "manufactureDate": product.manufacture_date.isoformat(),
        "expiryDate": product.expiry_date.isoformat(),
    }
    if not include_sensitive:
        for field in ("costPrice", "supplierId", "supplierName", "initialQuantity"):
            serialized.pop(field, None)
    return serialized


@csrf_exempt
@require_http_methods(["GET", "POST"])
def products(request):
    allowed_roles = {"MANAGER", "STOCKKEEPER", "CASHIER"} if request.method == "GET" else {"STOCKKEEPER"}
    error = _permission_error(request, allowed_roles)
    if error:
        return error

    if request.method == "GET":
        include_sensitive = not has_pos_role(request, {"CASHIER"})
        items = [
            _serialize_product(item, include_sensitive=include_sensitive)
            for item in Product.objects.select_related("supplier", "category", "store")
        ]
        return JsonResponse({"products": items})

    data, error, image = _read_product_request(request)
    if error:
        return error
    image_error = _validate_product_image(image)
    if image_error:
        return image_error
    values, error = _product_values(data)
    if error:
        return error
    with transaction.atomic():
        candidates = list(
            Product.objects.select_for_update()
            .select_related("supplier", "category", "store")
            .filter(batch__iexact=values["batch"])
            .order_by("pk")
        )
        matching_product = next(
            (
                candidate
                for candidate in candidates
                if candidate.name.casefold() == values["name"].casefold()
                and candidate.store_id == values["store"].id
                and candidate.description == values["description"]
                and candidate.cost_price == values["cost_price"]
                and candidate.selling_price == values["selling_price"]
                and candidate.supplier_id == values["supplier"].id
                and candidate.category_id == values["category"].id
                and candidate.manufacture_date == values["manufacture_date"]
                and candidate.expiry_date == values["expiry_date"]
            ),
            None,
        )
        if matching_product:
            matching_product.quantity += values["quantity"]
            matching_product.initial_quantity = matching_product.quantity
            matching_product.save(update_fields=["quantity", "initial_quantity", "updated_at"])
            return JsonResponse({
                "product": _serialize_product(matching_product),
                "stockUpdated": True,
                "addedQuantity": values["quantity"],
            })
        if candidates and (
            candidates[0].name.casefold() != values["name"].casefold()
            or candidates[0].store_id != values["store"].id
        ):
            return JsonResponse(
                {
                    "error": f"Batch {values['batch']} is already assigned to {candidates[0].name} at {candidates[0].store.name}. Batch numbers must be unique; use a different batch for another product or store."
                },
                status=409,
            )
        if candidates:
            return JsonResponse(
                {
                    "error": "This product and batch already exist with different details. Edit the existing stock entry to change its details.",
                    "duplicateProduct": _serialize_product(candidates[0]),
                },
                status=409,
            )
        values["image"] = image
        try:
            with transaction.atomic():
                product = Product.objects.create(**values)
        except IntegrityError:
            return JsonResponse(
                {"error": "That batch number is already assigned to another product."},
                status=409,
            )
    return JsonResponse({"product": _serialize_product(product)}, status=201)


@csrf_exempt
@require_http_methods(["PUT", "DELETE"])
def product_detail(request, product_id):
    error = _permission_error(request, {"STOCKKEEPER"})
    if error:
        return error

    product, error = _find_record(Product, product_id, "Product")
    if error:
        return error
    if request.method == "DELETE":
        image_name = product.image.name
        try:
            product.delete()
        except ProtectedError:
            return JsonResponse(
                {"error": "This product is included in completed sales and cannot be deleted."},
                status=409,
            )
        if image_name:
            product.image.storage.delete(image_name)
        return JsonResponse({"message": "Product deleted."})

    data, error, image = _read_product_request(request)
    if error:
        return error
    previous_image_name = product.image.name
    if image is not None:
        image_error = _validate_product_image(image)
        if image_error:
            return image_error
    values, error = _product_values(data, existing=product)
    if error:
        return error
    if image is not None:
        values["image"] = image
    for field, value in values.items():
        setattr(product, field, value)
    try:
        product.save()
    except IntegrityError:
        return JsonResponse({"error": "That batch number is already assigned to another product."}, status=409)
    if image is not None and previous_image_name and previous_image_name != product.image.name:
        product.image.storage.delete(previous_image_name)
    return JsonResponse({"product": _serialize_product(product)})


@require_http_methods(["GET"])
def product_image(request, filename):
    if not re.fullmatch(r"[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)", filename, re.IGNORECASE):
        return JsonResponse({"error": "Product image not found."}, status=404)
    product = Product.objects.filter(image=f"products/{filename}").first()
    if not product or not product.image:
        return JsonResponse({"error": "Product image not found."}, status=404)
    try:
        image_file = product.image.open("rb")
    except (FileNotFoundError, OSError):
        return JsonResponse({"error": "Product image not found."}, status=404)
    content_type = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }.get(Path(filename).suffix.lower(), "application/octet-stream")
    response = FileResponse(image_file, content_type=content_type)
    response["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=604800"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def _serialize_stock_product(product):
    return {
        "id": product.id,
        "batch": product.batch,
        "name": product.name,
        "quantity": product.quantity,
        "costPrice": format(product.cost_price, ".2f"),
        "sellingPrice": format(product.selling_price, ".2f"),
        "storeName": product.store.name,
    }


@csrf_exempt
@require_http_methods(["GET", "POST"])
def product_stock(request):
    error = _permission_error(request, {"STOCKKEEPER"})
    if error:
        return error

    if request.method == "GET":
        batch = request.GET.get("batch", "").strip()
        if not batch:
            return JsonResponse({"error": "Enter a product batch."}, status=400)
        if len(batch) > 100:
            return JsonResponse({"error": "Batch must be 100 characters or fewer."}, status=400)
        products = Product.objects.select_related("store").filter(batch__iexact=batch).order_by("store__name", "name")
        return JsonResponse({"products": [_serialize_stock_product(item) for item in products]})

    data, error = _read_json(request)
    if error:
        return error
    try:
        product_id = int(data.get("productId"))
        quantity_to_add = int(str(data.get("quantityToAdd", "")).strip())
        cost_price = Decimal(str(data.get("costPrice", "")))
        selling_price = Decimal(str(data.get("sellingPrice", "")))
    except (TypeError, ValueError, InvalidOperation):
        return JsonResponse({"error": "Enter a valid quantity and prices."}, status=400)
    if quantity_to_add < 1:
        return JsonResponse({"error": "Quantity to add must be at least one."}, status=400)
    if not cost_price.is_finite() or not selling_price.is_finite():
        return JsonResponse({"error": "Prices must be finite numbers."}, status=400)
    if cost_price < 0 or selling_price <= 0:
        return JsonResponse({"error": "Cost cannot be negative and selling price must be positive."}, status=400)
    if cost_price.as_tuple().exponent < -2 or selling_price.as_tuple().exponent < -2:
        return JsonResponse({"error": "Prices can have at most two decimal places."}, status=400)

    try:
        with transaction.atomic():
            product = Product.objects.select_for_update().select_related("store").get(pk=product_id)
            product.quantity += quantity_to_add
            product.initial_quantity = product.quantity
            product.cost_price = cost_price
            product.selling_price = selling_price
            product.save(update_fields=["quantity", "initial_quantity", "cost_price", "selling_price", "updated_at"])
    except Product.DoesNotExist:
        return JsonResponse({"error": "Product not found."}, status=404)
    return JsonResponse({"product": _serialize_stock_product(product), "addedQuantity": quantity_to_add})


def _serialize_sale(sale):
    returned_by_item = {
        row["sale_item_id"]: row["returned"]
        for row in SaleReturnItem.objects.filter(sale_item__sale=sale)
        .values("sale_item_id")
        .annotate(returned=Sum("quantity"))
    }
    return_records = list(sale.returns.all())
    return {
        "id": sale.id,
        "receiptNumber": sale.receipt_number,
        "cashierName": sale.cashier_name,
        "storeName": sale.store.name,
        "subtotal": format(sale.subtotal, ".2f"),
        "taxTotal": format(sale.tax_total, ".2f"),
        "taxRate": format(sale.tax_rate, ".2f"),
        "total": format(sale.total, ".2f"),
        "paymentMethod": sale.payment_method,
        "amountPaid": format(sale.amount_paid, ".2f"),
        "changeDue": format(sale.change_due, ".2f"),
        "status": sale.status,
        "refundedTotal": format(sum((record.refund_amount for record in return_records), Decimal("0.00")), ".2f"),
        "createdAt": sale.created_at.isoformat(),
        "items": [
            {
                "id": item.id,
                "productName": item.product_name,
                "batch": item.batch,
                "quantity": item.quantity,
                "returnedQuantity": returned_by_item.get(item.id, 0),
                "returnableQuantity": max(0, item.quantity - returned_by_item.get(item.id, 0)),
                "unitPrice": format(item.unit_price, ".2f"),
                "lineTotal": format(item.line_total, ".2f"),
            }
            for item in sale.items.all()
        ],
        "returns": [
            {
                "kind": record.kind,
                "reason": record.reason,
                "refundMethod": record.refund_method,
                "refundAmount": format(record.refund_amount, ".2f"),
                "createdAt": record.created_at.isoformat(),
            }
            for record in return_records
        ],
    }


@csrf_exempt
@require_http_methods(["GET", "POST"])
def sales(request):
    error = _permission_error(request, {"CASHIER", "MANAGER", "STOCKKEEPER"})
    if error:
        return error

    if request.method == "GET":
        items = Sale.objects.select_related("store").prefetch_related("items", "returns")
        payload = get_auth_payload(request) or {}
        if has_pos_role(request, {"CASHIER"}):
            items = items.filter(cashier_key=str(payload.get("userId", "")))
        query = request.GET.get("q", "").strip()
        if query:
            items = items.filter(Q(receipt_number__icontains=query) | Q(cashier_name__icontains=query))
        date_from = request.GET.get("from", "").strip()
        date_to = request.GET.get("to", "").strip()
        try:
            if date_from:
                items = items.filter(created_at__date__gte=date.fromisoformat(date_from))
            if date_to:
                items = items.filter(created_at__date__lte=date.fromisoformat(date_to))
        except ValueError:
            return JsonResponse({"error": "Enter valid start and end dates."}, status=400)
        items = items[:250]
        return JsonResponse({"sales": [_serialize_sale(sale) for sale in items]})

    data, error = _read_json(request)
    if error:
        return error
    raw_items = data.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        return JsonResponse({"error": "Add at least one item to the sale."}, status=400)
    cashier_name = str(data.get("cashierName", "Cashier")).strip()[:200] or "Cashier"
    payment_method = str(data.get("paymentMethod", "")).strip().upper()
    if payment_method not in Sale.PaymentMethod.values:
        return JsonResponse({"error": "Choose a valid payment method."}, status=400)
    try:
        amount_paid = Decimal(str(data.get("amountPaid", "")))
    except (InvalidOperation, ValueError, TypeError):
        return JsonResponse({"error": "Enter a valid payment amount."}, status=400)
    if not amount_paid.is_finite() or amount_paid < 0 or amount_paid.as_tuple().exponent < -2:
        return JsonResponse({"error": "Enter a valid payment amount with at most two decimal places."}, status=400)

    quantities = {}
    for item in raw_items:
        if not isinstance(item, dict):
            return JsonResponse({"error": "Invalid sale item."}, status=400)
        try:
            product_id = int(item.get("productId"))
            quantity = int(item.get("quantity"))
        except (TypeError, ValueError):
            return JsonResponse({"error": "Choose valid products and quantities."}, status=400)
        if quantity < 1:
            return JsonResponse({"error": "Item quantities must be at least one."}, status=400)
        quantities[product_id] = quantities.get(product_id, 0) + quantity

    try:
        with transaction.atomic():
            products = list(
                Product.objects.select_for_update().select_related("store").filter(
                    pk__in=sorted(quantities)
                ).order_by("pk")
            )
            if len(products) != len(quantities):
                return JsonResponse({"error": "A selected product was not found."}, status=404)
            store_ids = {product.store_id for product in products}
            if len(store_ids) != 1:
                return JsonResponse({"error": "A sale can include items from one store only."}, status=400)
            for product in products:
                if product.quantity < quantities[product.id]:
                    return JsonResponse(
                        {"error": f"Only {product.quantity} {product.name} item(s) remain in stock."},
                        status=409,
                    )
            auth_payload = get_auth_payload(request) or {}
            cashier_key = str(auth_payload.get("userId", ""))
            active_shift = None
            if has_pos_role(request, {"CASHIER"}):
                active_shift = CashierShift.objects.select_for_update().filter(
                    cashier_key=cashier_key,
                    closed_at__isnull=True,
                ).first()
                if not active_shift:
                    return JsonResponse({"error": "Open a cashier shift before processing sales."}, status=409)
                if active_shift.store_id and active_shift.store_id != products[0].store_id:
                    return JsonResponse({"error": "This sale's store does not match the active shift."}, status=409)
            entered_total = sum(
                (product.selling_price * quantities[product.id] for product in products),
                Decimal("0.00"),
            )
            tax_rate = Decimal("10.00")
            subtotal = entered_total
            tax_total = (subtotal * tax_rate / Decimal("100.00")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            total = subtotal + tax_total
            if amount_paid < total:
                return JsonResponse({"error": "The amount paid is less than the sale total."}, status=400)
            if payment_method != Sale.PaymentMethod.CASH and amount_paid != total:
                return JsonResponse({"error": "For this payment method, the amount must equal the sale total."}, status=400)
            change_due = amount_paid - total if payment_method == Sale.PaymentMethod.CASH else Decimal("0.00")
            import uuid
            sale = Sale.objects.create(
                receipt_number=f"POS-{uuid.uuid4().hex[:10].upper()}",
                cashier_name=cashier_name,
                cashier_key=cashier_key,
                shift=active_shift,
                store=products[0].store,
                subtotal=subtotal,
                tax_total=tax_total,
                tax_rate=tax_rate,
                total=total,
                payment_method=payment_method,
                amount_paid=amount_paid,
                change_due=change_due,
            )
            for product in products:
                quantity = quantities[product.id]
                line_total = product.selling_price * quantity
                SaleItem.objects.create(
                    sale=sale,
                    product=product,
                    product_name=product.name,
                    batch=product.batch,
                    quantity=quantity,
                    unit_price=product.selling_price,
                    line_total=line_total,
                )
                product.quantity -= quantity
                product.save(update_fields=["quantity", "updated_at"])
    except IntegrityError:
        return JsonResponse({"error": "Unable to record this sale. Please try again."}, status=409)
    return JsonResponse({"sale": _serialize_sale(sale)}, status=201)


@require_http_methods(["GET"])
def sales_report(request):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error

    period = request.GET.get("period", "daily").strip().lower()
    if period not in {"daily", "weekly", "monthly", "yearly"}:
        return JsonResponse({"error": "Choose daily, weekly, monthly, or yearly."}, status=400)

    today = timezone.localdate()
    current_timezone = timezone.get_current_timezone()
    if period == "daily":
        start_date = today
        end_date = today + timedelta(days=1)
        start_at = timezone.make_aware(datetime.combine(start_date, time.min), current_timezone)
        end_at = timezone.make_aware(datetime.combine(end_date, time.min), current_timezone)
        truncation = TruncHour("created_at", tzinfo=current_timezone)
        buckets = [
            {"key": hour, "label": f"{hour:02d}:00"}
            for hour in range(24)
        ]
        key_for = lambda value: value.hour
    elif period == "weekly":
        start_date = today - timedelta(days=today.weekday())
        end_date = start_date + timedelta(days=7)
        start_at = timezone.make_aware(datetime.combine(start_date, time.min), current_timezone)
        end_at = timezone.make_aware(datetime.combine(end_date, time.min), current_timezone)
        truncation = TruncDate("created_at", tzinfo=current_timezone)
        buckets = [
            {"key": start_date + timedelta(days=offset), "label": (start_date + timedelta(days=offset)).strftime("%a %d")}
            for offset in range(7)
        ]
        key_for = lambda value: value
    elif period == "monthly":
        start_date = today.replace(day=1)
        end_date = today.replace(day=calendar.monthrange(today.year, today.month)[1]) + timedelta(days=1)
        start_at = timezone.make_aware(datetime.combine(start_date, time.min), current_timezone)
        end_at = timezone.make_aware(datetime.combine(end_date, time.min), current_timezone)
        truncation = TruncDate("created_at", tzinfo=current_timezone)
        buckets = [
            {"key": start_date + timedelta(days=offset), "label": str(offset + 1)}
            for offset in range((end_date - start_date).days)
        ]
        key_for = lambda value: value
    else:
        start_date = date(today.year, 1, 1)
        end_date = date(today.year + 1, 1, 1)
        start_at = timezone.make_aware(datetime.combine(start_date, time.min), current_timezone)
        end_at = timezone.make_aware(datetime.combine(end_date, time.min), current_timezone)
        truncation = TruncMonth("created_at", tzinfo=current_timezone)
        buckets = [
            {"key": month, "label": calendar.month_abbr[month]}
            for month in range(1, 13)
        ]
        key_for = lambda value: value.month

    values_by_key = {}
    report_sales = Sale.objects.filter(created_at__gte=start_at, created_at__lt=end_at).exclude(
        status="VOID"
    ).prefetch_related("returns__items")
    for sale in report_sales:
        local_created = timezone.localtime(sale.created_at, current_timezone)
        key = local_created.hour if period == "daily" else local_created.date() if period in {"weekly", "monthly"} else local_created.month
        bucket = values_by_key.setdefault(key, {
            "revenue": Decimal("0.00"), "tax": Decimal("0.00"), "transactions": 0,
        })
        refunded = sum((entry.refund_amount for entry in sale.returns.all()), Decimal("0.00"))
        refunded_tax = sum(
            (item.tax_amount for entry in sale.returns.all() for item in entry.items.all()),
            Decimal("0.00"),
        )
        bucket["revenue"] += sale.total - refunded
        bucket["tax"] += max(Decimal("0.00"), sale.tax_total - refunded_tax)
        bucket["transactions"] += 1
    report_buckets = []
    for bucket in buckets:
        row = values_by_key.get(bucket["key"], {})
        report_buckets.append({
            "label": bucket["label"],
            "revenue": format(row.get("revenue") or Decimal("0.00"), ".2f"),
            "taxTotal": format(row.get("tax") or Decimal("0.00"), ".2f"),
            "transactions": row.get("transactions") or 0,
        })

    total_revenue = sum((Decimal(bucket["revenue"]) for bucket in report_buckets), Decimal("0.00"))
    total_tax = sum((Decimal(bucket["taxTotal"]) for bucket in report_buckets), Decimal("0.00"))
    return JsonResponse({
        "period": period,
        "periodLabel": {
            "daily": today.strftime("%A, %d %B %Y"),
            "weekly": f"Week of {start_date.strftime('%d %B %Y')}",
            "monthly": today.strftime("%B %Y"),
            "yearly": str(today.year),
        }[period],
        "totalRevenue": format(total_revenue, ".2f"),
        "totalTax": format(total_tax, ".2f"),
        "transactionCount": sum(bucket["transactions"] for bucket in report_buckets),
        "buckets": report_buckets,
    })


def _current_cashier_key(request):
    payload = get_auth_payload(request) or {}
    return str(payload.get("userId", "")), payload


def _shift_expected_cash(shift):
    cash_sales = Sale.objects.filter(
        shift=shift,
        payment_method=Sale.PaymentMethod.CASH,
    ).exclude(status="VOID").aggregate(amount=Sum("total"))["amount"] or Decimal("0.00")
    cash_refunds = SaleReturn.objects.filter(
        shift=shift,
        refund_method=Sale.PaymentMethod.CASH,
    ).aggregate(amount=Sum("refund_amount"))["amount"] or Decimal("0.00")
    return shift.opening_cash + cash_sales - cash_refunds


def _serialize_shift(shift):
    return {
        "id": shift.id,
        "cashierName": shift.cashier_name,
        "storeName": shift.store.name if shift.store_id else None,
        "openingCash": format(shift.opening_cash, ".2f"),
        "expectedCash": format(_shift_expected_cash(shift), ".2f") if not shift.closed_at else format(shift.expected_cash, ".2f"),
        "closingCash": format(shift.closing_cash, ".2f") if shift.closing_cash is not None else None,
        "openedAt": shift.opened_at.isoformat(),
        "closedAt": shift.closed_at.isoformat() if shift.closed_at else None,
        "status": "CLOSED" if shift.closed_at else "OPEN",
    }


@csrf_exempt
@require_http_methods(["GET", "POST"])
def cashier_shifts(request):
    error = _permission_error(request, {"CASHIER"})
    if error:
        return error
    cashier_key, payload = _current_cashier_key(request)
    if not cashier_key:
        return JsonResponse({"error": "Unable to identify the cashier account."}, status=401)

    if request.method == "GET":
        shift = CashierShift.objects.select_related("store").filter(
            cashier_key=cashier_key,
            closed_at__isnull=True,
        ).first()
        return JsonResponse({"shift": _serialize_shift(shift) if shift else None})

    data, error = _read_json(request)
    if error:
        return error
    cashier_name = str(data.get("cashierName", "Cashier")).strip()[:200] or "Cashier"
    try:
        opening_cash = Decimal(str(data.get("openingCash", "")))
    except (InvalidOperation, TypeError, ValueError):
        return JsonResponse({"error": "Enter a valid opening cash amount."}, status=400)
    if not opening_cash.is_finite() or opening_cash < 0 or opening_cash.as_tuple().exponent < -2:
        return JsonResponse({"error": "Opening cash must be zero or more with at most two decimal places."}, status=400)
    store = None
    store_id = payload.get("storeId")
    if store_id is not None:
        store = StoreBranch.objects.filter(pk=store_id).first()
        if not store:
            return JsonResponse({"error": "The cashier's assigned store could not be found."}, status=400)
    if CashierShift.objects.filter(cashier_key=cashier_key, closed_at__isnull=True).exists():
        return JsonResponse({"error": "This cashier already has an open shift."}, status=409)
    try:
        shift = CashierShift.objects.create(
            cashier_key=cashier_key,
            cashier_name=cashier_name,
            store=store,
            opening_cash=opening_cash,
        )
    except IntegrityError:
        return JsonResponse({"error": "This cashier already has an open shift."}, status=409)
    return JsonResponse({"shift": _serialize_shift(shift)}, status=201)


@csrf_exempt
@require_http_methods(["POST"])
def close_cashier_shift(request, shift_id):
    error = _permission_error(request, {"CASHIER"})
    if error:
        return error
    cashier_key, _ = _current_cashier_key(request)
    data, error = _read_json(request)
    if error:
        return error
    try:
        closing_cash = Decimal(str(data.get("closingCash", "")))
    except (InvalidOperation, TypeError, ValueError):
        return JsonResponse({"error": "Enter the counted closing cash amount."}, status=400)
    if not closing_cash.is_finite() or closing_cash < 0 or closing_cash.as_tuple().exponent < -2:
        return JsonResponse({"error": "Closing cash must be zero or more with at most two decimal places."}, status=400)
    with transaction.atomic():
        shift = CashierShift.objects.select_for_update().filter(
            pk=shift_id,
            cashier_key=cashier_key,
            closed_at__isnull=True,
        ).first()
        if not shift:
            return JsonResponse({"error": "Open shift not found."}, status=404)
        shift.expected_cash = _shift_expected_cash(shift)
        shift.closing_cash = closing_cash
        shift.closed_at = timezone.now()
        shift.save(update_fields=["expected_cash", "closing_cash", "closed_at"])
    return JsonResponse({
        "shift": _serialize_shift(shift),
        "cashVariance": format(closing_cash - shift.expected_cash, ".2f"),
    })


@csrf_exempt
@require_http_methods(["POST"])
def sale_return(request, sale_id):
    error = _permission_error(request, {"CASHIER", "MANAGER"})
    if error:
        return error
    data, error = _read_json(request)
    if error:
        return error
    kind = str(data.get("kind", SaleReturn.Kind.REFUND)).strip().upper()
    if kind not in SaleReturn.Kind.values:
        return JsonResponse({"error": "Choose refund or void."}, status=400)
    if kind == SaleReturn.Kind.VOID and not (is_admin_request(request) or has_pos_role(request, {"MANAGER"})):
        return JsonResponse({"error": "Only a manager can void a sale."}, status=403)
    reason = str(data.get("reason", "")).strip()
    if not reason:
        return JsonResponse({"error": "Enter a reason for the return or void."}, status=400)
    if len(reason) > 500:
        return JsonResponse({"error": "Reason must be 500 characters or fewer."}, status=400)
    refund_method = str(data.get("refundMethod", "CASH")).strip().upper()
    if refund_method not in Sale.PaymentMethod.values:
        return JsonResponse({"error": "Choose a valid refund method."}, status=400)
    cashier_key, payload = _current_cashier_key(request)
    cashier_name = str(data.get("cashierName", payload.get("email", "Staff"))).strip()[:200]

    try:
        with transaction.atomic():
            sale = Sale.objects.select_for_update().select_related("shift").get(pk=sale_id)
            if has_pos_role(request, {"CASHIER"}) and sale.cashier_key != cashier_key:
                return JsonResponse({"error": "Cashiers can only return their own sales."}, status=403)
            if sale.status == "VOID":
                return JsonResponse({"error": "This sale has already been voided."}, status=409)

            sale_items = list(SaleItem.objects.select_for_update().select_related("product").filter(sale=sale))
            returned_counts = {
                row["sale_item_id"]: row["returned"]
                for row in SaleReturnItem.objects.filter(sale_item__sale=sale)
                .values("sale_item_id")
                .annotate(returned=Sum("quantity"))
            }
            remaining = {
                item.id: max(0, item.quantity - returned_counts.get(item.id, 0))
                for item in sale_items
            }
            if kind == SaleReturn.Kind.VOID:
                requested = {item.id: remaining[item.id] for item in sale_items if remaining[item.id] > 0}
            else:
                raw_items = data.get("items")
                if not isinstance(raw_items, list) or not raw_items:
                    return JsonResponse({"error": "Select at least one item to return."}, status=400)
                requested = {}
                for raw_item in raw_items:
                    if not isinstance(raw_item, dict):
                        return JsonResponse({"error": "Invalid return item."}, status=400)
                    try:
                        item_id = int(raw_item.get("saleItemId"))
                        quantity = int(raw_item.get("quantity"))
                    except (TypeError, ValueError):
                        return JsonResponse({"error": "Enter a valid return quantity."}, status=400)
                    requested[item_id] = requested.get(item_id, 0) + quantity
                    if quantity < 1:
                        return JsonResponse({"error": "Return quantities must be at least one."}, status=400)
                if any(item_id not in remaining or quantity > remaining[item_id] for item_id, quantity in requested.items()):
                    return JsonResponse({"error": "A return quantity exceeds the unreturned quantity."}, status=409)

            if not requested:
                return JsonResponse({"error": "There are no remaining items to return."}, status=409)
            item_by_id = {item.id: item for item in sale_items}
            lines = []
            return_subtotal = Decimal("0.00")
            for item_id, quantity in requested.items():
                item = item_by_id[item_id]
                line_subtotal = item.unit_price * quantity
                line_tax = (line_subtotal * sale.tax_rate / Decimal("100.00")).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                )
                line_refund = line_subtotal + line_tax
                lines.append((item, quantity, line_subtotal, line_tax, line_refund))
                return_subtotal += line_subtotal
            refund_amount = sum((line[4] for line in lines), Decimal("0.00"))
            active_shift = None
            if has_pos_role(request, {"CASHIER"}):
                active_shift = CashierShift.objects.filter(
                    cashier_key=cashier_key,
                    closed_at__isnull=True,
                ).first()
                if not active_shift:
                    return JsonResponse({"error": "Open a cashier shift before processing a refund."}, status=409)
            record = SaleReturn.objects.create(
                sale=sale,
                shift=active_shift,
                kind=kind,
                refund_method=refund_method,
                cashier_key=cashier_key,
                cashier_name=cashier_name,
                reason=reason,
                refund_amount=refund_amount,
            )
            for item, quantity, line_subtotal, line_tax, line_refund in lines:
                SaleReturnItem.objects.create(
                    return_record=record,
                    sale_item=item,
                    quantity=quantity,
                    subtotal=line_subtotal,
                    tax_amount=line_tax,
                    refund_amount=line_refund,
                )
                item.product.quantity += quantity
                item.product.save(update_fields=["quantity", "updated_at"])

            if kind == SaleReturn.Kind.VOID:
                sale.status = "VOID"
            else:
                new_returned = {item_id: remaining[item_id] - quantity for item_id, quantity in requested.items()}
                all_returned = all(
                    new_returned.get(item.id, remaining[item.id]) == 0
                    for item in sale_items
                )
                sale.status = "REFUNDED" if all_returned else "PARTIALLY_REFUNDED"
            sale.save(update_fields=["status"])
    except Sale.DoesNotExist:
        return JsonResponse({"error": "Sale not found."}, status=404)
    return JsonResponse({"sale": _serialize_sale(sale), "refundAmount": format(refund_amount, ".2f")}, status=201)


@require_http_methods(["GET"])
def inventory_alerts(request):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error
    try:
        low_stock_threshold = int(request.GET.get("lowStock", "5"))
        expiry_days = int(request.GET.get("expiryDays", "30"))
    except ValueError:
        return JsonResponse({"error": "Alert thresholds must be whole numbers."}, status=400)
    if not 0 <= low_stock_threshold <= 100000 or not 0 <= expiry_days <= 3650:
        return JsonResponse({"error": "Alert thresholds are outside the allowed range."}, status=400)
    today = timezone.localdate()
    products = Product.objects.select_related("store")
    serialize = lambda product: {
        "id": product.id,
        "name": product.name,
        "batch": product.batch,
        "quantity": product.quantity,
        "expiryDate": product.expiry_date.isoformat(),
        "storeName": product.store.name,
    }
    return JsonResponse({
        "lowStockThreshold": low_stock_threshold,
        "expiryDays": expiry_days,
        "lowStock": [serialize(product) for product in products.filter(quantity__lte=low_stock_threshold)],
        "expiring": [serialize(product) for product in products.filter(
            quantity__gt=0,
            expiry_date__gte=today,
            expiry_date__lte=today + timedelta(days=expiry_days),
        )],
        "expired": [serialize(product) for product in products.filter(quantity__gt=0, expiry_date__lt=today)],
    })


def _serialize_delivery(delivery):
    return {
        "id": delivery.id,
        "supplierName": delivery.supplier.name,
        "storeName": delivery.store.name,
        "reference": delivery.reference,
        "note": delivery.note,
        "receivedBy": delivery.received_by,
        "receivedAt": delivery.received_at.isoformat(),
        "items": [
            {
                "productName": item.product_name,
                "batch": item.batch,
                "quantity": item.quantity,
                "unitCost": format(item.unit_cost, ".2f"),
            }
            for item in delivery.items.all()
        ],
    }


@csrf_exempt
@require_http_methods(["GET", "POST"])
def supplier_deliveries(request):
    error = _permission_error(request, {"MANAGER", "STOCKKEEPER"})
    if error:
        return error
    if request.method == "GET":
        deliveries = SupplierDelivery.objects.select_related("supplier", "store").prefetch_related("items")[:100]
        return JsonResponse({"deliveries": [_serialize_delivery(delivery) for delivery in deliveries]})

    data, error = _read_json(request)
    if error:
        return error
    try:
        supplier = Supplier.objects.get(pk=int(data.get("supplierId")))
        store = StoreBranch.objects.get(pk=int(data.get("storeId")))
    except (TypeError, ValueError, Supplier.DoesNotExist, StoreBranch.DoesNotExist):
        return JsonResponse({"error": "Choose a valid supplier and store."}, status=400)
    raw_items = data.get("items")
    if not isinstance(raw_items, list) or not raw_items:
        return JsonResponse({"error": "Add at least one product batch to the delivery."}, status=400)
    cashier_name = str(data.get("receivedBy", "Staff")).strip()[:200] or "Staff"
    reference = str(data.get("reference", "")).strip()
    note = str(data.get("note", "")).strip()
    if len(reference) > 100 or len(note) > 500:
        return JsonResponse({"error": "Delivery reference or note is too long."}, status=400)
    line_data = []
    seen_products = set()
    for raw_item in raw_items:
        if not isinstance(raw_item, dict):
            return JsonResponse({"error": "Invalid delivery item."}, status=400)
        try:
            product_id = int(raw_item.get("productId"))
            quantity = int(str(raw_item.get("quantity", "")).strip())
            unit_cost = Decimal(str(raw_item.get("unitCost", "")))
        except (TypeError, ValueError, InvalidOperation):
            return JsonResponse({"error": "Enter valid delivery quantities and costs."}, status=400)
        if product_id in seen_products:
            return JsonResponse({"error": "Choose each product batch only once per delivery."}, status=400)
        seen_products.add(product_id)
        if quantity < 1 or not unit_cost.is_finite() or unit_cost < 0 or unit_cost.as_tuple().exponent < -2:
            return JsonResponse({"error": "Quantities must be positive and unit costs valid to two decimal places."}, status=400)
        line_data.append((product_id, quantity, unit_cost))

    payload = get_auth_payload(request) or {}
    received_by = str(data.get("receivedBy", payload.get("email", "Staff"))).strip()[:200] or "Staff"
    try:
        with transaction.atomic():
            products_by_id = {
                product.id: product
                for product in Product.objects.select_for_update().select_related("store").filter(
                    pk__in=[line[0] for line in line_data]
                )
            }
            if len(products_by_id) != len(line_data):
                return JsonResponse({"error": "A selected product batch could not be found."}, status=404)
            if any(product.store_id != store.id for product in products_by_id.values()):
                return JsonResponse({"error": "All delivered batches must belong to the selected store."}, status=400)
            delivery = SupplierDelivery.objects.create(
                supplier=supplier,
                store=store,
                reference=reference,
                note=note,
                received_by=received_by,
            )
            for product_id, quantity, unit_cost in line_data:
                product = products_by_id[product_id]
                product.quantity += quantity
                product.initial_quantity = product.quantity
                product.cost_price = unit_cost
                product.supplier = supplier
                product.save(update_fields=["quantity", "initial_quantity", "cost_price", "supplier", "updated_at"])
                SupplierDeliveryItem.objects.create(
                    delivery=delivery,
                    product=product,
                    batch=product.batch,
                    product_name=product.name,
                    quantity=quantity,
                    unit_cost=unit_cost,
                )
    except IntegrityError:
        return JsonResponse({"error": "Unable to record the delivery. Please try again."}, status=409)
    return JsonResponse({"delivery": _serialize_delivery(delivery)}, status=201)
