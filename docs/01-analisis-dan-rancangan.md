# SIKELURAH — Analisis dan Rancangan Tahap Pertama

**Sistem Informasi dan Layanan Digital Kelurahan**  
Status: rancangan awal, direvisi dengan fitur final pengajuan surat, PDF otomatis, QR verifikasi, dan TTE PSrE; untuk divalidasi sebelum penulisan kode  
Tanggal: 7 Desember 2026  
Repository: `240101054-debug/SI-LURAH` (masih kosong saat rancangan ini dibuat)

> Dokumen ini adalah hasil Tahap 1: analisis kebutuhan, arsitektur sistem, alur pengguna, struktur database, dan rancangan UI/UX. Belum ada fitur yang diklaim selesai atau teruji. Persyaratan dan prosedur layanan di dalam aplikasi nantinya wajib diverifikasi pihak kelurahan; isi awal bersifat dummy dan dapat diubah admin.

## 1. Ringkasan dan prinsip produk

SIKELURAH adalah ekosistem pelayanan digital kelurahan dengan tiga pintu yang saling terhubung:

1. **WhatsApp** sebagai pintu masuk yang familiar bagi warga.
2. **Website pelayanan** sebagai tempat membaca informasi, mengajukan permohonan, menyampaikan pengaduan, dan melacak status.
3. **Dashboard admin** sebagai tempat perangkat kelurahan memeriksa, memproses, dan memperbarui layanan.

Prinsip yang memandu seluruh keputusan teknis:

- **Mudah bagi warga dari berbagai usia**: bahasa sederhana, tombol besar, alur pendek, nyaman di HP kelas menengah ke bawah.
- **Mudah dioperasikan petugas**: satu dashboard, status yang jelas, tanpa istilah teknis yang tidak perlu.
- **Hemat dan mudah dirawat setelah KKN**: satu aplikasi, satu database, teknologi umum, biaya berulang sekecil mungkin.
- **Aman untuk data warga**: kumpulkan data seminimal mungkin, dokumen tidak pernah publik, akses petugas dibatasi peran.
- **Tidak mengarang kewenangan**: aplikasi membantu informasi, pengantar, dan pengajuan awal sesuai kewenangan kelurahan. Penerbitan dokumen kependudukan seperti KTP, KK, dan akta tetap mengikuti kewenangan instansi terkait; kontennya harus diverifikasi kelurahan.
- **Dapat diserahterimakan**: akun, domain, nomor WhatsApp, hosting, dan repository idealnya atas nama/kelola kelurahan, bukan akun pribadi mahasiswa.

## 2. Keputusan arsitektur yang direkomendasikan

| Hal | Rekomendasi | Alasan |
|---|---|---|
| Bentuk aplikasi | Monolith modular: satu aplikasi Node.js/Express untuk website, dashboard, API, dan webhook | Paling murah di-hosting dan paling mudah dirawat petugas/penerus; modul tetap dipisah rapi di dalam kode |
| Frontend | Server-rendered EJS + Bootstrap 5 + CSS kustom, JavaScript seperlunya | Tanpa proses build terpisah, halaman cepat, mudah diubah; React menambah kompleksitas yang belum dibutuhkan |
| Database | MySQL 8, akses memakai query berparameter/ORM ringan dengan migrasi dan seeder | Sesuai kebutuhan, umum di hosting Indonesia, relasi jelas |
| Autentikasi admin | Session cookie `httpOnly` + hashing password (Argon2/bcrypt), proteksi CSRF, pembatasan percobaan login | Cocok untuk dashboard server-rendered; tidak perlu token yang disimpan di browser |
| Akun warga | Tidak wajib login pada MVP; pelacakan memakai kode registrasi + verifikasi nomor WhatsApp | Mengurangi hambatan warga dan data akun yang harus dijaga |
| Upload dokumen | Penyimpanan privat di luar folder publik, nama file acak, unduh hanya lewat endpoint admin terautentikasi | URL dokumen tidak bisa ditebak atau dibuka publik |
| WhatsApp | WhatsApp Cloud API resmi Meta; menu 6 pilihan memakai *interactive list message*, lalu balasan berisi tombol/tautan CTA ke halaman terkait; angka 1–6 tetap diterima sebagai fallback | Tombol reply WhatsApp terbatas, sedangkan list message menampung sampai 10 pilihan |
| Notifikasi status | Di dalam jendela layanan 24 jam dapat memakai pesan biasa; di luar itu memakai template resmi yang disetujui Meta dan persetujuan warga | Mengikuti aturan platform dan menghindari janji notifikasi yang tidak selalu bisa terkirim |
| Mode tanpa token Meta | `WHATSAPP_MODE=mock` untuk pengembangan/demo: webhook dan balasan disimulasikan serta dicatat di log | Aplikasi tetap dapat didemokan sebelum akun Meta/WABA siap |
| Deployment awal | Satu VPS/hosting Node.js + MySQL + domain + HTTPS, backup terjadwal di luar server | Satu tempat mengelola semuanya; rincian penyedia dipilih setelah anggaran diketahui |

