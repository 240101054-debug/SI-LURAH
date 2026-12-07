# Twilio WhatsApp Sandbox untuk Uji Coba SIKELURAH

Twilio WhatsApp Sandbox adalah jalur **uji coba/demo resmi** agar chatbot SIKELURAH dapat dicoba dari WhatsApp asli ketika nomor tes Meta belum bisa mengirim pesan karena verifikasi bisnis Meta belum selesai.

Sandbox ini **bukan nomor resmi Kalurahan Kanigoro**, bukan pengganti Meta WhatsApp Cloud API untuk produksi, dan tidak boleh diumumkan sebagai nomor layanan resmi kalurahan. Untuk layanan resmi jangka panjang, SIKELURAH tetap diarahkan memakai nomor resmi kalurahan melalui Meta WhatsApp Cloud API setelah akun, WABA, nomor, domain, dan verifikasi bisnis siap.

## Cara kerja

1. Pengguna membuat akun Twilio.
2. Pengguna membuka WhatsApp Sandbox Twilio dan mengirim kode join, misalnya `join <kata-sandi-sandbox>`, dari WhatsApp pribadi ke nomor sandbox Twilio yang ditampilkan di dashboard.
3. SIKELURAH dijalankan di laptop/server uji.
4. Tunnel HTTPS sementara meneruskan webhook Twilio ke SIKELURAH lokal.
5. Twilio mengirim pesan masuk ke `POST /webhooks/twilio/whatsapp`.
6. SIKELURAH membalas dengan TwiML berisi menu enam layanan, jawaban AI lokal, tautan layanan, atau status kode `SKL-XXXX-XXXX`.

Balasan sandbox berupa teks dan tautan. Tombol/list interaktif Meta tidak dipakai pada jalur Twilio Sandbox ini.

## 1. Buat akun dan buka WhatsApp Sandbox

1. Buka situs Twilio dan buat akun uji coba.
2. Selesaikan verifikasi email/nomor yang diminta Twilio.
3. Masuk ke Twilio Console.
4. Buka menu **Messaging**.
5. Pilih **Try it out**.
6. Pilih **WhatsApp**.
7. Twilio menampilkan nomor sandbox dan kode join khusus akun tersebut.
8. Dari WhatsApp pribadi yang akan dipakai pengujian, kirim pesan join persis seperti yang ditampilkan Twilio ke nomor sandbox tersebut.
9. Tunggu balasan Twilio yang menyatakan nomor sudah terhubung ke sandbox.

Jangan membagikan kode join, Account SID, atau Auth Token ke chat publik, GitHub, screenshot, atau paket proyek.

## 2. Jalankan SIKELURAH lokal

Masuk ke folder aplikasi yang berisi `package.json`, misalnya di Windows:

```powershell
cd C:\sikelurah-v1.5-twilio-sandbox\sikelurah
npm install
copy .env.example .env
```

Sesuaikan `.env` untuk database lokal seperti panduan README. Untuk demo cepat tanpa database:

```powershell
$env:DATA_STORE='memory'
npm run dev
```

Mode memory hanya untuk demo. Pengajuan dan status hilang saat server dimulai ulang. Untuk menguji cek status dari pengajuan nyata di laptop, gunakan MySQL/XAMPP dan jalankan `npm run db:setup` terlebih dahulu.

Pastikan aplikasi lokal terbuka:

```text
http://localhost:3000
http://localhost:3000/bot-whatsapp
```

## 3. Buat tunnel HTTPS sementara

Twilio tidak dapat memanggil `localhost`. Buat tunnel HTTPS sementara ke port `3000`, misalnya dengan Cloudflare Quick Tunnel bila `cloudflared` sudah terpasang:

```powershell
cloudflared tunnel --url http://localhost:3000
```

Cloudflare akan menampilkan alamat publik sementara, misalnya:

```text
https://contoh-acak.trycloudflare.com
```

Alamat tunnel berubah setiap kali tunnel dibuat ulang. Selama tunnel aktif, aplikasi lokal—termasuk halaman login petugas—dapat diakses siapa pun yang mengetahui alamatnya. Jangan menyebarkan alamat tunnel, gunakan kata sandi admin yang kuat, dan matikan tunnel setelah pengujian selesai.

## 4. Isi konfigurasi Twilio di `.env`

Di file `.env` lokal, atur:

```env
APP_URL=https://contoh-acak.trycloudflare.com
TWILIO_MODE=sandbox
TWILIO_AUTH_TOKEN=isi-auth-token-dari-twilio-console
TWILIO_PUBLIC_WEBHOOK_URL=https://contoh-acak.trycloudflare.com/webhooks/twilio/whatsapp
```

Catatan penting:

- `APP_URL` harus memakai alamat tunnel agar tautan layanan yang dikirim bot dapat dibuka dari HP.
- `TWILIO_PUBLIC_WEBHOOK_URL` harus sama persis dengan URL webhook yang dimasukkan ke Twilio, termasuk `https://` dan path `/webhooks/twilio/whatsapp`.
- `TWILIO_AUTH_TOKEN` diambil dari Twilio Console. Token ini rahasia dan hanya boleh berada di `.env` lokal/server.
- Setelah mengubah `.env`, hentikan server dengan `Ctrl+C`, lalu jalankan lagi `npm run dev`.

Mode Twilio:

- `TWILIO_MODE=mock`: endpoint dapat diuji lokal tanpa signature Twilio.
- `TWILIO_MODE=sandbox`: endpoint mewajibkan `TWILIO_AUTH_TOKEN`, `TWILIO_PUBLIC_WEBHOOK_URL`, dan signature `X-Twilio-Signature` yang valid.
- `TWILIO_MODE=off`: endpoint Twilio dinonaktifkan.

