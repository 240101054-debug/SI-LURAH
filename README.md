# SIKELURAH

Sistem Informasi dan Layanan Digital Kelurahan.

Tahap saat ini: **profil/data Kanigoro + website publik + MySQL + upload dokumen + PDF draft + data penduduk privat + WhatsApp Cloud API + dashboard admin/Carik + pengaduan publik + QR verifikasi + template surat per layanan + penomoran surat final + persiapan TTE PSrE + deployment production + panduan serah terima + sistem terpadu AI/QR/Excel + CRUD tanda tangan QR + simulator bot WhatsApp + Twilio WhatsApp Sandbox + 360Dialog WhatsApp Sandbox untuk uji coba**.

Yang sudah terhubung:

- Layanan dan persyaratan dibaca dari MySQL.
- Pengajuan surat disimpan persisten ke MySQL.
- Dokumen persyaratan PDF/JPG/PNG diunggah ke penyimpanan privat dengan nama acak, validasi isi file, batas ukuran/jumlah, dan hash SHA-256.
- PDF draft A4 ber-watermark dibuat setelah pengajuan dan metadata-nya disimpan di database.
- Kode registrasi, riwayat status awal, token unduh bertenggat, dan cek status tersimpan di MySQL.
- NIK, bila diisi, disimpan terenkripsi AES-256-GCM dan ditampilkan tersamar pada PDF draft.
- Profil Kalurahan Kanigoro, 10 dusun, dan statistik agregat rumah tangga tampil di beranda serta halaman informasi.
- Workbook rumah tangga/anggota dapat diimpor ke tabel privat; nama, NIK, nomor KK, dan tanggal lahir terenkripsi dan tidak ditampilkan publik.
- CRUD tanda tangan QR/gambar per pejabat, pilihan tanda tangan oleh admin, dan QR di blok penandatangan PDF.
- Simulator bot WhatsApp di `/bot-whatsapp` untuk mencoba menu dan bahasa alami sebelum nomor Meta/WABA aktif.
- Twilio WhatsApp Sandbox di `POST /webhooks/twilio/whatsapp` untuk uji coba dari WhatsApp asli sebelum verifikasi Meta selesai; hanya demo, bukan nomor resmi kalurahan.
- Kapso WhatsApp Sandbox di `POST /webhooks/kapso/whatsapp` untuk uji coba beberapa penguji dengan kode aktivasi 6 karakter, menu tombol/CTA, dan webhook Raw Meta bertanda tangan HMAC; hanya demo sandbox, bukan nomor resmi kalurahan.
- 360Dialog WhatsApp Sandbox di `POST /webhooks/360dialog/whatsapp` untuk uji coba dari WhatsApp asli dengan API key sandbox, webhook yang diatur via script, menu interaktif/CTA, dukungan penerima BSUID, dan fallback teks bertautan; hanya demo dengan batas sandbox, bukan nomor resmi kalurahan.
- Asisten AI WhatsApp bahasa alami, QR persetujuan pejabat, dashboard impor/cari/perbarui Excel anti-duplikasi, dan isi otomatis formulir dari data kalurahan.
- Panduan serah terima kalurahan: SOP permohonan/pengaduan/penomoran/TTE, keamanan data, backup, insiden, pelatihan, inventaris aset, dan berita acara.
- Deployment production: Docker aplikasi/MySQL/Caddy, HTTPS otomatis, subdomain resmi, pemeriksaan konfigurasi, backup/restore, dan update.
- Persiapan TTE PSrE: mode mock/sandbox/production, antrean pejabat, PDF siap TTE, simulasi tidak sah, adapter API generik, callback HMAC, PDF final privat, dan notifikasi WhatsApp setelah production berhasil.
- Penomoran surat final: urutan atomik per layanan/tahun, format dan kode dapat diatur, nomor manual unik, reservasi/pembatalan tercatat, dan nomor masuk PDF draft serta QR verifikasi.
- Template surat per layanan dengan field khusus, redaksi berbeda pada PDF, editor dashboard, dan versi template di database.
- Pengaduan publik dengan foto privat, kode pelacakan PGD, cek status, dan tindak lanjut dashboard.
- QR verifikasi pada PDF draft menuju halaman metadata minimal; draft dinyatakan belum disahkan sampai TTE PSrE selesai.
- Dashboard admin/Carik di `/admin`: login berperan, ringkasan, pemeriksaan permohonan/dokumen/draft, perubahan status, koreksi tercatat dengan draft versi baru, pemilihan pejabat, pengelolaan layanan/profil/pejabat/pengguna, pengaduan, pencarian penduduk privat, CSRF, dan audit log.
- WhatsApp Cloud API: webhook terverifikasi tanda tangan Meta, menu list 6 layanan, tombol CTA tautan, cek status via kode registrasi, idempotensi pesan, log status pengiriman, dan notifikasi template. Mode bawaan mock sampai token/WABA resmi diisi.

