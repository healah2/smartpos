import json
import mimetypes
import re
from pathlib import Path

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.hashers import check_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db.models import Q
from django.http import FileResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from .api_auth import has_pos_role, is_admin_request
from .models import CompanyProfile, POSUser


User = get_user_model()
MAX_LOGO_SIZE = 5 * 1024 * 1024
ALLOWED_LOGO_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


def _serialize_company_profile(profile):
    return {
        "name": profile.name,
        "logoUrl": (
            f"/api/company-profile/logo?v={int(profile.updated_at.timestamp())}"
            if profile.logo
            else None
        ),
        "phone": profile.phone,
        "address": profile.address,
        "email": profile.email,
        "taxRegistrationNumber": profile.tax_registration_number,
        "businessType": profile.business_type,
    }


@csrf_exempt
@require_http_methods(["GET", "POST"])
def company_profile(request):
    if not is_admin_request(request):
        can_read_as_staff = request.method == "GET" and has_pos_role(
            request,
            {"MANAGER", "STOCKKEEPER", "CASHIER"},
        )
        if not can_read_as_staff:
            return JsonResponse({"error": "Admin authentication required."}, status=401)

    profile = CompanyProfile.objects.filter(pk=1).first()
    if request.method == "GET":
        return JsonResponse(
            {"profile": _serialize_company_profile(profile) if profile else None}
        )

    name = request.POST.get("name", "").strip()
    phone = request.POST.get("phone", "").strip()
    address = request.POST.get("address", "").strip()
    email = request.POST.get("email", "").strip().lower()
    tax_registration_number = request.POST.get("taxRegistrationNumber", "").strip()
    business_type = request.POST.get("businessType", "").strip()

    if not all((name, phone, address, email, tax_registration_number, business_type)):
        return JsonResponse({"error": "Complete all required company details."}, status=400)
    if len(name) > 200 or len(phone) > 40 or len(tax_registration_number) > 100:
        return JsonResponse({"error": "One or more company details are too long."}, status=400)
    try:
        validate_email(email)
    except ValidationError:
        return JsonResponse({"error": "Enter a valid company email address."}, status=400)
    if business_type not in CompanyProfile.BusinessType.values:
        return JsonResponse({"error": "Choose a valid business type."}, status=400)

    logo = request.FILES.get("logo")
    if logo:
        extension = Path(logo.name).suffix.lower()
        if (
            logo.size > MAX_LOGO_SIZE
            or extension not in ALLOWED_LOGO_TYPES
            or logo.content_type != ALLOWED_LOGO_TYPES.get(extension)
        ):
            return JsonResponse(
                {"error": "Logo must be a PNG, JPEG, or WebP image smaller than 5 MB."},
                status=400,
            )

    values = {
        "name": name,
        "phone": phone,
        "address": address,
        "email": email,
        "tax_registration_number": tax_registration_number,
        "business_type": business_type,
    }
    if profile is None:
        profile = CompanyProfile(pk=1, **values)
    else:
        for field, value in values.items():
            setattr(profile, field, value)

    previous_logo_name = profile.logo.name if profile.logo else ""
    if logo:
        profile.logo = logo
    profile.save()

    if logo and previous_logo_name and previous_logo_name != profile.logo.name:
        profile.logo.storage.delete(previous_logo_name)

    return JsonResponse({"profile": _serialize_company_profile(profile)})


@require_GET
def company_logo(request):
    profile = CompanyProfile.objects.filter(pk=1).first()
    if not profile or not profile.logo:
        return JsonResponse({"error": "Company logo not found."}, status=404)

    content_type = mimetypes.guess_type(profile.logo.name)[0] or "application/octet-stream"
    response = FileResponse(profile.logo.open("rb"), content_type=content_type)
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "public, max-age=3600"
    return response


@csrf_exempt
@require_POST
def register_admin(request):
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON request."}, status=400)

    full_name = str(data.get("fullName", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    name_parts = full_name.split(maxsplit=1)
    first_name = name_parts[0] if name_parts else ""
    last_name = name_parts[1] if len(name_parts) > 1 else ""

    if not full_name or len(full_name) < 3:
        return JsonResponse({"error": "Enter the administrator's full name."}, status=400)
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return JsonResponse({"error": "Enter a valid email address."}, status=400)
    if len(password) < 8:
        return JsonResponse({"error": "Password must be at least 8 characters."}, status=400)
    if User.objects.filter(username=email).exists() or User.objects.filter(email=email).exists():
        return JsonResponse({"error": "An account with this email already exists."}, status=409)

    try:
        validate_email(email)
        validate_password(password, user=None)
    except ValidationError as exc:
        return JsonResponse({"error": " ".join(exc.messages)}, status=400)

    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
        first_name=first_name,
        last_name=last_name,
        is_staff=True,
        is_superuser=True,
    )

    return JsonResponse(
        {
            "message": "Administrator account created successfully.",
            "user": {
                "id": user.id,
                "name": full_name,
                "email": user.email,
                "isAdmin": True,
            },
        },
        status=201,
    )


@csrf_exempt
@require_POST
def login_admin(request):
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"error": "Invalid JSON request."}, status=400)

    email = str(data.get("email", data.get("serviceNumber", ""))).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return JsonResponse({"error": "Email and password are required."}, status=400)

    user = authenticate(request, username=email, password=password)
    if user is not None:
        if not user.is_active:
            return JsonResponse({"error": "This account is inactive."}, status=403)

        return JsonResponse(
            {
                "message": "Login successful.",
                "user": {
                    "id": str(user.id),
                    "firstName": user.first_name or "POS",
                    "lastName": user.last_name or "Administrator",
                    "email": user.email,
                    "serviceNumber": user.username,
                    "rank": "Administrator",
                    "role": "ADMIN",
                    "accountType": "admin",
                    "phoneNumber": "",
                    "stationId": None,
                    "countyId": None,
                    "isActive": user.is_active,
                    "lastLogin": None,
                    "createdAt": None,
                    "updatedAt": None,
                    "station": None,
                    "county": None,
                },
            },
            status=200,
        )

    pos_user = (
        POSUser.objects.select_related("store")
        .filter(Q(email__iexact=email) | Q(username__iexact=email))
        .first()
    )
    if pos_user is None or not check_password(password, pos_user.password_hash):
        return JsonResponse({"error": "Invalid credentials."}, status=401)

    name_parts = pos_user.full_name.split(maxsplit=1)
    return JsonResponse(
        {
            "message": "Login successful.",
            "user": {
                "id": str(pos_user.id),
                "firstName": name_parts[0],
                "lastName": name_parts[1] if len(name_parts) > 1 else "",
                "email": pos_user.email,
                "serviceNumber": pos_user.username,
                "rank": pos_user.get_occupation_display(),
                "role": pos_user.occupation,
                "accountType": "staff",
                "occupation": pos_user.occupation,
                "phoneNumber": pos_user.phone,
                "storeId": pos_user.store_id,
                "storeName": pos_user.store.name if pos_user.store_id else None,
                "isActive": True,
                "lastLogin": None,
                "createdAt": None,
                "updatedAt": None,
                "stationId": None,
                "countyId": None,
                "station": None,
                "county": None,
            },
        },
        status=200,
    )