## 5. Atur webhook di Twilio

Di Twilio Console, buka halaman **Try WhatsApp**, lalu klik tab **Sandbox settings**. Pada bagian **Sandbox Configuration**, isi kolom pesan masuk berikut (jalur ini sesuai quickstart resmi Twilio; kolomnya tidak tampil di halaman awal sandbox pada console baru):

```text
When a message comes in:
https://contoh-acak.trycloudflare.com/webhooks/twilio/whatsapp

Method:
POST
```

Simpan pengaturan tersebut. Jika alamat tunnel berubah, perbarui tiga tempat berikut agar tetap sama:

1. `APP_URL` di `.env`.
2. `TWILIO_PUBLIC_WEBHOOK_URL` di `.env`.
3. Kolom **When a message comes in** di Twilio.

Setelah itu restart SIKELURAH.

## 6. Skenario uji dari WhatsApp

Dari nomor WhatsApp yang sudah mengirim kode join ke sandbox, kirim pesan berikut satu per satu:

```text
MENU
```

Bot harus membalas menu enam layanan SIKELURAH.

```text
Saya mau membuat surat domisili
```

Bot harus menjelaskan Surat Keterangan Domisili dan mengirim tautan formulir melalui alamat tunnel.

```text
Syarat SKTM apa saja?
```

Bot harus menampilkan persyaratan awal SKTM dengan catatan bahwa persyaratan masih perlu diverifikasi petugas kalurahan.

```text
SKL-ABCD-1234
```

Ganti contoh tersebut dengan kode registrasi nyata dari pengajuan uji. Status hanya tampil bila nomor WhatsApp pengirim sama dengan nomor yang dipakai saat pengajuan. Bila nomor berbeda atau kode tidak ditemukan, bot menolak menampilkan status.

Uji juga angka menu:

```text
1
2
3
4
5
6
```

## Pemecahan masalah

### Bot tidak membalas

- Pastikan nomor pengirim sudah mengirim kode join ke nomor sandbox Twilio.
- Pastikan sesi sandbox belum berakhir; bila perlu kirim ulang kode join.
- Pastikan server SIKELURAH dan tunnel masih berjalan.
- Buka alamat tunnel di browser dan pastikan halaman SIKELURAH tampil.
- Pastikan webhook Twilio memakai method `POST`.
- Pastikan URL webhook berakhiran `/webhooks/twilio/whatsapp`.

### Error signature atau 403

- Periksa `TWILIO_AUTH_TOKEN` di `.env`.
- Periksa `TWILIO_PUBLIC_WEBHOOK_URL` harus sama persis dengan URL di Twilio.
- Jangan menambahkan garis miring tambahan di akhir URL bila URL Twilio tidak memakainya.
- Restart server setelah mengubah `.env`.

### Tautan layanan mengarah ke localhost

- Ubah `APP_URL` menjadi alamat tunnel HTTPS.
- Restart server.
- Kirim ulang pesan layanan dari WhatsApp.

### Cek status tidak ditemukan

- Gunakan kode `SKL-XXXX-XXXX` yang benar.
- Kirim dari nomor WhatsApp yang sama dengan nomor saat pengajuan.
- Pada mode memory, status hilang setelah server dimulai ulang.
- Pada mode MySQL, pastikan pengajuan tersimpan di database yang sedang dipakai server.

## Batasan sandbox

- Hanya nomor yang sudah join ke sandbox akun Twilio tersebut yang dapat menguji.
- Sesi join sandbox dapat berakhir dan pengguna mungkin harus mengirim kode join lagi.
- Nomor sandbox adalah nomor bersama Twilio, bukan nomor milik kalurahan.
- Nama pengirim dan pengalaman pengguna tidak sama dengan nomor resmi kalurahan.
- Sandbox hanya untuk pengembangan/demo dan tidak cocok untuk pelayanan publik resmi.
- Ketersediaan, batas pesan, masa trial, dan biaya mengikuti ketentuan akun Twilio pengguna.
- Balasan berupa teks/tautan, bukan tombol/list interaktif Meta.

## Keamanan

- Jangan commit `.env`, Auth Token, Account SID, kode join, atau alamat tunnel aktif ke GitHub.
- Jangan mengirim Auth Token melalui chat atau screenshot.
- Matikan tunnel setelah pengujian.
- Kembalikan `APP_URL` ke `http://localhost:3000` untuk pemakaian lokal biasa.
- Atur `TWILIO_MODE=mock` atau `off` bila sandbox tidak sedang dipakai.
- Jangan meminta warga mengirim NIK, nomor KK, tanggal lahir, atau dokumen pribadi melalui sandbox.
- Log chatbot SIKELURAH menyimpan hash nomor pengirim dan `MessageSid` untuk idempotensi, bukan nomor mentah pada log tersebut.

## Kembali ke Meta Cloud API

Setelah verifikasi bisnis Meta selesai dan nomor resmi kalurahan siap:

1. Atur `TWILIO_MODE=off`.
2. Matikan tunnel uji coba.
3. Isi konfigurasi Meta di `.env`: `WHATSAPP_MODE=production`, token, Phone Number ID, WABA ID, verify token, dan App Secret.
4. Daftarkan webhook Meta ke domain resmi HTTPS: `/webhooks/whatsapp`.
5. Subscribe field `messages`.
6. Uji menu, layanan, cek status, dan template notifikasi dari nomor resmi.

Jalur Twilio Sandbox tidak mengubah data pengajuan, dashboard, PDF, atau database SIKELURAH. Ia hanya menjadi pintu masuk percakapan uji coba menuju logika bot yang sama.