Catatan platform WhatsApp: interactive reply buttons hanya menampung maksimal 3 tombol, sedangkan list message menampung maksimal 10 baris, sehingga menu 6 layanan SIKELURAH tepat memakai list message. Pesan interaktif adalah pesan layanan di dalam jendela 24 jam sejak pesan terakhir warga; notifikasi proaktif di luar jendela itu memerlukan template yang disetujui.

## 3. Pengguna dan hak akses

| Peran | Kebutuhan utama | Akses |
|---|---|---|
| Warga | Informasi, pengajuan, pengaduan, cek status | Halaman publik dan formulir; tanpa login pada MVP |
| Petugas layanan | Memeriksa permohonan dan dokumen, mengubah status, memberi catatan | Dashboard permohonan dan pengaduan sesuai penugasan |
| Admin kelurahan | Mengelola konten, layanan, pengumuman, profil, kontak | Dashboard konten + permohonan/pengaduan |
| Super admin | Mengelola akun petugas dan pengaturan sistem | Seluruh dashboard, termasuk pengguna dan audit log |

Pemisahan `users` dan `admins` tidak dibuat sebagai dua tabel autentikasi. Satu tabel `users` menyimpan akun petugas beserta `role`. Ini menghindari duplikasi login dan kebingungan hak akses. Jika kelak warga perlu akun, tabel warga dibuat terpisah dari akun petugas.

## 4. Ruang lingkup

### 4.1 MVP yang layak untuk KKN dan serah terima

- Beranda, informasi kelurahan, pengumuman, kontak, jam operasional, panduan.
- Katalog layanan administrasi dan kependudukan yang dapat diubah admin, termasuk penanda apakah layanan dapat diajukan online atau hanya informasi/pengantar.
- Detail layanan: pengertian, persyaratan, dokumen, alur, estimasi proses, tombol ajukan.
- Formulir permohonan online + upload dokumen + kode registrasi.
- Formulir pengaduan + foto opsional + kode pelacakan pengaduan.
- Cek status permohonan dan pengaduan.
- Login admin, ringkasan dashboard, manajemen permohonan, pengaduan, konten, layanan, pengumuman, profil, dan pengguna.
- Riwayat perubahan status dan catatan petugas.
- WhatsApp: sambutan, menu list 6 layanan, fallback angka, respons pesan tak dikenali, tautan dinamis ke website, webhook terverifikasi, log aktivitas, mode mock.
- Pengajuan surat online dengan PDF draft A4 otomatis ber-watermark **DRAFT / BELUM DISAHKAN**, preview dan unduhan aman oleh pemohon.
- Pemeriksaan admin/Carik, koreksi data tercatat, pemilihan pejabat penandatangan berdasarkan matriks kewenangan, penomoran surat, dan antrean penandatanganan.
- Integrasi TTE tersertifikasi melalui PSrE dengan mode mock/sandbox/produksi; tanpa integrasi aktif dokumen tetap draft atau menunggu tanda tangan dan tidak dinyatakan sah.
- PDF final tanpa watermark draft, QR verifikasi, halaman pengecekan keaslian, hash dokumen, riwayat persetujuan, dan pengiriman tautan unduh aman melalui WhatsApp.
- Notifikasi WhatsApp perubahan status bila integrasi dan template tersedia; jika belum, status tetap dapat dicek di website dan kegagalan notifikasi tercatat, bukan disembunyikan.
- Dokumentasi instalasi, penggunaan admin, deployment, backup/restore, dan serah terima.

### 4.2 Ditunda setelah MVP stabil

- Akun/login warga dan riwayat pengajuan pribadi.
- Pembayaran, antrean loket, dan penjadwalan pengambilan dokumen.
- Integrasi SIAK/Dukcapil atau sistem pemerintah lain (memerlukan kewenangan dan perjanjian resmi).
- Chatbot AI generatif. Menu terstruktur lebih dapat diprediksi, murah, dan aman untuk pelayanan publik.
- Multi-kelurahan dalam satu instalasi.

## 5. Arsitektur sistem

```mermaid
flowchart LR
    W[Warga di WhatsApp] -->|pesan dan pilihan menu| META[WhatsApp Cloud API Meta]
    META -->|webhook HTTPS| APP[Aplikasi SIKELURAH<br/>Node.js + Express]
    APP -->|balasan list/tautan| META
    META --> W
    W2[Warga di browser HP/desktop] -->|HTTPS| APP
    A[Petugas kelurahan] -->|login dashboard| APP
    APP --> DB[(MySQL)]
    APP --> FILES[Penyimpanan dokumen privat]
    APP --> LOG[Log audit dan notifikasi]
```

Modul di dalam aplikasi:

