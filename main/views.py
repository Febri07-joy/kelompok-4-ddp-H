import json
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import MenuItem, Notice, Order, Shop, UserProfile


def format_time(dt):
    if not dt:
        return ""
    return timezone.localtime(dt).strftime("%H:%M")


def serialize_profile(user):
    profile, _ = UserProfile.objects.get_or_create(
        user=user,
        defaults={
            "name": user.get_full_name() or user.username,
            "status": "Mahasiswa",
            "role": "buyer",
        },
    )
    return {
        "uid": str(user.id),
        "username": user.username,
        "name": profile.name,
        "status": profile.status,
        "type": profile.role,
        "photo": profile.photo,
    }


def serialize_menu(item):
    stars = [r[str(item.id)] for r in Order.objects.filter(shop_id=item.shop_id).values_list("ratings", flat=True) if str(item.id) in r]
    return {
        "soldOut": item.soldOut,
        "ratingCount": len(stars),
        "ratingAvg": round(sum(stars) / len(stars), 1) if stars else 0,
        "id": str(item.id),
        "name": item.name,
        "price": item.price,
        "desc": item.desc,
        "photo": item.photo,
        "promo": item.promo,
        "emoji": item.emoji,
    }


def serialize_shop(shop):
    owner_profile = getattr(shop.owner, "profile", None)
    owner_name = owner_profile.name if owner_profile else shop.owner.username
    return {
        "id": str(shop.id),
        "ownerId": str(shop.owner_id),
        "owner": owner_name,
        "name": shop.name,
        "category": shop.category,
        "photo": shop.photo,
        "qr": shop.qr,
        "closed": shop.closed,
        "emoji": shop.emoji,
        "items": [serialize_menu(item) for item in shop.items.all().order_by("id")],
    }


def serialize_order(order):
    return {
        "ratings": order.ratings,
        "id": str(order.id),
        "shopId": str(order.shop_id),
        "ownerId": str(order.shop.owner_id),
        "shop": order.shop.name,
        "shopPhoto": order.shop.photo,
        "buyer": order.buyer_name,
        "buyerId": str(order.buyer_id),
        "buyerPhoto": order.buyer_photo,
        "note": order.note,
        "items": order.items or [],
        "total": order.total,
        "status": order.status,
        "payment": order.payment,
        "paymentMethod": order.payment_method,
        "etaMinutes": order.eta_minutes,
        "time": format_time(order.created_at),
    }


def serialize_notice(notice):
    return {
        "id": str(notice.id),
        "recipientUid": str(notice.recipient_id),
        "orderId": str(notice.order_id) if notice.order_id else "",
        "buyerName": notice.buyer_name,
        "buyer": notice.buyer_name,
        "buyerPhoto": notice.buyer_photo,
        "title": notice.title,
        "body": notice.body,
        "text": f"{notice.title} — {notice.body}" if notice.body else notice.title,
        "read": notice.read,
        "time": format_time(notice.created_at),
    }


def parse_json(request):
    try:
        return json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return None


@ensure_csrf_cookie
def home(request):
    return render(request, "index.html")


@ensure_csrf_cookie
@require_GET
def api_auth_me(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False})
    return JsonResponse({"authenticated": True, "profile": serialize_profile(request.user)})


@require_POST
def api_auth_register(request):
    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    name = str(data.get("name", "")).strip() or username
    status = str(data.get("status", "Mahasiswa")).strip() or "Mahasiswa"
    role = str(data.get("role", "buyer")).strip()

    if len(username) < 3:
        return JsonResponse({"error": "Username minimal 3 karakter."}, status=400)
    if len(password) < 4:
        return JsonResponse({"error": "Password minimal 4 karakter."}, status=400)
    if role not in ("buyer", "seller"):
        role = "buyer"
    if User.objects.filter(username=username).exists():
        return JsonResponse({"error": "Username sudah dipakai. Pilih username lain."}, status=400)

    user = User.objects.create_user(username=username, password=password)
    UserProfile.objects.create(user=user, name=name, status=status, role=role)
    login(request, user)
    return JsonResponse({"authenticated": True, "profile": serialize_profile(user)}, status=201)


