# Aktivasi Uji WhatsApp SIKELURAH dengan Nomor Tes Meta

Panduan ini untuk pengujian dari laptop lokal sebelum nomor resmi kalurahan
tersedia. Nomor tes Meta menjadi nomor bot; nomor WhatsApp pribadi penguji
hanya didaftarkan sebagai penerima pengujian dan tetap dipakai normal di HP.
Nomor tes bukan nomor produksi dan tidak bisa melayani warga umum.

## Prasyarat lokal

Di folder aplikasi (yang berisi `package.json`), pastikan server bisa jalan:

```powershell
npm run db:setup
npm run dev
```

Buka `http://localhost:3000/bot-whatsapp` dan pastikan simulator membalas.
Kalau `db:setup` atau `dev` gagal, selesaikan itu dulu sebelum lanjut ke Meta.
`ENCRYPTION_KEY` di `.env` harus terisi dan dicadangkan; kunci yang berbeda
membuat data terenkripsi lama tidak terbaca.

## 1. Selesaikan aplikasi Meta

1. Buat Portofolio Bisnis bernama `SIKELURAH Kanigoro` bila belum ada, lalu
   pilih portofolio itu pada halaman pembuatan aplikasi.
2. Selesaikan pembuatan aplikasi `SIKELURAH Kanigoro` dengan penggunaan
   "Hubungkan dengan pelanggan melalui WhatsApp".
3. Buka menu **WhatsApp → API Setup**. Meta menyediakan nomor tes, Phone
   Number ID, dan WhatsApp Business Account ID di halaman ini.

Catatan serah terima: portofolio dan aplikasi uji ini dibuat atas akun
pengembang. Untuk produksi, aset Meta/WABA dan nomor resmi harus berada di
bawah kendali kalurahan (lihat `docs/02-whatsapp-cloud-api.md`).

## 2. Daftarkan nomor penguji dan kirim hello_world

1. Di **API Setup**, bagian **To**, klik **Manage phone number list** lalu
   **Add phone number**.
2. Masukkan nomor WhatsApp penguji dengan kode negara, misalnya
   `+62812xxxxxxxx`, lalu masukkan kode verifikasi yang masuk ke WhatsApp.
3. Klik **Send message** untuk mengirim template contoh `hello_world`.
4. Pesan dari nomor tes harus masuk ke WhatsApp penguji. Balas pesan itu
   sekali dari HP agar jendela layanan 24 jam terbuka; di luar jendela itu
   bot hanya boleh mengirim template yang disetujui Meta.

Nomor tes hanya dapat mengirim ke nomor penerima yang terdaftar dan
terverifikasi di daftar ini. Mengirim ke nomor lain gagal (error 131030,
"recipient phone number not in allowed list").

## 3. Salin kredensial ke .env

Dari halaman **API Setup** dan **App settings → Basic**, isi `.env` lokal.
Jangan kirim token atau App Secret ke chat, screenshot, atau GitHub.

```dotenv
WHATSAPP_MODE=production
WHATSAPP_TOKEN=<token dari API Setup>
WHATSAPP_PHONE_NUMBER_ID=<Phone Number ID nomor tes>
WHATSAPP_BUSINESS_ACCOUNT_ID=<WhatsApp Business Account ID>
WHATSAPP_VERIFY_TOKEN=<buat sendiri, acak, misalnya hasil perintah di bawah>
META_APP_SECRET=<App Secret dari App settings → Basic>
```

Membuat verify token acak:

```powershell
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Token di halaman API Setup bersifat sementara dan kedaluwarsa sekitar
24 jam (error 190 setelahnya). Untuk pengujian cukup buat ulang token di
halaman yang sama; token permanen memakai System User dan baru diperlukan
untuk produksi atas kendali kalurahan.

Mode `production` di SIKELURAH mewajibkan `META_APP_SECRET`: tanpa itu
webhook menolak pesan masuk (HTTP 503), dan tanda tangan
`X-Hub-Signature-256` dari Meta diverifikasi memakai secret tersebut.

## 4. Buat alamat HTTPS publik sementara (tunnel)

Meta tidak bisa menjangkau `localhost`. Selama pengujian, buat tunnel HTTPS
ke server lokal. Di Windows:

```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:3000
```

Perintah kedua menampilkan alamat acak seperti
`https://kata-acak.trycloudflare.com`. Biarkan terminal ini tetap terbuka
selama pengujian; alamat berubah setiap tunnel dijalankan ulang.

Lalu ubah `.env` agar tombol CTA pada balasan bot mengarah ke alamat tunnel,
bukan `localhost` yang tidak bisa dibuka dari HP:

```dotenv
APP_URL=https://kata-acak.trycloudflare.com
```

Restart `npm run dev` setelah mengubah `.env` (tunnel tidak perlu restart).

Keamanan: tunnel membuka seluruh aplikasi lokal ke internet selama aktif,
termasuk halaman login petugas. Jangan sebarkan alamat tunnel, pastikan
password admin bukan bawaan contoh, dan hentikan tunnel (Ctrl+C) setelah
pengujian selesai.

## 5. Hubungkan webhook di Meta

Di dashboard aplikasi, buka **WhatsApp → Configuration** (pada sebagian
tampilan: bagian Webhook di API Setup), lalu isi:

