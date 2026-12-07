# Integrasi WhatsApp Cloud API SIKELURAH

Dokumen ini menjelaskan cara mengaktifkan WhatsApp resmi Kalurahan Kanigoro. Kode sudah mendukung mode `mock`, `production`, dan `off`. Pengiriman sungguhan baru aktif setelah akun Meta, WhatsApp Business Account (WABA), nomor telepon, token, dan webhook HTTPS disiapkan atas nama/izin kalurahan.

## Yang sudah diimplementasikan

- Webhook verifikasi `GET /webhooks/whatsapp`.
- Webhook pesan `POST /webhooks/whatsapp` dengan verifikasi `X-Hub-Signature-256` memakai `META_APP_SECRET`.
- Menu interaktif list 6 layanan dan fallback angka/kata kunci.
- Tombol CTA URL ke halaman website layanan.
- Cek status langsung dari WhatsApp dengan mengirim kode registrasi `SKL-XXXX-XXXX`.
- Idempotensi pesan masuk melalui `chatbot_logs.message_id`.
- Pencatatan status pengiriman `sent`, `delivered`, `read`, dan `failed`.
- Notifikasi pengajuan diterima melalui template WhatsApp.
- Fungsi notifikasi surat selesai untuk dipakai setelah TTE PSrE berhasil.
- Mode mock untuk pengujian tanpa token Meta.

## Persiapan akun Meta

1. Buat atau gunakan Meta Business Portfolio milik kalurahan/pemerintah daerah, bukan akun pribadi mahasiswa.
2. Buat aplikasi Meta dan tambahkan produk WhatsApp.
3. Buat atau hubungkan WhatsApp Business Account (WABA).
4. Daftarkan nomor WhatsApp resmi kalurahan. Nomor yang masih aktif di aplikasi WhatsApp biasa/Business harus dimigrasikan sesuai prosedur Meta.
5. Catat `Phone number ID`, `WhatsApp Business Account ID`, token akses, dan App Secret.
6. Untuk produksi, gunakan token sistem/pengguna sistem dengan izin WhatsApp yang diperlukan dan masa berlaku yang dikelola kalurahan. Jangan memakai token sementara hasil uji coba untuk layanan resmi.
7. Selesaikan verifikasi bisnis dan peninjauan aplikasi bila diminta Meta.

## Konfigurasi server

Isi `.env` di server, jangan commit file ini ke Git:

```dotenv
APP_URL=https://domain-resmi-kalurahan.example
WHATSAPP_MODE=production
WHATSAPP_TOKEN=token-dari-meta
WHATSAPP_PHONE_NUMBER_ID=id-nomor-telepon
WHATSAPP_BUSINESS_ACCOUNT_ID=id-waba
WHATSAPP_VERIFY_TOKEN=token-rahasia-yang-dibuat-sendiri
META_APP_SECRET=app-secret-dari-meta
WHATSAPP_GRAPH_API_VERSION=v21.0
WHATSAPP_TEMPLATE_LANGUAGE=id
WHATSAPP_APPLICATION_TEMPLATE=sikelurah_pengajuan_diterima
WHATSAPP_LETTER_COMPLETED_TEMPLATE=sikelurah_surat_selesai
```

Sesuaikan versi Graph API dengan versi yang tersedia di dashboard Meta saat deployment.

## Menghubungkan webhook

Di dashboard aplikasi Meta, buka konfigurasi WhatsApp/webhook lalu isi:

- Callback URL: `https://domain-resmi-kalurahan.example/webhooks/whatsapp`
- Verify token: nilai yang sama persis dengan `WHATSAPP_VERIFY_TOKEN`

Setelah verifikasi berhasil, berlangganan field webhook **`messages`**. Tanpa langkah ini, pesan warga dan status pengiriman tidak akan masuk.

Webhook produksi wajib memakai HTTPS publik dengan sertifikat valid. Untuk pengujian lokal, gunakan tunnel HTTPS sementara dan mode `mock` atau nomor uji Meta.

## Template notifikasi

Pesan bebas/menu interaktif dipakai untuk membalas warga dalam jendela layanan 24 jam. Notifikasi proaktif di luar jendela itu memakai template yang disetujui Meta.

### Template pengajuan diterima

Nama contoh: `sikelurah_pengajuan_diterima`, bahasa `id`, kategori utility.

Isi body yang sesuai dengan parameter kode:

```text
Assalamu'alaikum {{1}}.

Pengajuan {{2}} Anda telah diterima SIKELURAH Kalurahan Kanigoro.
Kode registrasi: {{3}}
Status: {{4}}

PDF draft dapat diunduh melalui tombol berikut. Dokumen draft belum disahkan.
```

Tombol URL pertama diarahkan ke:

```text
https://domain-resmi-kalurahan.example/unduh/{{1}}
```

Parameter tombol diisi token unduh berjangka pendek oleh aplikasi.

### Template surat selesai

Nama contoh: `sikelurah_surat_selesai`, bahasa `id`, kategori utility.

```text
Assalamu'alaikum {{1}}.

Permohonan surat Anda telah selesai diproses.

Jenis surat: {{2}}
Nomor surat: {{3}}
Status: {{4}}

Silakan unduh dokumen PDF melalui tombol berikut.
Terima kasih telah menggunakan SIKELURAH.
```

Tombol yang dirancang:

1. **Unduh PDF** → `https://domain-resmi-kalurahan.example/unduh/{{1}}`
2. **Lihat Status** → `https://domain-resmi-kalurahan.example/cek-status`

Untuk tombol Hubungi Petugas, gunakan tombol telepon pada template bila nomor resmi sudah tersedia, atau arahkan warga ke halaman kontak. Kombinasi tombol akhir harus mengikuti persetujuan template Meta.

## Pengujian lokal tanpa Meta

Mode bawaan adalah mock:

```dotenv
WHATSAPP_MODE=mock
```

Jalankan server lalu kirim:

```bash
curl -X POST http://localhost:3000/webhooks/whatsapp \
  -H 'Content-Type: application/json' \
  -d '{"text":"1"}'
```

Respons berisi payload menu/CTA yang akan dikirim ke Meta pada mode production, tanpa benar-benar mengirim pesan.

## Keamanan dan operasional

- Token, App Secret, dan verify token hanya disimpan di environment server.
- Nomor WhatsApp warga di log chatbot disimpan sebagai hash SHA-256.
- Pesan duplikat dari retry Meta diabaikan berdasarkan `message_id`.
- Kegagalan notifikasi dicatat di `notification_logs` dan tidak menggagalkan pengajuan warga.
- Tautan PDF selalu bertoken dan berjangka pendek, bukan URL file permanen.
- Akun Meta, WABA, nomor, domain, dan token harus dapat diserahterimakan kepada perangkat kalurahan setelah KKN.

## Simulator bot di browser

Sebelum nomor WhatsApp resmi aktif, alur bot dapat dicoba melalui:

```text
http://localhost:3000/bot-whatsapp
```

Simulator memakai layanan jawaban AI dan menu yang sama dengan webhook WhatsApp. Warga/petugas dapat menekan enam menu, memakai tombol contoh, atau mengetik kebutuhan seperti “saya mau membuat surat domisili” dan “syarat SKTM apa saja”. Tombol pada jawaban bot mengarah ke halaman layanan yang sesuai.

Simulator bukan pengganti nomor WhatsApp asli. Pengiriman dan penerimaan pesan melalui aplikasi WhatsApp tetap memerlukan Meta WhatsApp Business Platform/WABA, nomor resmi, token, webhook HTTPS, dan template yang disetujui.
