import json
from django.contrib.auth.models import User
from django.test import TestCase

from .models import MenuItem, Notice, Order, Shop, UserProfile


class ModelTests(TestCase):
    def setUp(self):
        self.seller = User.objects.create_user(username="penjual_test", password="password123")
        self.buyer = User.objects.create_user(username="pembeli_test", password="password123")
        self.seller_profile = UserProfile.objects.create(
            user=self.seller, name="Ibu Kantin", status="Penjual kantin", role="seller"
        )
        self.buyer_profile = UserProfile.objects.create(
            user=self.buyer, name="Budi", status="Mahasiswa", role="buyer"
        )
        self.shop = Shop.objects.create(
            owner=self.seller, name="Warung Pacil", category="Makanan Berat"
        )
        self.menu = MenuItem.objects.create(
            shop=self.shop, name="Nasi Goreng", price=18000, desc="Pedas sedang"
        )

    def test_shop_dan_menu_terhubung(self):
        self.assertEqual(self.shop.owner, self.seller)
        self.assertEqual(self.shop.items.count(), 1)
        self.assertEqual(self.shop.items.first().name, "Nasi Goreng")

    def test_order_dan_notice_tersimpan(self):
        order = Order.objects.create(
            shop=self.shop,
            buyer=self.buyer,
            buyer_name="Budi",
            items=[{"name": "Nasi Goreng", "price": 18000, "qty": 2}],
            total=36000,
            status="Pesanan baru",
            payment="Bayar saat ambil",
        )
        notice = Notice.objects.create(
            recipient=self.seller,
            order=order,
            buyer_name="Budi",
            title="Pesanan baru",
            body="2x Nasi Goreng",
        )
        self.assertEqual(order.total, 36000)
        self.assertFalse(notice.read)
        self.assertEqual(notice.order, order)