@require_POST
def api_auth_login(request):
    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    username = str(data.get("username", "")).strip()
    password = str(data.get("password", ""))
    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({"error": "Username atau password salah."}, status=400)

    login(request, user)
    return JsonResponse({"authenticated": True, "profile": serialize_profile(user)})


@require_POST
def api_auth_logout(request):
    logout(request)
    return JsonResponse({"ok": True})


@require_POST
def api_auth_profile(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    profile, _ = UserProfile.objects.get_or_create(
        user=request.user,
        defaults={"name": request.user.username},
    )
    if "name" in data and str(data["name"]).strip():
        profile.name = str(data["name"]).strip()[:100]
    if "status" in data and str(data["status"]).strip():
        profile.status = str(data["status"]).strip()[:50]
    if "photo" in data:
        profile.photo = str(data["photo"] or "")
    if data.get("type") in ("buyer", "seller"):
        profile.role = data["type"]
    profile.save()

    return JsonResponse({"ok": True, "profile": serialize_profile(request.user)})


@require_GET
def api_state(request):
    shops = Shop.objects.select_related("owner", "owner__profile").prefetch_related("items").order_by("id")
    orders = []
    notices = []
    if request.user.is_authenticated:
        order_qs = Order.objects.select_related("shop", "buyer").filter(
            Q(buyer=request.user) | Q(shop__owner=request.user)
        )
        orders = [serialize_order(o) for o in order_qs]
        notice_qs = Notice.objects.filter(recipient=request.user)
        notices = [serialize_notice(n) for n in notice_qs]

    return JsonResponse({
        "shops": [serialize_shop(s) for s in shops],
        "orders": orders,
        "notices": notices,
    })


@require_POST
def api_create_shop(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)
    if Shop.objects.filter(owner=request.user).exists():
        return JsonResponse({"error": "Akun ini sudah memiliki warung."}, status=400)

    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    name = str(data.get("name", "")).strip()
    if not name:
        return JsonResponse({"error": "Nama warung wajib diisi."}, status=400)

    shop = Shop.objects.create(
        owner=request.user,
        name=name[:100],
        category=(str(data.get("category", "Kantin")).strip() or "Kantin")[:100],
        photo=str(data.get("photo", "") or ""),
        qr=str(data.get("qr", "") or ""),
        emoji=str(data.get("emoji", "🏪") or "🏪")[:16],
    )
    return JsonResponse({"id": str(shop.id), "shop": serialize_shop(shop)}, status=201)


@require_POST
def api_update_shop(request, shop_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    shop = get_object_or_404(Shop, id=shop_id, owner=request.user)
    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    if "name" in data and str(data["name"]).strip():
        shop.name = str(data["name"]).strip()[:100]
    if "category" in data:
        shop.category = (str(data["category"]).strip() or "Kantin")[:100]
    if "photo" in data:
        shop.photo = str(data["photo"] or "")
    if "qr" in data:
        shop.qr = str(data["qr"] or "")
    if "closed" in data:
        shop.closed = bool(data["closed"])
    shop.save()
    return JsonResponse({"ok": True, "shop": serialize_shop(shop)})


@require_POST
def api_add_menu(request, shop_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    shop = get_object_or_404(Shop, id=shop_id, owner=request.user)
    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    name = str(data.get("name", "")).strip()
    try:
        price = int(data.get("price", 0))
    except (TypeError, ValueError):
        price = 0
    if not name or price <= 0:
        return JsonResponse({"error": "Nama menu dan harga yang valid wajib diisi."}, status=400)

    item = MenuItem.objects.create(
        shop=shop,
        name=name[:100],
        price=price,
        desc=str(data.get("desc", "") or "").strip()[:200],
        photo=str(data.get("photo", "") or ""),
        promo=str(data.get("promo", "") or "").strip()[:120],
        emoji=str(data.get("emoji", "🍽️") or "🍽️")[:16],
    )
    return JsonResponse({"id": str(item.id), "item": serialize_menu(item)}, status=201)


@require_POST
def api_update_menu(request, shop_id, item_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    shop = get_object_or_404(Shop, id=shop_id, owner=request.user)
    item = get_object_or_404(MenuItem, id=item_id, shop=shop)
    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    if "name" in data and str(data["name"]).strip():
        item.name = str(data["name"]).strip()[:100]
    if "price" in data:
        try:
            price = int(data["price"])
            if price > 0:
                item.price = price
        except (TypeError, ValueError):
            pass
    if "desc" in data:
        item.desc = str(data["desc"] or "").strip()[:200]
    if "promo" in data:
        item.promo = str(data["promo"] or "").strip()[:120]
    if "photo" in data:
        item.photo = str(data["photo"] or "")
    if "soldOut" in data:
        item.soldOut = bool(data["soldOut"])
    item.save()
    return JsonResponse({"ok": True, "item": serialize_menu(item)})


@require_POST
def api_create_orders(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    data = parse_json(request)
    if data is None or not isinstance(data.get("orders"), list):
        return JsonResponse({"error": "Data pesanan tidak valid."}, status=400)

    profile = serialize_profile(request.user)
    created_ids = []

    for entry in data["orders"]:
        shop = get_object_or_404(Shop, id=entry.get("shopId"))
        items = entry.get("items") or []
        if shop.closed or shop.items.filter(soldOut=True, id__in=[i.get("itemId") for i in items]).exists():
            return JsonResponse({"error": "Warung tutup atau menu habis."}, status=400)
        total = sum(int(i.get("price", 0)) * int(i.get("qty", 0)) for i in items)
        allowed_methods = ("Tunai", "QRIS")
        payment_method = str(entry.get("paymentMethod", "Tunai")).strip()
        if payment_method not in allowed_methods:
            payment_method = "Tunai"

        if payment_method == "QRIS":
            if not entry.get("qrisConfirmed"):
                return JsonResponse(
                    {"error": "Konfirmasi pembayaran QRIS terlebih dahulu sebelum mengirim pesanan."},
                    status=400,
                )
            payment = "Menunggu konfirmasi penjual"
        else:
            payment = "Bayar saat ambil"

        order = Order.objects.create(
            shop=shop,
            buyer=request.user,
            buyer_name=(str(entry.get("buyer", "")).strip() or profile["name"])[:100],
            buyer_photo=str(entry.get("buyerPhoto", "") or profile["photo"]),
            note=str(entry.get("note", "") or "")[:300],
            items=items,
            total=total,
            status="Pesanan baru",
            payment=payment,
            payment_method=payment_method,
        )
        created_ids.append(str(order.id))

        summary = ", ".join(f"{int(i.get('qty', 0))}× {i.get('name', '')}" for i in items)
        Notice.objects.create(
            recipient=shop.owner,
            order=order,
            buyer_name=order.buyer_name,
            buyer_photo=order.buyer_photo,
            title=f"Pesanan baru dari {order.buyer_name}",
            body=f"{summary} · Total Rp{total:,}".replace(",", "."),
        )
        Notice.objects.create(
            recipient=request.user,
            order=order,
            buyer_name=order.buyer_name,
            title="Pesanan diterima",
            body=f"Pesananmu di {shop.name} sudah dikirim ke penjual.",
        )

    return JsonResponse({"ids": created_ids}, status=201)


@require_POST
def api_update_order(request, order_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    order = get_object_or_404(Order.objects.select_related("shop", "buyer"), id=order_id)
    is_buyer = order.buyer_id == request.user.id
    is_seller = order.shop.owner_id == request.user.id
    if not (is_buyer or is_seller):
        return JsonResponse({"error": "Kamu tidak punya izin mengubah pesanan ini."}, status=403)

    data = parse_json(request)
    if data is None:
        return JsonResponse({"error": "Format data tidak valid."}, status=400)

    if isinstance(data.get("ratings"), dict) and is_buyer and order.status in ("Siap diambil", "Selesai"):
        order.ratings = {str(k): n for k, n in data["ratings"].items() if n in (1, 2, 3, 4, 5)}

    if "payment" in data:
        new_payment = str(data["payment"])
        if new_payment == "Menunggu konfirmasi penjual" and is_buyer:
            order.payment = new_payment
            Notice.objects.create(
                recipient=order.shop.owner,
                order=order,
                buyer_name=order.buyer_name,
                buyer_photo=order.buyer_photo,
                title=f"Pembayaran dari {order.buyer_name}",
                body=f"Pembeli mengabarkan sudah membayar pesanan di {order.shop.name}.",
            )
        elif new_payment == "Dikonfirmasi penjual" and is_seller:
            order.payment = new_payment
            Notice.objects.create(
                recipient=order.buyer,
                order=order,
                buyer_name=order.buyer_name,
                title="Pembayaran dikonfirmasi",
                body=f"Pembayaran pesananmu di {order.shop.name} telah dikonfirmasi.",
            )

    if "etaMinutes" in data and is_seller:
        try:
            eta = int(data["etaMinutes"])
            if eta > 0:
                order.eta_minutes = eta
                Notice.objects.create(
                    recipient=order.buyer,
                    order=order,
                    buyer_name=order.buyer_name,
                    title="⏱ Estimasi siap pesanan",
                    body=f"Pesananmu dari {order.shop.name} diperkirakan siap dalam {eta} menit.",
                )
        except (TypeError, ValueError):
            pass

    if "status" in data and is_seller:
        new_status = str(data["status"])
        if new_status in ("Pesanan baru", "Diterima", "Sedang disiapkan", "Siap diambil", "Selesai"):
            order.status = new_status
            if new_status == "Diterima":
                Notice.objects.create(
                    recipient=order.buyer,
                    order=order,
                    buyer_name=order.buyer_name,
                    title="Pesanan diterima penjual",
                    body=f"Warung {order.shop.name} sudah menerima pesananmu.",
                )
            elif new_status == "Siap diambil":
                Notice.objects.create(
                    recipient=order.buyer,
                    order=order,
                    buyer_name=order.buyer_name,
                    title="Pesananmu telah selesai",
                    body=f"Pesanan dari {order.shop.name} sudah selesai dan siap diambil di kantin.",
                )

    order.save()
    return JsonResponse({
        "ok": True,
        "order": serialize_order(order),
        "push": {"results": [{"stored": True, "sent": 0}]},
    })


@require_POST
def api_notices_read(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)
    data = parse_json(request) or {}
    ids = [int(x) for x in data.get("ids", []) if str(x).isdigit()]
    if ids:
        Notice.objects.filter(recipient=request.user, id__in=ids).update(read=True)
    return JsonResponse({"ok": True})


@require_POST
def api_notices_delete(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)
    data = parse_json(request) or {}
    ids = [int(x) for x in data.get("ids", []) if str(x).isdigit()]
    if ids:
        Notice.objects.filter(recipient=request.user, id__in=ids).delete()
    return JsonResponse({"ok": True})

@require_POST
def api_delete_menu(request, shop_id, item_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    shop = get_object_or_404(Shop, id=shop_id, owner=request.user)
    item = get_object_or_404(MenuItem, id=item_id, shop=shop)
    item.delete()
    return JsonResponse({"ok": True})

@require_POST
def api_cancel_order(request, order_id):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Silakan login terlebih dahulu."}, status=401)

    order = get_object_or_404(Order.objects.select_related("shop"), id=order_id, buyer=request.user)
    if order.status != "Pesanan baru":
        return JsonResponse(
            {"error": "Pesanan tidak bisa dibatalkan karena sudah diproses penjual."},
            status=400,
        )

    Notice.objects.create(
        recipient=order.shop.owner,
        buyer_name=order.buyer_name,
        buyer_photo=order.buyer_photo,
        title=f"Pesanan dibatalkan oleh {order.buyer_name}",
        body=f"Pesanan #{order.id} di {order.shop.name} telah dibatalkan pembeli.",
    )
    order.delete()
    return JsonResponse({"ok": True})