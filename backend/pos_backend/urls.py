from django.contrib import admin
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path

from accounts import views as account_views


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/accounts/", include("accounts.urls")),
    path("api/", include("accounts.management_urls")),
    path("api/company-profile/", account_views.company_profile, name="company-profile"),
    path("api/company-profile/logo/", account_views.company_logo, name="company-logo"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
