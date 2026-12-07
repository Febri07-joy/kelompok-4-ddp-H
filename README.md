# Pacil Food

Aplikasi web pemesanan makanan kantin berbasis Django dengan dukungan akun pembeli dan penjual (warung), pengelolaan menu, pelacakan status pesanan, notifikasi, serta panel Django Admin.

## Fitur Utama
- **Autentikasi Pengguna:** Daftar, masuk, keluar, dan ubah profil (Pembeli & Penjual) berbasis Django Auth.
- **Manajemen Warung & Menu (Penjual):** Buat/ubah profil warung, unggah QR pembayaran, serta tambah, ubah, dan hapus menu.
- **Pencarian & Pemesanan (Pembeli):** Cari menu, filter makanan/minuman, urutkan harga, buat pesanan dengan catatan, konfirmasi pembayaran, dan batalkan pesanan baru.
- **Notifikasi & Status Pesanan:** Pembaruan status pesanan (`Pesanan baru`, `Sedang disiapkan`, `Siap diambil`) beserta estimasi waktu siap.
- **Django Admin:** Pengelolaan data `UserProfile`, `Shop` (dengan daftar `MenuItem` inline), `Order`, dan `Notice`.

## Cara Menjalankan di Lokal
1. Aktifkan *virtual environment*:
   ```bash
   source env/Scripts/activate
   