- `public`: beranda, layanan, informasi, pengajuan, pengaduan, cek status.
- `admin`: autentikasi, dashboard, permohonan, pengaduan, konten, pengguna.
- `whatsapp`: verifikasi webhook, parser pilihan, pengirim pesan, mode mock.
- `documents`: template surat berversi, pembuatan PDF draft/final dengan PDFKit atau pdf-lib, watermark, QR, hash, dan penyimpanan privat.
- `signing`: adaptor PSrE (mock/sandbox/produksi), antrean tanda tangan, callback/polling status, dan pencatatan transaksi tanpa menyimpan passphrase/OTP penandatangan.
- `services`: aturan bisnis status, kode registrasi, notifikasi, upload.
- `repositories`: akses database berparameter.
- `views`: template EJS publik dan admin dengan komponen bersama.
- `database`: migrasi, seeder data dummy, backup script.

Struktur folder rencana:

```text
SI-LURAH/
  docs/
  public/                 # CSS, JS, gambar publik saja
  src/
    app.js
    config/
    middleware/
    modules/
      public/
      admin/
      whatsapp/
    services/
    repositories/
    views/
    utils/
  database/
    migrations/
    seeders/
  storage-private/        # tidak dilayani sebagai file statis; diabaikan Git
  tests/
  .env.example
  README.md
```

## 6. Alur pengguna

### 6.1 Warga melalui WhatsApp

1. Warga mengirim pesan ke nomor resmi SIKELURAH.
2. Webhook memverifikasi tanda tangan Meta, memeriksa duplikasi `message_id`, lalu mencatat peristiwa seperlunya.
3. Sistem membalas sambutan dan list menu: Administrasi, Kependudukan, Informasi, Pengaduan, Cek Status, Hubungi Petugas.
4. Warga memilih menu atau mengetik angka 1–6.
5. Sistem mengirim penjelasan singkat dan tautan CTA dinamis, misalnya `${APP_URL}/layanan/administrasi`.
6. Pesan tak dikenali dibalas dengan permintaan memilih menu, bukan tebakan jawaban.

Sambutan awal yang diminta dipertahankan sebagai konten yang dapat dikonfigurasi, agar sapaan dapat disesuaikan kebijakan kelurahan:

> Assalamu'alaikum, Selamat Datang di SIKELURAH 👋  
> Asisten Digital Pelayanan Kelurahan.  
> Kami siap membantu Anda mendapatkan informasi dan mengakses layanan kelurahan dengan lebih mudah.

### 6.2 Warga mengajukan permohonan

1. Warga memilih layanan dan membaca persyaratan sebelum mengisi formulir.
2. Formulir meminta nama, nomor WhatsApp, alamat, jenis layanan, keperluan, dan dokumen yang memang disyaratkan layanan tersebut.
3. NIK hanya diminta bila layanan benar-benar memerlukannya dan kebijakan kelurahan menyetujuinya.
4. Warga menyetujui penggunaan data untuk pemrosesan layanan dan, secara terpisah, notifikasi WhatsApp.
5. Sistem memvalidasi data dan file, menyimpan permohonan berstatus `menunggu_pemeriksaan`, lalu menampilkan kode registrasi yang acak dan tidak berurutan.
6. Petugas memeriksa di dashboard, mengunduh dokumen melalui akses terautentikasi, lalu mengubah status beserta catatan.
7. Setiap perubahan status masuk riwayat; notifikasi dikirim atau dicatat sebagai gagal/tertunda dengan alasan.

### 6.3 Status permohonan

```text
draft_dibuat -> menunggu_pemeriksaan -> sedang_diproses
                       |                       |
                       +-> perlu_perbaikan ----+  (data/dokumen dilengkapi, PDF draft dibuat ulang)
                       +-> ditolak (wajib alasan)
sedang_diproses -> menunggu_tanda_tangan -> proses_tte -> selesai_diterbitkan
                                      \-> gagal_tte -> menunggu_tanda_tangan (coba lagi tercatat)
```

`draft_dibuat` adalah peristiwa pembuatan PDF awal; permohonan yang terkirim langsung masuk antrean `menunggu_pemeriksaan`. Status `selesai_diterbitkan` hanya boleh dicapai setelah PDF final benar-benar ditandatangani melalui mekanisme resmi yang dipilih kelurahan, nomor surat tercatat, dan file final tersimpan. Bila TTE belum aktif, status berhenti di `menunggu_tanda_tangan`. Status akhir tidak diubah diam-diam; pembatalan/penerbitan ulang harus membuat versi dan catatan audit baru, bukan menimpa dokumen final lama.

### 6.4 Pengaduan

Warga mengisi kategori, isi pengaduan, nomor WhatsApp, dan foto opsional. Nama dapat opsional sesuai kebijakan, tetapi sistem tetap harus mencegah spam (rate limit, honeypot/CAPTCHA bila perlu). Pengaduan hanya terlihat petugas berwenang, memiliki kode pelacakan, status penanganan, tanggapan petugas, dan riwayat perubahan.

### 6.5 Cek status

