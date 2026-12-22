from django.urls import path

from . import views


urlpatterns = [
    path("register/", views.register_admin, name="register-admin"),
    path("login/", views.login_admin, name="login-admin"),
]