> Profil wilayah dan statistik agregat memakai workbook Kalurahan Kanigoro yang diberikan Reyes. Persyaratan layanan, redaksi surat, kontak, jam operasional, dan struktur perangkat masih harus diverifikasi pihak kalurahan sebelum produksi. PDF draft belum disahkan. Dokumen final hanya sah setelah penandatanganan elektronik tersertifikasi oleh pejabat berwenang melalui PSrE yang diakui dan jalur yang disetujui kelurahan/pemerintah daerah.

## Menjalankan dengan MySQL

Prasyarat: Node.js 20+ dan MySQL 8/MariaDB, atau Docker.

```bash
npm install
cp .env.example .env
```

Di Windows gunakan `copy .env.example .env`. Sesuaikan kredensial database di `.env`, lalu buat `ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Salin hasil 64 karakter hex tersebut ke `ENCRYPTION_KEY` di `.env`. Simpan kunci ini aman dan buat cadangannya; tanpa kunci yang sama, NIK terenkripsi tidak dapat dibaca kembali.

### Opsi A: MySQL melalui Docker

```bash
docker compose up -d
npm run db:setup
npm test
npm run dev
```

### Opsi B: MySQL/MariaDB yang sudah terpasang

Buat database dan pengguna aplikasi, misalnya:

```sql
CREATE DATABASE sikelurah CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sikelurah'@'localhost' IDENTIFIED BY 'ganti-password-ini';
GRANT ALL PRIVILEGES ON sikelurah.* TO 'sikelurah'@'localhost';
FLUSH PRIVILEGES;
```

Samakan `DB_NAME`, `DB_USER`, dan `DB_PASSWORD` di `.env`, lalu:

```bash
npm run db:setup
npm test
npm run dev
```

Buka `http://localhost:3000`. Endpoint `http://localhost:3000/health` menampilkan mode penyimpanan dan status database.

`npm run db:setup` menjalankan migrasi yang belum diterapkan dan seeder profil/layanan. Migrasi dicatat di tabel `schema_migrations`, sehingga perintah ini aman dijalankan ulang.

### Mengimpor workbook Kanigoro

File workbook asli tidak disertakan dalam paket proyek dan tidak boleh diunggah ke GitHub publik. Setelah `ENCRYPTION_KEY` diatur dan migrasi berjalan:

```bash
npm run import:kanigoro -- /path/desakanigoro.gunungkidulkab.go.id.xlsx --replace
```

Impor membaca sheet `RT` dan `ART`, menyimpan indikator rumah tangga serta pendidikan sebagai JSON privat, dan mengenkripsi nama, NIK, nomor KK, serta tanggal lahir. Halaman publik hanya menampilkan statistik agregat. Akses data per warga menunggu dashboard petugas terautentikasi dengan audit log.

## Alur yang dapat dicoba