Warga memasukkan kode registrasi dan nomor WhatsApp yang dipakai saat pengajuan. Hasil hanya menampilkan jenis layanan, status, tanggal pembaruan, dan catatan yang memang ditujukan untuk warga. NIK, alamat lengkap, dan dokumen tidak ditampilkan. Percobaan berulang dibatasi untuk mencegah penebakan kode.

## 7. Rancangan UI/UX

### 7.1 Identitas visual

- Navy utama: `#0B2C4A`; navy gelap untuk header/footer.
- Hijau aksen/pelayanan: `#159947`, dipakai untuk tombol utama dan status positif, bukan satu-satunya penanda makna.
- Putih dan abu sangat muda untuk latar; teks utama mendekati hitam agar kontras tinggi.
- Tipografi: Plus Jakarta Sans atau Inter dengan fallback font sistem; ukuran teks dasar minimal 16px.
- Sudut membulat secukupnya, ikon sederhana berlabel teks, area sentuh minimal sekitar 44px.
- Bahasa sederhana: “Ajukan layanan”, “Cek status”, “Dokumen yang perlu disiapkan”.

### 7.2 Peta halaman publik

```text
/
  /layanan/administrasi
    /layanan/:slug
  /layanan/kependudukan
    /layanan/:slug
  /pengajuan/:slug
  /pengaduan
  /cek-status
  /informasi
  /pengumuman/:slug
  /kontak
  /panduan
```

Beranda mobile, dari atas ke bawah:

1. Header ringkas: logo, SIKELURAH, tombol WhatsApp.
2. Sambutan singkat dan dua tombol besar: **Ajukan Layanan** dan **Cek Status**.
3. Enam kartu layanan utama dengan ikon + label.
4. Jam operasional dan kontak resmi.
5. Pengumuman terbaru.
6. Panduan 3 langkah: pilih layanan, isi formulir, simpan kode registrasi.
7. Footer: alamat, kontak, tautan privasi/panduan.

Halaman detail layanan selalu menampilkan status konten: apakah persyaratan sudah diverifikasi kelurahan dan kapan terakhir diperbarui. Selama masih dummy, tampilkan penanda internal di admin dan jangan publikasikan sebagai prosedur resmi.

### 7.3 Dashboard admin

- Sidebar: Ringkasan, Permohonan, Pengaduan, Layanan, Pengumuman, Profil Kelurahan, Pengguna, Pengaturan.
- Ringkasan: permohonan baru, menunggu, diproses, perlu perbaikan, selesai, pengaduan belum ditangani.
- Tabel dengan pencarian nama/kode, filter status/layanan/tanggal, dan penanda permohonan tertua yang belum diproses.
- Detail permohonan: data pemohon seminimal tampilan, dokumen, riwayat status, form ubah status + catatan warga + catatan internal terpisah.
- Setiap aksi penting meminta konfirmasi dan tercatat atas nama petugas.

## 8. Rancangan database

```mermaid
erDiagram
    users ||--o{ application_status_history : mengubah
    users ||--o{ complaints : menangani
    service_categories ||--o{ services : mengelompokkan
    services ||--o{ service_requirements : memiliki
    services ||--o{ applications : diajukan
    applications ||--o{ application_documents : melampirkan
    applications ||--o{ application_status_history : memiliki
    applications ||--o{ notification_logs : memicu
    complaints ||--o{ complaint_status_history : memiliki
    complaints ||--o{ notification_logs : memicu
```

Tabel inti:

