# Dashboard Admin/Carik SIKELURAH

Dashboard tersedia di `/admin` setelah migrasi database dijalankan.

## Membuat akun pertama

Jalankan migrasi, lalu buat akun super admin:

```bash
npm run db:setup
npm run admin:create
```

Isi nama, email, peran `super_admin`, dan kata sandi minimal 10 karakter. Setelah masuk, super admin dapat menambah akun admin, Carik, petugas, dan pejabat dari menu **Pengguna**.

Mode demo `DATA_STORE=memory` menyediakan akun contoh dari `ADMIN_DEMO_EMAIL` dan `ADMIN_DEMO_PASSWORD`. Akun demo ini tidak berlaku pada mode MySQL/produksi.

## Peran

- **Super Admin**: semua menu, termasuk pengelolaan pengguna.
- **Admin**: permohonan, koreksi, pejabat, layanan, profil, pengaduan, dan data penduduk privat.
- **Carik**: hak operasional yang sama dengan admin pada tahap ini.
- **Petugas**: permohonan, status, koreksi, dan pengaduan.
- **Pejabat**: melihat permohonan; tidak mengubah status/koreksi melalui dashboard umum.

## Alur permohonan

1. Petugas membuka daftar permohonan dan memeriksa data serta dokumen persyaratan.
2. Status diubah dengan catatan untuk warga dan catatan internal.
3. Bila data salah, petugas melakukan koreksi. Sistem mencatat nilai lama, nilai baru, alasan, petugas, dan membuat PDF draft versi baru.
4. Admin/Carik memilih pejabat aktif yang berwenang.
5. Status menjadi **Menunggu tanda tangan**.
6. Pejabat melakukan TTE sendiri melalui PSrE. Admin tidak boleh menandatangani atas nama pejabat dan aplikasi tidak menyimpan passphrase/OTP/kunci privat pejabat.

Selama PSrE belum terintegrasi, permintaan tanda tangan dicatat sebagai belum terintegrasi dan dokumen tetap draft.

## Data penduduk privat

Menu **Penduduk** hanya untuk super admin, admin, dan Carik. Pencarian dapat memakai NIK tepat atau dusun, maksimal 50 hasil. Nama didekripsi untuk petugas berwenang, NIK ditampilkan tersamar, dan setiap pencarian dicatat dalam audit log.

## Keamanan

- Kata sandi disimpan dengan hash scrypt.
- Sesi disimpan di server; cookie `HttpOnly` dan `SameSite=Lax`, serta `Secure` pada mode production.
- Formulir dashboard dilindungi token CSRF.
- Login dibatasi setelah lima kegagalan.
- Unduhan dokumen persyaratan/draft memerlukan login dan dicatat dalam audit log.
- Gunakan HTTPS dan kata sandi unik untuk setiap petugas di produksi.