1. Buka layanan Surat Domisili.
2. Isi formulir dengan data dummy.
3. Unggah 1–5 dokumen PDF/JPG/PNG, maksimal 5 MB per file.
4. Sistem menyimpan pengajuan dan dokumen, lalu membuat PDF draft ber-watermark.
5. Simpan kode registrasi dan cek status memakai nomor WhatsApp yang sama.
6. Preview/unduh PDF draft melalui tautan bertoken yang berlaku 30 menit.

Dokumen unggahan berada di `storage-private/uploads/` dan PDF draft di `storage-private/drafts/`. Folder ini tidak dilayani sebagai file publik dan isinya tidak masuk Git. Akses dokumen persyaratan oleh petugas akan dibuat pada dashboard admin dengan autentikasi dan audit log.

## Mode demo tanpa database

Untuk melihat tampilan tanpa MySQL:

```bash
DATA_STORE=memory npm run dev
```

Di Windows PowerShell:

```powershell
$env:DATA_STORE='memory'; npm run dev
```

Mode memory hanya untuk demo/pengujian. Pengajuan hilang saat server dimulai ulang dan tidak boleh dipakai untuk pelayanan resmi.

## Pengujian

```bash
npm test
```

Tes integrasi database nyata, setelah `npm run db:setup`:

```bash
MYSQL_INTEGRATION=1 npm run test:integration
```

Di Windows PowerShell:

```powershell
$env:MYSQL_INTEGRATION='1'; npm run test:integration
```

## Struktur

```text
docs/                    Rancangan dan dokumentasi
public/                  CSS/JS publik
scripts/db.js            Migrasi dan seeder database
src/config/              Konfigurasi environment
src/data/                Profil agregat Kanigoro dan data layanan mode memory
src/modules/public/      Rute website publik dan upload
src/modules/whatsapp/    Webhook Meta, simulator, Twilio Sandbox, dan 360Dialog Sandbox
src/repositories/        Koneksi dan repository MySQL/memory
src/services/            PDF draft, enkripsi, validasi upload, kode registrasi
src/views/               Template EJS
database/                Migrasi dan seeder MySQL
storage-private/         Upload dan draft privat, tidak masuk Git
tests/                   Pengujian otomatis dan integrasi
docker-compose.yml       MySQL 8 untuk pengembangan lokal
```

## Tahap berikutnya

1. Login serta dashboard admin/Carik dengan peran dan audit log.
2. Pemeriksaan dokumen persyaratan dan koreksi data tercatat.
3. Matriks kewenangan pejabat dan antrean tanda tangan.
4. Aktivasi akun Meta/WABA dan nomor WhatsApp resmi kalurahan.
5. Integrasikan PSrE mode sandbox, QR verifikasi, dan PDF final.
6. Uji keamanan, backup/restore, deployment, pelatihan, dan serah terima.

Lihat `docs/01-analisis-dan-rancangan.md` untuk rancangan lengkap, `docs/02-whatsapp-cloud-api.md` untuk aktivasi Meta/WABA, `docs/03-dashboard-admin-carik.md` untuk akun serta alur petugas, `docs/04-pengaduan-dan-qr-verifikasi.md` untuk pengaduan/verifikasi, `docs/05-template-surat.md` untuk template surat, `docs/06-penomoran-surat.md` untuk penomoran, `docs/07-tte-psre.md` untuk TTE, `docs/08-deployment-domain.md` untuk deployment, dan `docs/09-panduan-serah-terima-kalurahan.md` untuk SOP/serah terima, `docs/10-sistem-terpadu-ai-qr-excel.md` untuk alur terpadu, `docs/11-aktivasi-nomor-tes-meta.md` untuk nomor tes Meta, `docs/12-twilio-whatsapp-sandbox.md` untuk uji coba Twilio WhatsApp Sandbox, dan `docs/13-360dialog-whatsapp-sandbox.md` untuk uji coba 360Dialog WhatsApp Sandbox, dan `docs/14-kapso-whatsapp-sandbox.md` untuk uji coba Kapso WhatsApp Sandbox beberapa penguji.