| Tabel | Isi dan kunci penting |
|---|---|
| `users` | Akun petugas: nama, email/username unik, `password_hash`, `role`, aktif/nonaktif, login terakhir |
| `service_categories` | Administrasi, kependudukan, kategori lain; slug dan urutan tampil |
| `services` | Kategori, slug unik, nama, deskripsi, alur, estimasi teks, dapat diajukan online atau info saja, aktif, terverifikasi, diperbarui oleh/saat |
| `service_requirements` | Layanan, nama syarat, wajib/opsional, jenis dokumen yang diterima, urutan |
| `applications` | Kode registrasi unik, layanan, nama, nomor WhatsApp ternormalisasi, alamat, keperluan, status, persetujuan notifikasi, waktu dibuat/diperbarui; NIK terenkripsi + hash pencarian hanya bila diperlukan |
| `application_documents` | Permohonan, syarat terkait, nama asli, nama simpan acak, MIME, ukuran, checksum, waktu unggah |
| `application_status_history` | Permohonan, status lama/baru, catatan untuk warga, catatan internal, petugas, waktu |
| `complaints` | Kode pelacakan unik, nama opsional, nomor WhatsApp, kategori, isi, foto privat opsional, status, penanggung jawab, tanggapan warga |
| `complaint_status_history` | Riwayat status dan petugas penangan pengaduan |
| `announcements` | Judul, slug, isi, gambar publik opsional, terbit/mulai/berakhir, penulis |
| `village_profiles` | Satu baris profil: nama, sejarah, visi, misi, struktur, alamat, peta/tautan lokasi, jam, kontak |
| `officials` | Pejabat/perangkat: nama, jabatan, NIP bila relevan, tautan ke akun `users`, masa jabatan/delegasi Plt-Plh, foto publik opsional, urutan, aktif; tidak menyimpan gambar tanda tangan sebagai pengganti TTE |
| `service_signer_roles` | Matriks kewenangan: layanan yang boleh ditandatangani jabatan/peran tertentu, prioritas, dasar aturan yang diverifikasi kelurahan |
| `letter_templates` | Template surat per layanan: versi, kop/logo, isi dengan placeholder terdaftar, format nomor, aktif, disetujui oleh/saat |
| `letter_documents` | Versi PDF draft/final per permohonan: jenis, versi, file privat, hash SHA-256, template versi, nomor surat, token verifikasi ter-hash, waktu dibuat/diterbitkan |
| `signing_requests` | Permintaan TTE: permohonan, dokumen, pejabat penandatangan, penyedia PSrE, ID transaksi eksternal, status, waktu minta/selesai, kode error ringkas; tanpa passphrase, OTP, atau kunci privat |
| `download_tokens` | Token unduh sekali pakai/berjangka pendek untuk draft/final: hash token, tujuan, kedaluwarsa, waktu dipakai, pencabutan |
| `settings` | Pengaturan non-rahasia yang dapat diubah admin, misalnya sapaan WhatsApp dan jam layanan |
| `chatbot_logs` | `message_id` unik, jenis peristiwa, pilihan menu, status kirim, waktu; nomor disamarkan/dihash dan isi pesan bebas tidak disimpan lama |
| `notification_logs` | Permohonan/pengaduan, kanal, template/jenis, status kirim, ID pesan Meta, kode error ringkas, waktu |
| `audit_logs` | Petugas, aksi, objek, ringkasan perubahan tanpa data sensitif, IP, waktu |

Indeks penting: kode registrasi/pelacakan unik, status + tanggal permohonan, layanan + status, nomor WhatsApp ternormalisasi untuk verifikasi cek status, slug layanan/pengumuman unik, `message_id` webhook unik untuk idempotensi.

## 9. Rute dan API rencana

Publik memakai halaman server-rendered; API JSON hanya untuk kebutuhan yang jelas, misalnya cek status dan webhook.

```text
GET  /
GET  /layanan/administrasi
GET  /layanan/kependudukan
GET  /layanan/:slug
GET  /pengajuan/:slug
POST /pengajuan/:slug
GET  /pengaduan
POST /pengaduan
GET  /cek-status
POST /cek-status
GET  /unduh/:token                 # token acak berjangka pendek, bukan URL file langsung
GET  /verifikasi/:token            # hasil minimal: keaslian, jenis/nomor surat, penandatangan, waktu terbit
GET  /informasi
GET  /kontak

GET  /admin/login
POST /admin/login
POST /admin/logout
GET  /admin
GET  /admin/permohonan
GET  /admin/permohonan/:id
POST /admin/permohonan/:id/status
GET  /admin/permohonan/:id/dokumen/:documentId
POST /admin/permohonan/:id/koreksi
POST /admin/permohonan/:id/ajukan-tanda-tangan
GET  /admin/tanda-tangan
POST /admin/tanda-tangan/:id/proses   # hanya akun pejabat penandatangan yang berwenang
POST /webhooks/psre                   # bila penyedia mendukung callback, wajib verifikasi
GET  /admin/pengaduan
POST /admin/pengaduan/:id/status
CRUD /admin/layanan, /admin/pengumuman, /admin/profil, /admin/pengguna

GET  /webhooks/whatsapp   # verifikasi Meta
POST /webhooks/whatsapp   # pesan masuk, wajib verifikasi tanda tangan
GET  /health              # tanpa data sensitif
```

## 10. Keamanan dan privasi

- Password di-hash, session cookie aman (`httpOnly`, `sameSite`, `secure` di HTTPS), CSRF pada form admin dan form publik yang mengubah data.
- Query database berparameter; validasi server untuk semua input, bukan hanya validasi browser.
- Upload: batas ukuran per file dan total, whitelist PDF/JPG/PNG, pemeriksaan MIME dan isi file, nama acak, penyimpanan privat, unduh terautentikasi, pencatatan akses dokumen.
- NIK: prinsipnya tidak dikumpulkan. Bila wajib, simpan terenkripsi di level aplikasi, tampilkan tersamar, batasi peran yang dapat melihat, dan catat setiap akses.
- Data pribadi tidak masuk URL, log aplikasi, pesan error, atau analitik publik. Tautan unduh PDF memakai token acak berjangka pendek yang disimpan ter-hash dan dapat dicabut; QR verifikasi hanya memuat token verifikasi, bukan NIK/data pemohon.
- Admin/Carik dapat menyiapkan dan memilih pejabat sesuai kewenangan, tetapi tidak dapat menandatangani atas nama pejabat. Autentikasi TTE (passphrase/OTP/biometrik sesuai PSrE) dilakukan sendiri oleh penandatangan dan tidak pernah disimpan aplikasi.
- PDF final bersifat tidak dapat diubah dari dashboard. Koreksi setelah terbit membuat dokumen/versi baru dengan nomor dan riwayat sesuai tata naskah kelurahan; hash versi lama tetap dapat diverifikasi sebagai dokumen yang pernah diterbitkan/dibatalkan sesuai statusnya.
- Rate limit login, cek status, formulir publik, dan webhook; webhook menolak tanda tangan tidak valid dan memproses `message_id` yang sama hanya sekali.
- Token Meta, kunci enkripsi, dan kredensial database hanya di environment variables; `.env` tidak masuk Git.
- Backup database dan dokumen terenkripsi ke lokasi terpisah, dengan uji restore berkala. Backup tanpa uji restore dianggap belum terbukti.
- Kebijakan retensi disepakati kelurahan: berapa lama dokumen permohonan/pengaduan disimpan, siapa dapat menghapus, dan bagaimana penghapusan dicatat.
- Halaman privasi berbahasa sederhana menjelaskan data yang dikumpulkan, tujuan, siapa yang dapat melihat, dan kontak pertanyaan warga.

