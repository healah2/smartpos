import jwt
from django.conf import settings


def get_auth_payload(request):
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None

    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        return None


def is_admin_request(request):
    payload = get_auth_payload(request)
    return (
        payload is not None
        and payload.get("role") == "ADMIN"
        and payload.get("accountType", "admin") == "admin"
    )


def has_pos_role(request, allowed_roles):
    payload = get_auth_payload(request)
    if payload is None or payload.get("accountType") != "staff":
        return False

    occupation = payload.get("occupation")
    return payload.get("role") == occupation and occupation in allowed_roles
