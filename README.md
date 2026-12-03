Pacil Food (versi Django minimal)

Menjalankan lokal di Windows PowerShell:

1. python -m venv .venv
2. .venv\Scripts\Activate.ps1
3. pip install -r requirements.txt
4. python manage.py migrate
5. python manage.py runserver
6. Buka http://127.0.0.1:8000

Deploy pada layanan yang mendukung Procfile:

- Build/install: pip install -r requirements.txt
- Start command: Procfile akan menjalankan migrasi, mengumpulkan aset statis,
  lalu menjalankan Gunicorn.
- Atur DJANGO_SECRET_KEY dengan nilai rahasia acak.
- Atur DJANGO_ALLOWED_HOSTS ke hostname aplikasi, dipisahkan koma.
- Pada layanan yang filesystem-nya sementara, file SQLite dapat hilang saat
  instance diganti. Database terkelola diperlukan agar data deploy persisten.

Versi awal ini menggunakan SQLite di sisi Django, tetapi data katalog/pesanan
aplikasi masih disimpan di localStorage browser. Firebase dan push notification
belum digunakan.