## 11. Pengujian dan kriteria selesai

Pengujian dilakukan per tahap dan hasilnya dicatat; fitur tidak disebut berhasil sebelum bukti uji ada.

- Unit: transisi status, pembuatan kode registrasi, normalisasi nomor WhatsApp, parser menu WhatsApp, validasi upload.
- Integrasi: migrasi database bersih, seeder dummy, simpan permohonan + dokumen, riwayat status, login dan hak akses per peran.
- End-to-end: warga mengajukan layanan, petugas mengubah status, warga cek status; warga mengadu, petugas menanggapi.
- Webhook: verifikasi GET Meta, tanda tangan valid/tidak valid, pesan duplikat, menu list, fallback angka, pesan tak dikenali, mode mock.
- PDF/TTE: setiap template A4 menghasilkan draft ber-watermark; koreksi membuat versi draft baru; pejabat di luar matriks kewenangan ditolak; admin tidak bisa menandatangani atas nama pejabat; mode mock tidak pernah menghasilkan status sah; callback/polling PSrE duplikat tidak menerbitkan dokumen dua kali; QR membuka hasil verifikasi minimal; token unduh kedaluwarsa/dicabut ditolak; hash berubah bila PDF final diubah.
- Keamanan: akses admin tanpa login ditolak, dokumen tidak dapat dibuka tanpa login, file berbahaya/terlalu besar ditolak, cek status dengan kode/nomor salah tidak membocorkan data.
- UI: HP kecil, desktop, navigasi keyboard, kontras, teks diperbesar, koneksi lambat.
- Operasional: backup lalu restore ke database uji, restart aplikasi, rotasi token, panduan admin dicoba oleh orang selain pembuatnya.

## 12. Deployment dan serah terima

Environment variables yang direncanakan (nama saja, tanpa nilai rahasia):

```text
APP_URL, APP_ENV, PORT, SESSION_SECRET
DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
UPLOAD_DIR, MAX_UPLOAD_MB
WHATSAPP_MODE, WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID
WHATSAPP_BUSINESS_ACCOUNT_ID, WHATSAPP_VERIFY_TOKEN, META_APP_SECRET
ENCRYPTION_KEY
SIGNING_MODE, PSRE_PROVIDER, PSRE_API_URL, PSRE_CLIENT_ID, PSRE_CLIENT_SECRET
DOWNLOAD_TOKEN_TTL_MINUTES
```

Checklist serah terima:

- Domain, hosting, database, repository, email resmi, aplikasi Meta, WABA, dan nomor WhatsApp berada di bawah kendali kelurahan.
- Minimal dua petugas terlatih; satu super admin kelurahan dan prosedur pemulihan akun tertulis.
- Konten layanan sudah diverifikasi dan diberi tanggal pembaruan.
- Backup otomatis aktif dan restore pernah diuji bersama petugas.
- Panduan admin bergambar, panduan warga satu halaman, daftar biaya berulang dan tanggal perpanjangan.
- Data dummy/demo dihapus atau dipisahkan jelas dari data produksi.
- Akses pribadi mahasiswa KKN dicabut atau diubah menjadi akses pendampingan yang disetujui tertulis.

## 13. Tahapan pengerjaan berikutnya

1. **Validasi rancangan ini** dengan Reyes dan, bila memungkinkan, perangkat kelurahan.
2. **Scaffold proyek**: struktur folder, Express/EJS/Bootstrap, konfigurasi environment, halaman publik statis dengan data dummy terstruktur.
3. **Database dan konten**: migrasi, seeder layanan/pengumuman/profil, halaman layanan dari database.
4. **Permohonan, PDF draft, dan pengaduan**: formulir, upload privat, kode registrasi, template surat, PDF A4 ber-watermark, unduhan aman, cek status.
5. **Dashboard admin/Carik dan penandatanganan**: login, peran, matriks kewenangan pejabat, koreksi tercatat, penomoran, antrean TTE, adaptor PSrE mode mock/sandbox, QR verifikasi, PDF final.
6. **WhatsApp**: mode mock, webhook, menu list, tautan dinamis, notifikasi/template termasuk pemberitahuan PDF final.
7. **Pengujian menyeluruh dan perbaikan**.
8. **Deployment, dokumentasi, pelatihan, dan serah terima**.

