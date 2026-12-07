# 360Dialog WhatsApp Sandbox

Panduan ini untuk uji coba chatbot SIKELURAH dari WhatsApp asli ketika verifikasi Meta belum selesai dan console Twilio baru pada akun Reyes tidak menampilkan field custom webhook/Inbound/Auto-Reply.

360Dialog Sandbox hanya untuk demo/pengujian. Nomornya bukan nomor resmi Kalurahan Kanigoro, hanya penerima tetap yang terhubung ke API key sandbox yang dapat diuji, dan batas dokumentasi terbaru adalah 25 pesan sandbox. Untuk layanan resmi tetap gunakan WhatsApp Cloud API Meta/WABA dan nomor resmi kalurahan setelah verifikasi selesai.

## 1. Minta API key sandbox

Dari WhatsApp pribadi penguji, kirim pesan berikut persis dengan huruf besar:

```text
START
```

ke nomor sandbox 360Dialog:

```text
+55 11 4673-3492
```

Tautan cepat:

```text
https://wa.me/551146733492?text=START
```

360Dialog akan membalas API key sandbox ke nomor WhatsApp yang mengirim `START`. Simpan API key hanya di file `.env` lokal. Jangan kirim API key ke chat, screenshot, GitHub, atau orang lain.

## 2. Siapkan SIKELURAH v1.6

Ekstrak paket SIKELURAH v1.6, lalu masuk folder dalam `sikelurah` yang berisi `package.json`.

Di Windows PowerShell:

```powershell
cd C:\sikelurah-v1.6-360dialog-sandbox\sikelurah
npm install
```

Salin `.env` dari versi lokal sebelumnya bila ada agar pengaturan database dan `ENCRYPTION_KEY` tidak hilang. Bila belum ada:

```powershell
copy .env.example .env
```

Sesuaikan database XAMPP/MySQL dan `ENCRYPTION_KEY`, lalu:

```powershell
npm run db:setup
npm run dev
```

Buka `http://localhost:3000/bot-whatsapp` untuk memastikan server lokal berjalan.

## 3. Buat tunnel HTTPS sementara

Webhook 360Dialog harus dapat mengakses SIKELURAH melalui HTTPS publik. Untuk uji lokal, buat tunnel sementara ke `localhost:3000`, misalnya Cloudflare Quick Tunnel:

```powershell
cloudflared tunnel --url http://localhost:3000
```

Catat alamat tunnel, misalnya:

```text
https://contoh-acak.trycloudflare.com
```

Selama tunnel aktif, aplikasi lokal termasuk halaman login petugas dapat diakses siapa pun yang mengetahui alamat tunnel. Jangan sebarkan alamatnya, gunakan kata sandi admin yang kuat, dan matikan tunnel setelah pengujian selesai.

## 4. Isi `.env`

Isi konfigurasi berikut di `.env` lokal. Ganti alamat tunnel dan API key dengan milik penguji sendiri:

```dotenv
APP_URL=https://contoh-acak.trycloudflare.com
D360_MODE=sandbox
D360_API_KEY=isi-api-key-dari-360dialog
D360_API_BASE_URL=https://waba-sandbox.360dialog.io/v1
D360_WEBHOOK_SECRET=buat-secret-acak-sendiri
```

`D360_WEBHOOK_SECRET` opsional tetapi disarankan. Script pengaturan webhook akan mengirimkannya sebagai header autentikasi Basic, dan SIKELURAH akan menolak webhook yang tidak membawa header yang benar.

Setelah `.env` diubah, restart SIKELURAH:

```powershell
npm run dev
```

## 5. Atur webhook 360Dialog

Jalankan script dari folder dalam `sikelurah`:

```powershell
npm run d360:webhook -- https://contoh-acak.trycloudflare.com/webhooks/360dialog/whatsapp
```

Script membaca `D360_API_KEY` dari `.env`, memvalidasi URL wajib HTTPS, lalu mengirim `POST https://waba-sandbox.360dialog.io/v1/configs/webhook` dengan header `D360-API-KEY`. Script tidak mencetak API key.

Bila alamat tunnel berubah, ulangi langkah ini dengan alamat tunnel baru dan samakan `APP_URL` di `.env`, lalu restart server.

## 6. Uji dari WhatsApp

Kirim pesan ke nomor sandbox 360Dialog `+55 11 4673-3492`:

```text
MENU
Saya mau membuat surat domisili
Syarat SKTM apa saja?
```

Bot SIKELURAH membalas menu enam layanan atau jawaban layanan dengan tombol/tautan menuju halaman website SIKELURAH di alamat tunnel.

Untuk cek status, buat pengajuan uji di website dengan nomor WhatsApp penguji yang sama, lalu kirim kode registrasinya ke bot:

```text
SKL-ABCD-1234
```

Status hanya ditampilkan bila nomor pengirim WhatsApp sama dengan nomor saat pengajuan.

Ingat batas sandbox terbaru 25 pesan. Gunakan pesan uji seperlunya: menu, satu layanan, satu pertanyaan syarat, dan satu cek status sudah cukup untuk membuktikan alur.

## 7. Keamanan dan batasan

- API key sandbox hanya disimpan di `.env` lokal, tidak masuk GitHub/ZIP, dan tidak dikirim ke chat.
- Jangan mengirim NIK, nomor KK, tanggal lahir, atau dokumen pribadi ke bot sandbox.
- Sandbox hanya untuk penerima tetap penguji, bukan untuk warga umum.
- Alamat tunnel bersifat publik selama aktif; matikan setelah demo dan jangan sebarkan.
- Bila API key bocor, minta/buat ulang akses sandbox sesuai arahan 360Dialog dan ganti `.env` lokal.
- Setelah verifikasi Meta selesai, pindah ke WhatsApp Cloud API resmi dengan nomor kalurahan. Adapter 360Dialog Sandbox tidak menggantikan WABA/nomor resmi untuk produksi.

## 8. Pemecahan masalah

- Bot tidak membalas: pastikan server SIKELURAH berjalan, tunnel masih aktif, `APP_URL` sama dengan alamat tunnel, dan script `npm run d360:webhook` sudah dijalankan ulang setelah tunnel berubah.
- Error `D360_API_KEY wajib diatur`: isi `D360_API_KEY` di `.env`, pastikan `D360_MODE=sandbox`, lalu restart server.
- Webhook ditolak 403: `D360_WEBHOOK_SECRET` di `.env` berubah setelah webhook diatur. Jalankan ulang script webhook agar header autentikasi diperbarui.
- Tautan layanan membuka localhost: `APP_URL` belum diganti ke alamat tunnel atau server belum direstart.
- Pesan berhenti terkirim: batas 25 pesan sandbox mungkin tercapai atau penerima tidak lagi terhubung ke API key sandbox.
