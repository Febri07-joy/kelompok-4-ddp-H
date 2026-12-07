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

class AuthApiTests(TestCase):
    def post_json(self, url, payload):
        return self.client.post(
            url,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_register_me_update_profile_dan_logout(self):
        res = self.post_json(
            "/api/auth/register/",
            {
                "username": "mahasiswa1",
                "password": "secret123",
                "name": "Ani",
                "role": "buyer",
                "status": "Mahasiswa",
            },
        )
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.json()["authenticated"])

        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["profile"]["name"], "Ani")

        upd = self.post_json("/api/auth/profile/", {"name": "Ani Putri", "status": "Dosen"})
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["profile"]["name"], "Ani Putri")

        out = self.post_json("/api/auth/logout/", {})
        self.assertEqual(out.status_code, 200)
        self.assertFalse(self.client.get("/api/auth/me/").json()["authenticated"])

    def test_login_gagal_jika_password_salah(self):
        User.objects.create_user(username="user_uji", password="benar123")
        res = self.post_json(
            "/api/auth/login/",
            {"username": "user_uji", "password": "salah"},
        )
        self.assertEqual(res.status_code, 400)