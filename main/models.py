from django.contrib.auth.models import User
from django.db import models


class UserProfile(models.Model):
    ROLE_CHOICES = [
        ("buyer", "Pembeli"),
        ("seller", "Penjual"),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    name = models.CharField(max_length=100)
    status = models.CharField(max_length=50, default="Mahasiswa")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="buyer")
    photo = models.TextField(blank=True, default="")

    def __str__(self):
        return f"{self.name} ({self.get_role_display()})"


class Shop(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="shops")
    name = models.CharField(max_length=100)
    category = models.CharField(max_length=100, default="Kantin")
    photo = models.TextField(blank=True, default="")
    qr = models.TextField(blank=True, default="")
    emoji = models.CharField(max_length=16, default="🏪")
    closed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class MenuItem(models.Model):
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="items")
    name = models.CharField(max_length=100)
    price = models.PositiveIntegerField()
    desc = models.CharField(max_length=200, blank=True, default="")
    photo = models.TextField(blank=True, default="")
    promo = models.CharField(max_length=120, blank=True, default="")
    emoji = models.CharField(max_length=16, default="🍽️")
    soldOut = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} - {self.shop.name}"


class Order(models.Model):
    STATUS_CHOICES = [
        ("Pesanan baru", "Pesanan baru"),
        ("Sedang disiapkan", "Sedang disiapkan"),
        ("Siap diambil", "Siap diambil"),
        ("Diterima", "Diterima"),
        ("Selesai", "Selesai"),
    ]

    PAYMENT_METHOD_CHOICES = [
        ("Tunai", "Tunai"),
        ("QRIS", "QRIS"),
    ]

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="orders")
    buyer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="orders")
    buyer_name = models.CharField(max_length=100)
    buyer_photo = models.TextField(blank=True, default="")
    note = models.TextField(blank=True, default="")
    items = models.JSONField(default=list)
    ratings = models.JSONField(blank=True, default=dict)
    total = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=50, choices=STATUS_CHOICES, default="Pesanan baru")
    payment = models.CharField(max_length=60, default="Bayar saat ambil")
    payment_method = models.CharField(
        max_length=20, choices=PAYMENT_METHOD_CHOICES, default="Tunai"
    )
    eta_minutes = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Order #{self.id} - {self.shop.name} ({self.buyer_name})"


class Notice(models.Model):
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notices")
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, null=True, blank=True, related_name="notices"
    )
    buyer_name = models.CharField(max_length=100, blank=True, default="")
    buyer_photo = models.TextField(blank=True, default="")
    title = models.CharField(max_length=150)
    body = models.TextField(blank=True, default="")
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.title} -> {self.recipient.username}"