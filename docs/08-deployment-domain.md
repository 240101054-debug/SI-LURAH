# Deployment dan Domain SIKELURAH

## Rekomendasi domain

Website resmi Kalurahan Kanigoro yang ditemukan adalah:

```text
https://desakanigoro.gunungkidulkab.go.id
```

SIKELURAH sebaiknya memakai subdomain resmi di bawah domain tersebut, misalnya:

```text
layanan.desakanigoro.gunungkidulkab.go.id
```

Alternatif:

```text
sikelurah.desakanigoro.gunungkidulkab.go.id
```

Subdomain harus diminta melalui pengelola domain pemerintah daerah/Diskominfo. Jangan memakai domain pribadi mahasiswa untuk layanan resmi jangka panjang.

Alamat kantor yang tercantum pada website resmi adalah Jl. Pantai Ngrenehan KM 6,5, Mendak 003/003, Kanigoro, Saptosari, Gunungkidul. Tetap konfirmasi alamat, kontak, dan jam layanan sebelum publikasi.

## Kebutuhan server

Pilihan hemat dan mudah dirawat:

- VPS Linux 2 vCPU, RAM 2–4 GB, storage SSD minimal 40 GB.
- Docker dan Docker Compose.
- IP publik statis.
- Port 80 dan 443 terbuka.
- Backup eksternal terenkripsi.
- Akun server, domain, email, dan pembayaran atas nama kalurahan/pemerintah daerah.

Aplikasi, MySQL, dan Caddy berjalan sebagai container. Caddy mengambil sertifikat HTTPS otomatis setelah DNS mengarah ke server.

## DNS

Minta pengelola domain membuat record:

```text
Type: A
Name: layanan
Value: IP publik server
TTL: 300
```

Jika server memiliki IPv6, tambahkan record AAAA. Tunggu propagasi DNS sebelum menjalankan Caddy agar sertifikat HTTPS dapat diterbitkan.

## Instalasi pertama

```bash
git clone <repository-sikelurah> sikelurah
cd sikelurah
cp .env.production.example .env.production
nano .env.production
```

Isi domain, email resmi, password database kuat, dan `ENCRYPTION_KEY`:

```bash
openssl rand -hex 32
```

Periksa konfigurasi:

```bash
npm run deploy:check
```

Jalankan database, migrasi, lalu seluruh layanan:

```bash
docker compose -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.prod.yml run --rm app npm run db:setup
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

Buat akun super admin pertama:

```bash
docker compose -f docker-compose.prod.yml run --rm \
  -e ADMIN_NAME="Nama Admin" \
  -e ADMIN_EMAIL="admin@domain-resmi" \
  -e ADMIN_ROLE="super_admin" \
  app npm run admin:create
```

Script akan meminta kata sandi secara interaktif bila `ADMIN_PASSWORD` tidak diisi.

Periksa:

```bash
curl https://layanan.desakanigoro.gunungkidulkab.go.id/health
```

## Impor data Kanigoro

Workbook warga tidak boleh masuk repository atau image Docker. Salin file melalui jalur aman ke server, lalu impor dengan kunci enkripsi production:

```bash
docker compose -f docker-compose.prod.yml cp ./desakanigoro.gunungkidulkab.go.id.xlsx app:/tmp/data-kanigoro.xlsx
docker compose -f docker-compose.prod.yml exec app \
  npm run import:kanigoro -- /tmp/data-kanigoro.xlsx --replace
docker compose -f docker-compose.prod.yml exec app rm /tmp/data-kanigoro.xlsx
```

Hapus salinan workbook dari server setelah impor dan verifikasi selesai.

## Webhook production

Setelah HTTPS aktif:

- WhatsApp Meta: `https://layanan.desakanigoro.gunungkidulkab.go.id/webhooks/whatsapp`
- Callback PSrE: `https://layanan.desakanigoro.gunungkidulkab.go.id/webhooks/psre`

Aktifkan mode production hanya setelah token, template, sertifikat, dan persetujuan resmi siap.

## Backup

```bash
npm run deploy:backup
```

Backup mencakup database dan storage privat. Simpan salinan terenkripsi di lokasi lain, uji restore berkala, dan backup `ENCRYPTION_KEY` secara terpisah. Tanpa kunci tersebut, data terenkripsi tidak dapat dipulihkan.

Restore:

```bash
bash scripts/deploy/restore.sh \
  backups/sikelurah-db-YYYYMMDD-HHMMSS.sql.gz \
  backups/sikelurah-storage-YYYYMMDD-HHMMSS.tar.gz
```

## Update

```bash
git pull
npm run deploy:update
```

Script update memeriksa konfigurasi, membuat backup, membangun image, menjalankan migrasi, dan menyalakan layanan.

## Checklist sebelum publikasi

- [ ] Subdomain resmi disetujui dan DNS aktif.
- [ ] HTTPS valid.
- [ ] Akun server/domain/email dikuasai kalurahan.
- [ ] Password database dan encryption key kuat serta dibackup aman.
- [ ] Akun admin/Carik/pejabat dibuat dengan peran benar.
- [ ] Profil, kontak, jam layanan, logo, dan perangkat diverifikasi.
- [ ] Persyaratan, redaksi template, penomoran, dan kewenangan penandatangan diverifikasi.
- [ ] Data warga hanya dapat diakses petugas berwenang.
- [ ] Backup dan restore sudah diuji.
- [ ] WhatsApp production dan template Meta disetujui, atau mode mock dinyatakan jelas.
- [ ] TTE production aktif, atau dokumen dinyatakan draft/belum disahkan.
- [ ] Prosedur insiden, reset akun, dan serah terima disepakati.
