from django.contrib import admin
from .models import MenuItem, Notice, Order, Shop, UserProfile


class MenuItemInline(admin.TabularInline):
    model = MenuItem
    extra = 0
    fields = ("name", "price", "promo", "desc")


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "name", "role", "status")
    list_filter = ("role", "status")
    search_fields = ("user__username", "name")


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "owner", "created_at")
    search_fields = ("name", "category", "owner__username")
    inlines = [MenuItemInline]


@admin.register(MenuItem)
class MenuItemAdmin(admin.ModelAdmin):
    list_display = ("name", "shop", "price", "promo")
    list_filter = ("shop",)
    search_fields = ("name", "shop__name")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("id", "shop", "buyer_name", "total", "payment_method", "status", "payment", "created_at")
    list_filter = ("status", "payment", "payment_method", "shop")
    search_fields = ("buyer_name", "shop__name", "note")


@admin.register(Notice)
class NoticeAdmin(admin.ModelAdmin):
    list_display = ("title", "recipient", "order", "read", "created_at")
    list_filter = ("read",)
    search_fields = ("title", "body", "recipient__username")