## 14. Hal yang perlu divalidasi sebelum kode jauh berjalan

1. Nama kelurahan, logo, alamat, kontak resmi, jam operasional, dan struktur perangkat.
2. Layanan mana yang benar-benar dapat diajukan online ke kelurahan, mana yang hanya informasi atau pengantar.
3. Persyaratan resmi tiap layanan dan estimasi proses yang boleh dijanjikan.
4. Apakah NIK dan upload dokumen memang diperlukan untuk tiap layanan.
5. Nomor WhatsApp resmi dan pemilik akun Meta Business/WABA; apakah verifikasi bisnis sudah tersedia.
6. Anggaran domain/hosting dan siapa membayar biaya berulang setelah KKN.
7. Siapa admin dan petugas penangan, serta kebijakan retensi dokumen warga.
8. Tenggat KKN, jadwal demo/serah terima, dan kebutuhan laporan kampus.
9. Sapaan pembuka dan bahasa layanan yang disetujui kelurahan.
10. Format kop surat, logo, redaksi resmi tiap template, format dan urutan nomor surat, serta siapa menyetujui template.
11. Matriks kewenangan penandatangan per jenis surat, termasuk aturan Plt/Plh dan delegasi.
12. Jalur TTE resmi yang akan dipakai kelurahan/pemerintah daerah (misalnya melalui BSrE/Diskominfo atau PSrE lain), status perjanjian, sertifikat pejabat, biaya per tanda tangan, dan ketersediaan API/sandbox.
13. Berapa lama tautan unduh PDF berlaku dan apakah warga juga mengambil salinan fisik/legalisasi di kantor.

## 15. Spesifikasi fitur final: surat, PDF, QR, dan TTE

### 15.1 Alur warga

1. Warga memilih layanan dari menu WhatsApp dan menerima tautan formulir layanan tersebut.
2. Warga mengisi identitas dan keperluan, mengunggah dokumen persyaratan, menyetujui pemrosesan data, lalu menekan **Kirim Pengajuan**.
3. Backend memvalidasi data/file dalam satu transaksi: simpan permohonan, simpan dokumen privat, buat kode registrasi, buat PDF draft dari template layanan versi aktif.
4. Halaman berhasil menampilkan kode registrasi, status awal, preview PDF draft, dan tombol unduh draft. Preview/unduhan dilindungi sesi pengajuan singkat atau token acak berjangka pendek, karena draft dapat memuat data pribadi.
5. Setiap halaman draft berukuran A4, berkop surat, dan ber-watermark jelas **DRAFT / BELUM DISAHKAN**. Draft tidak memiliki nomor surat final dan tidak boleh dinyatakan sebagai dokumen sah.

Jenis template awal: surat domisili, surat pengantar, surat keterangan usaha, SKTM, dan surat administrasi lain yang dikonfigurasi admin. Placeholder yang diizinkan dibatasi daftar putih, misalnya nama, NIK tersamar/penuh sesuai kebutuhan surat, alamat, keperluan, tempat/tanggal, nama/jabatan penandatangan, dan nomor surat. Redaksi resmi tiap template wajib disetujui kelurahan sebelum aktif.

### 15.2 Pemeriksaan admin/Carik dan koreksi

- Admin/Carik melihat antrean, data pemohon, dokumen persyaratan, PDF draft, dan riwayat.
- Koreksi kesalahan data tidak menimpa diam-diam: sistem mencatat nilai lama, nilai baru, alasan, petugas, dan waktu, lalu membuat versi PDF draft baru. Perubahan identitas inti dapat memerlukan konfirmasi ulang warga sesuai kebijakan kelurahan.
- Admin memilih pejabat dari dropdown yang **disaring matriks kewenangan** untuk jenis surat tersebut: Lurah, Carik/Sekretaris Kelurahan, Kasi Pemerintahan, atau pejabat berwenang lain. Nama jabatan “Carik” dibuat dapat dikonfigurasi mengikuti struktur setempat.
- Setelah pemeriksaan lolos, admin mengunci versi data yang akan ditandatangani, menetapkan/mencadangkan nomor surat sesuai tata naskah, dan mengirimnya ke antrean penandatangan. Data terkunci tidak dapat diubah; perubahan berarti membatalkan permintaan tanda tangan dan membuat versi baru.

Penomoran harus unik dan aman dari proses bersamaan, misalnya dengan tabel urutan per tahun/jenis surat dan transaksi database. Aturan apakah nomor dicadangkan sebelum TTE atau ditetapkan setelah TTE berhasil mengikuti administrasi kelurahan dan harus mencegah nomor ganda.

### 15.3 Penandatanganan elektronik tersertifikasi

