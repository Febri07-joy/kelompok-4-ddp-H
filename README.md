Pacil Food (versi Django minimal)

Jalankan aplikasi secara lokal:

1. python -m venv .venv
2. .venv\Scripts\Activate.ps1  (Windows PowerShell)
3. pip install -r requirements.txt
4. python manage.py runserver
5. Buka http://127.0.0.1:8000

Untuk macOS/Linux, aktifkan virtualenv dengan: source .venv/bin/activate

Versi awal ini memakai Django untuk menyajikan aplikasi. Firebase dan push notification
belum digunakan. Data menu, profil, dan pesanan disimpan di localStorage browser,
sehingga hanya tersedia di browser/perangkat yang sama.
