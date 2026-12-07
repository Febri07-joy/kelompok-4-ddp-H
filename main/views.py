import json
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import UserProfile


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