- Penandatanganan resmi memakai sertifikat elektronik dari PSrE yang diakui, melalui jalur yang disetujui kelurahan/pemerintah daerah. Untuk instansi pemerintah, jalur BSrE melalui pemerintah daerah/Diskominfo perlu dicek lebih dahulu; PSrE lain hanya dipilih bila dasar kerja sama, biaya, dan API-nya jelas.
- Admin hanya menyiapkan dokumen dan memilih pejabat. Pejabat yang bersangkutan masuk dengan akunnya sendiri dan menyelesaikan autentikasi TTE sesuai PSrE. Aplikasi tidak menyimpan passphrase, OTP, kunci privat, atau gambar tanda tangan untuk ditempel sebagai pengganti TTE.
- Adaptor penandatanganan memiliki tiga mode: `mock` untuk demo alur tanpa keabsahan, `sandbox` untuk uji penyedia, dan `production` untuk dokumen resmi. UI dan status harus membedakan ketiganya secara mencolok.
- Sistem mencatat penyedia, ID transaksi, pejabat, waktu, status, dan hash dokumen. Callback PSrE diverifikasi dan dibuat idempoten; bila callback tidak tersedia, status diperiksa berkala dengan batas percobaan dan antrean gagal yang dapat ditindaklanjuti petugas.
- Bila integrasi belum aktif, dokumen berhenti sebagai draft/menunggu tanda tangan. Tidak ada watermark yang dihilangkan, nomor final yang dinyatakan terbit, atau pesan “sudah sah” sebelum TTE resmi berhasil.

### 15.4 PDF final dan QR verifikasi

Setelah TTE berhasil:

1. Sistem menyimpan PDF final hasil mekanisme PSrE di penyimpanan privat, menghitung hash SHA-256, dan mengunci versi tersebut.
2. PDF final tidak ber-watermark draft, memuat nomor surat, tempat/tanggal, nama/jabatan penandatangan, tanda tangan elektronik resmi, dan QR verifikasi.
3. QR mengarah ke halaman verifikasi SIKELURAH dengan token acak. Halaman hasil hanya menampilkan status keaslian, jenis dan nomor surat, kelurahan penerbit, nama/jabatan penandatangan, serta waktu terbit. Halaman itu tidak menampilkan NIK, alamat, keperluan, atau isi surat.
4. Verifikasi membandingkan token dan hash dokumen yang tercatat. Dokumen yang dibatalkan/diganti ditampilkan statusnya, bukan dianggap tetap berlaku.
5. Riwayat persetujuan menampilkan siapa memeriksa, siapa menyetujui untuk ditandatangani, siapa menandatangani, dan kapan, tanpa membuka catatan internal ke publik.

QR adalah alat bantu pengecekan, bukan pengganti validasi kriptografis tanda tangan elektronik pada PDF. Panduan verifikasi perlu menjelaskan keduanya secara sederhana.

### 15.5 Pengiriman ke warga melalui WhatsApp

Pesan final mengikuti isi yang diminta, dengan variabel jenis surat, nama pemohon, nomor surat, dan status selesai. Tautan PDF di dalam pesan adalah tautan unduh bertoken berjangka pendek, bukan URL file permanen. Bila token kedaluwarsa, warga dapat meminta tautan baru setelah verifikasi kode registrasi dan nomor WhatsApp.

Tombol yang direncanakan:

- **Unduh PDF** — tombol URL bertoken.
- **Lihat Status** — tombol URL ke cek status.
- **Hubungi Petugas** — tombol telepon ke nomor resmi atau quick reply yang memicu menu kontak, dipilih mengikuti format template yang disetujui Meta.

Template WhatsApp dapat memuat maksimal dua tombol URL dan satu tombol nomor telepon, sehingga tiga tombol tersebut layak dirancang sebagai template, dengan persetujuan Meta dan variabel tautan di akhir URL. Bila template belum disetujui atau pengiriman gagal, status dan tautan tetap tersedia melalui cek status, dan kegagalan tercatat di `notification_logs` untuk ditindaklanjuti petugas.

### 15.6 Teknologi dokumen

- PDFKit atau pdf-lib dipilih setelah uji kecil template A4, font Indonesia, kop/logo, watermark, QR, dan pemecahan halaman. Keduanya hanya membuat/menyusun PDF; keabsahan berasal dari TTE PSrE, bukan dari library PDF.
- Generator QR membuat QR dari URL verifikasi bertoken.
- Font dan logo disimpan sebagai aset versi terkendali agar hasil PDF konsisten di server.
- Pembuatan PDF berjalan di backend dan terhubung ke database; file hasil tidak disimpan di folder publik atau repository.

Rekomendasi langkah berikutnya: setujui revisi fitur final ini dan stack monolith Express + EJS + Bootstrap + MySQL, lalu mulai Tahap 2 dengan scaffold, skema database, dan satu template PDF draft dummy yang dapat diuji ujung ke ujung sebelum integrasi PSrE produksi.
