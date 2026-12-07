from django.urls import path
from . import views

urlpatterns = [
    path("", views.home, name="home"),
    path("api/auth/me/", views.api_auth_me, name="api_auth_me"),
    path("api/auth/register/", views.api_auth_register, name="api_auth_register"),
    path("api/auth/login/", views.api_auth_login, name="api_auth_login"),
    path("api/auth/logout/", views.api_auth_logout, name="api_auth_logout"),
    path("api/auth/profile/", views.api_auth_profile, name="api_auth_profile"),
]