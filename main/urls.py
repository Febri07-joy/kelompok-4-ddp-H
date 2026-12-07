from django.urls import path
from . import views

urlpatterns = [
    path("", views.home, name="home"),
    path("api/auth/me/", views.api_auth_me, name="api_auth_me"),
    path("api/auth/register/", views.api_auth_register, name="api_auth_register"),
    path("api/auth/login/", views.api_auth_login, name="api_auth_login"),
    path("api/auth/logout/", views.api_auth_logout, name="api_auth_logout"),
    path("api/auth/profile/", views.api_auth_profile, name="api_auth_profile"),
    path("api/state/", views.api_state, name="api_state"),
    path("api/shops/", views.api_create_shop, name="api_create_shop"),
    path("api/shops/<int:shop_id>/", views.api_update_shop, name="api_update_shop"),
    path("api/shops/<int:shop_id>/menu/", views.api_add_menu, name="api_add_menu"),
    path("api/shops/<int:shop_id>/menu/<int:item_id>/", views.api_update_menu, name="api_update_menu"),
    path("api/orders/", views.api_create_orders, name="api_create_orders"),
    path("api/orders/<int:order_id>/", views.api_update_order, name="api_update_order"),
    path("api/notices/read/", views.api_notices_read, name="api_notices_read"),
    path("api/notices/delete/", views.api_notices_delete, name="api_notices_delete"),
    path("api/shops/<int:shop_id>/menu/<int:item_id>/delete/", views.api_delete_menu, name="api_delete_menu"),
    path("api/orders/<int:order_id>/cancel/", views.api_cancel_order, name="api_cancel_order"),
]