- Callback URL: `https://kata-acak.trycloudflare.com/webhooks/whatsapp`
- Verify token: nilai yang sama persis dengan `WHATSAPP_VERIFY_TOKEN`

Klik **Verify and save**. Server lokal dan tunnel harus sedang berjalan saat
verifikasi; SIKELURAH menjawab tantangan Meta hanya bila verify token cocok.

Setelah tersimpan, berlangganan field webhook **`messages`** (klik Manage /
Subscribe pada field tersebut). Tanpa langganan ini pesan masuk dan status
pengiriman tidak diteruskan Meta ke SIKELURAH.

## 6. Uji dari WhatsApp penguji

Kirim ke nomor tes Meta, satu per satu:

1. `menu` — bot membalas menu interaktif 6 layanan.
2. `saya mau membuat surat domisili` — bot membalas penjelasan dan tombol
   ke halaman layanan (tombol harus membuka alamat tunnel, bukan localhost).
3. Kode registrasi contoh dari pengajuan yang dibuat lewat website,
   format `SKL-XXXX-XXXX` — bot membalas status pengajuan.
4. `pengaduan` — bot mengarahkan ke halaman pengaduan.

## Pemecahan masalah

| Gejala | Penyebab yang paling mungkin |
| --- | --- |
| Verify and save gagal | Server/tunnel mati, callback URL salah, atau verify token di Meta tidak sama persis dengan `.env`; restart server setelah mengubah `.env` |
| `hello_world` tidak masuk | Nomor penguji belum ditambahkan/terverifikasi di daftar penerima, atau kode negara salah |
| Bot tidak membalas pesan masuk | Field webhook `messages` belum dilangganan, `WHATSAPP_MODE` masih `mock`, atau `META_APP_SECRET` kosong/salah |
| Kemarin bisa, hari ini gagal (error 190) | Token sementara API Setup kedaluwarsa; buat ulang di halaman API Setup dan perbarui `.env` |
| Tombol bot membuka localhost | `APP_URL` belum diganti ke alamat tunnel, atau server belum direstart |
| Error 131030 | Tujuan belum terdaftar sebagai penerima pengujian nomor tes |
| Error 131031 `Business Account locked` | Akun WhatsApp Business dibatasi/dikunci Meta atau data permintaan tidak dapat diverifikasi Meta; berhenti mengirim berulang dan periksa Business Support Home |

### Error 131031: akun bisnis dikunci

Payload status `failed` dengan kode `131031` berarti penolakan terjadi di sisi
Meta sebelum pesan contoh sampai ke WhatsApp penguji. Ini bukan bukti bahwa
pengaturan WhatsApp pribadi penguji salah, dan mengklik **Kirim pesan**
berulang-ulang tidak membuka kuncinya. Jangan membuat portofolio, aplikasi,
atau akun WhatsApp Business baru untuk menghindari pembatasan.

1. Di Meta Business Suite, buka **Semua alat → Business Support Home**
   (pada sebagian tampilan: **Kualitas akun / Account Quality**).
2. Pilih portofolio `Sikelurah Kanigoro`, lalu akun WhatsApp Business yang
   bermasalah. Baca catatan pelanggaran/pembatasannya terlebih dahulu.
3. Bila tersedia **Minta peninjauan / Request Review**, ajukan satu kali dari
   catatan tersebut dan pantau statusnya di tab peninjauan. Keputusan Meta
   biasanya disebut memerlukan sekitar 24–48 jam, tetapi dapat lebih lama.
4. Jangan mengarang atau memasukkan data resmi kalurahan yang belum
   dikonfirmasi hanya agar formulir terlihat lengkap. Nama, alamat, situs,
   telepon, dan dokumen verifikasi harus benar serta dapat dipertanggung-
   jawabkan oleh pihak yang berwenang. Portofolio uji atas akun pengembang
   tidak otomatis menjadi aset resmi kalurahan.
5. Selama menunggu, pengujian webhook masuk dan simulator lokal tetap dapat
   disiapkan, tetapi balasan keluar melalui Cloud API dapat tetap ditolak
   sampai pembatasan dicabut. Token yang pernah terlihat di screenshot harus
   dibuat ulang sebelum dipakai.

Contoh teks peninjauan (sesuaikan hanya dengan fakta yang benar):

```text
Mohon peninjauan pembatasan akun WhatsApp Business kami (error 131031).
Akun ini baru dibuat untuk pengujian terbatas SIKELURAH, sistem informasi
layanan digital Kalurahan Kanigoro dalam program KKN. Pesan yang gagal adalah
template contoh hello_world dari nomor tes Meta ke satu nomor pengembang yang
telah didaftarkan dan diverifikasi sebagai penerima pengujian. Kami belum
mengirim pesan pemasaran, broadcast, atau pesan kepada warga/masyarakat umum,
dan tidak bermaksud melanggar kebijakan WhatsApp Business. Mohon beri tahu
data atau verifikasi apa yang masih diperlukan, dan cabut pembatasan untuk
pengujian terbatas ini bila memungkinkan. Terima kasih.
```

## Setelah pengujian

- Hentikan tunnel dan kembalikan `APP_URL=http://localhost:3000` untuk
  pengembangan lokal biasa.
- Jangan jadikan nomor tes, token sementara, atau alamat tunnel sebagai
  layanan warga. Produksi menunggu nomor resmi, WABA, domain, dan token
  System User atas kendali kalurahan.
