# Kapso WhatsApp Sandbox SIKELURAH

Kapso Sandbox dipakai untuk demo/uji coba beberapa penguji. Ini bukan nomor WhatsApp resmi Kalurahan Kanigoro dan tidak menggantikan Meta/WABA produksi.

## Cara penguji mencoba

1. Pemilik proyek menambahkan nomor WhatsApp penguji di dashboard Kapso: WhatsApp → Sandbox → Add Test Number.
2. Penguji mengirim kode aktivasi 6 karakter yang diberikan Kapso ke nomor sandbox dari WhatsApp-nya.
3. Setelah sesi aktif, penguji mengirim `MENU`.
4. Bot SIKELURAH membalas dua pesan tombol layanan. Penguji memencet tombol untuk membuka halaman layanan.

Penguji tidak memerlukan API key, tidak perlu clone GitHub, dan tidak menjalankan server. API key hanya milik pemilik proyek dan disimpan di `.env` server.

## Konfigurasi server

Isi `.env` lokal/server, jangan kirim nilainya ke chat/GitHub:

```env
APP_URL=https://alamat-https-server
KAPSO_MODE=sandbox
KAPSO_API_KEY=
KAPSO_PHONE_NUMBER_ID=
KAPSO_WEBHOOK_SECRET=
KAPSO_API_BASE_URL=https://api.kapso.ai/meta/whatsapp/v24.0
```

Restart SIKELURAH setelah mengubah `.env`.

## Webhook Kapso

Di dashboard Kapso: Integrate → Webhooks → WhatsApp → Sandbox WhatsApp → Add webhook.

- Jenis: Kapso event webhook (sandbox hanya mendukung format event Kapso)
- Endpoint URL: `https://alamat-https-server/webhooks/kapso/whatsapp`
- Secret key: sama persis dengan `KAPSO_WEBHOOK_SECRET`
- Buffering/debounce: matikan bila tersedia

Server memverifikasi header `X-Webhook-Signature` sebagai HMAC-SHA256 raw body. Balasan dikirim ke `POST https://api.kapso.ai/meta/whatsapp/v24.0/{KAPSO_PHONE_NUMBER_ID}/messages` dengan header `X-API-Key`.

## Batasan

- Sandbox hanya untuk pengujian/demo, bukan layanan resmi warga.
- Sesi penguji dapat kedaluwarsa; penguji mungkin perlu mengaktifkan ulang dengan kode baru.
- Jangan memakai API key sandbox untuk produksi.
- Nomor resmi kalurahan tetap memerlukan Meta/WABA, verifikasi bisnis, nomor resmi, domain HTTPS, dan template notifikasi yang disetujui.
