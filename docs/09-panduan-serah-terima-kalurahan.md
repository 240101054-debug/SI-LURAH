# Panduan Serah Terima SIKELURAH kepada Kalurahan Kanigoro

**SIKELURAH — Sistem Informasi dan Layanan Digital Kalurahan**  
Kalurahan Kanigoro, Kapanewon Saptosari, Kabupaten Gunungkidul, Daerah Istimewa Yogyakarta

Dokumen ini adalah panduan operasional dan serah terima SIKELURAH dari tim KKN kepada perangkat Kalurahan Kanigoro. Panduan ini tidak menggantikan ketentuan resmi pemerintah daerah, kebijakan kalurahan, dokumentasi Meta, atau dokumentasi BSrE/PSrE.

---

## 1. Tujuan serah terima

Serah terima bertujuan memastikan:

1. Kalurahan menguasai domain, server, repository, akun WhatsApp/Meta, database, dan dokumen sistem.
2. Perangkat kalurahan dapat mengoperasikan layanan tanpa bergantung pada mahasiswa KKN.
3. Data masyarakat tetap privat dan hanya diakses petugas berwenang.
4. Dokumen yang belum ditandatangani secara elektronik tersertifikasi tidak dinyatakan sah.
5. Ada prosedur jelas untuk permohonan, pengaduan, penomoran, TTE, backup, insiden, dan pergantian petugas.

## 2. Ringkasan sistem

SIKELURAH terdiri dari:

- **WhatsApp** sebagai pintu masuk layanan.
- **Website pelayanan** untuk informasi, pengajuan surat, pengaduan, dan cek status.
- **Dashboard admin/Carik** untuk pemeriksaan dan pengelolaan.
- **Database MySQL** untuk layanan, permohonan, dokumen, pengaduan, pejabat, template, penomoran, dan data kependudukan privat.
- **PDF draft otomatis** ber-watermark DRAFT/BELUM DISAHKAN.
- **QR verifikasi** dengan metadata minimal.
- **Penomoran surat** per layanan dan tahun.
- **Persiapan TTE PSrE** dengan mode mock, sandbox, dan production.
- **Deployment Docker** untuk aplikasi, MySQL, dan HTTPS.

Alur utama:

```text
Warga membuka WhatsApp
→ memilih layanan
→ mengisi formulir website dan mengunggah persyaratan
→ sistem membuat kode registrasi dan PDF draft
→ admin/Carik memeriksa dan mengoreksi bila perlu
→ nomor surat dicadangkan
→ pejabat dipilih sesuai kewenangan
→ pejabat mengautentikasi TTE melalui PSrE
→ PDF final tersimpan
→ warga menerima tautan unduh melalui WhatsApp
```

Selama TTE production belum aktif, alur berhenti pada draft/menunggu tanda tangan. Dokumen tersebut **belum sah**.

## 3. Peran dan tanggung jawab

| Peran | Tanggung jawab utama |
|---|---|
| Lurah | Penanggung jawab layanan, persetujuan kebijakan, penandatangan sesuai kewenangan |
| Carik/Sekretaris | Pemeriksaan permohonan, administrasi surat, penomoran, koordinasi pejabat |
| Kasi Pemerintahan | Pemeriksaan layanan pemerintahan/kependudukan dan penandatangan sesuai kewenangan |
| Admin sistem | Akun petugas, layanan, template, profil, backup, pemantauan |
| Petugas pelayanan | Pemeriksaan awal, status permohonan, pengaduan |
| Pejabat penandatangan | Memeriksa dokumen dan mengautentikasi TTE sendiri |
| Pengelola teknis/Diskominfo | Domain, server, keamanan, integrasi BSrE/PSrE bila diperlukan |

Prinsip penting:

- Satu orang satu akun. Jangan berbagi kata sandi.
- Admin tidak menandatangani atas nama pejabat.
- Passphrase, OTP, PIN, dan kunci privat pejabat tidak boleh diberikan kepada admin atau mahasiswa.
- Petugas yang pindah tugas harus segera dinonaktifkan akunnya.

## 4. Aset yang diserahterimakan

### 4.1 Kode dan dokumentasi

- Repository SIKELURAH.
- Paket source code versi serah terima.
- Panduan analisis dan rancangan.
- Panduan WhatsApp Cloud API.
- Panduan dashboard admin/Carik.
- Panduan pengaduan dan QR verifikasi.
- Panduan template surat.
- Panduan penomoran surat.
- Panduan TTE PSrE.
- Panduan deployment dan domain.
- Panduan serah terima ini.

### 4.2 Infrastruktur

- Domain/subdomain resmi.
- Server/VPS dan panel pengelolaannya.
- Database MySQL.
- Storage dokumen privat.
- Sertifikat HTTPS.
- Backup database dan storage.
- Email resmi untuk pemulihan akun.

### 4.3 Akun layanan

- Repository kode.
- Penyedia server/domain.
- Meta Business/WABA dan nomor WhatsApp resmi.
- BSrE/PSrE dan sertifikat pejabat.
- Email resmi kalurahan.

### 4.4 Data

- Profil dan statistik agregat Kanigoro.
- Data rumah tangga dan anggota rumah tangga privat yang telah diimpor dengan persetujuan.
- Data layanan dan persyaratan.
- Template surat dan format penomoran.
- Data pejabat dan kewenangan.
- Riwayat permohonan, pengaduan, koreksi, penomoran, dan audit.

Workbook warga asli tidak boleh dimasukkan ke repository publik. File tersebut hanya disimpan pada media aman yang disetujui kalurahan.

## 5. Pemeriksaan sebelum serah terima

### 5.1 Konten resmi

- [ ] Nama dan alamat kantor benar.
- [ ] Nomor telepon/WhatsApp dan email resmi benar.
- [ ] Jam layanan benar.
- [ ] Logo dan kop surat disetujui.
- [ ] Sejarah, visi-misi, dan struktur organisasi diverifikasi.
- [ ] Nama Lurah, Carik, Kasi, dan perangkat lain benar.
- [ ] Layanan yang dapat diajukan online disetujui.
- [ ] Persyaratan setiap layanan diverifikasi.
- [ ] Redaksi template surat disetujui.
- [ ] Kode dan format nomor surat disetujui.
- [ ] Matriks kewenangan penandatangan, termasuk Plt/Plh, disetujui.

### 5.2 Teknis

- [ ] Domain resmi aktif dan HTTPS valid.
- [ ] Halaman `/health` menunjukkan database sehat.
- [ ] Akun super admin, admin, Carik, petugas, dan pejabat dibuat.
- [ ] Kata sandi awal diganti.
- [ ] Backup pertama dibuat dan restore diuji.
- [ ] `ENCRYPTION_KEY` dibackup terpisah secara aman.
- [ ] WhatsApp production aktif atau mode mock dinyatakan jelas.
- [ ] TTE production aktif atau dokumen dinyatakan draft.
- [ ] Data pribadi tidak tampil pada halaman publik.
- [ ] Uji pengajuan, koreksi, penomoran, pengaduan, dan cek status selesai.

## 6. SOP permohonan surat

### 6.1 Penerimaan

1. Warga mengajukan melalui website dari tautan WhatsApp.
2. Sistem memberikan kode registrasi `SKL-XXXX-XXXX`.
3. Sistem membuat PDF draft ber-watermark.
4. Petugas membuka dashboard dan memeriksa permohonan baru.

### 6.2 Pemeriksaan

Petugas memeriksa:

- identitas pemohon;
- nomor WhatsApp;
- alamat dan dusun;
- keperluan;
- field khusus layanan;
- dokumen persyaratan;
- kesesuaian data dengan dokumen pendukung;
- kewenangan kalurahan atas surat yang diminta.

Status yang digunakan:

- **Menunggu pemeriksaan**: baru diterima.
- **Sedang diproses**: sedang diperiksa/disiapkan.
- **Memerlukan perbaikan dokumen**: warga harus melengkapi/memperbaiki.
- **Menunggu tanda tangan**: siap diteruskan kepada pejabat.
- **Selesai diterbitkan**: TTE production berhasil dan PDF final tersedia.
- **Ditolak**: tidak dapat diproses dengan alasan jelas.

Catatan untuk warga harus sopan, jelas, dan tidak memuat data pribadi pihak lain.

### 6.3 Koreksi

1. Admin/Carik membuka detail permohonan.
2. Perbaiki hanya data yang terbukti salah.
3. Isi alasan koreksi.
4. Simpan koreksi.
5. Sistem mencatat nilai lama, nilai baru, petugas, waktu, dan membuat draft versi baru.
6. Periksa PDF draft terbaru sebelum penomoran/TTE.

Jangan mengubah data berdasarkan dugaan. Bila ragu, minta klarifikasi warga atau dokumen pendukung.

### 6.4 Penolakan dan perbaikan

- Jelaskan dokumen yang kurang atau alasan penolakan.
- Jangan meminta warga mengirim NIK, KK, atau dokumen sensitif melalui chat pribadi petugas.
- Arahkan warga menggunakan formulir resmi SIKELURAH.
- Bila layanan bukan kewenangan kalurahan, jelaskan instansi tujuan sesuai ketentuan yang telah diverifikasi.

## 7. SOP penomoran surat

1. Pastikan data dan draft sudah benar.
2. Admin/Carik menekan **Cadangkan nomor surat**.
3. Sistem mengambil nomor urut berikutnya per layanan dan tahun.
4. Periksa nomor pada PDF draft versi terbaru.
5. Teruskan kepada pejabat penandatangan.
6. Setelah TTE production berhasil, nomor menjadi **diterbitkan**.

Ketentuan:

- Nomor manual hanya digunakan bila mengikuti register resmi.
- Nomor yang pernah digunakan tidak dapat digunakan lagi.
- Nomor yang dibatalkan tidak dipakai ulang.
- Pembatalan wajib disertai alasan.
- Nomor urut berikutnya hanya diubah admin/Carik untuk menyelaraskan register resmi.
- Perubahan kode/format nomor harus disetujui kalurahan.

## 8. SOP tanda tangan elektronik

### 8.1 Persiapan

1. Pastikan pejabat aktif dan berwenang.
2. Pastikan akun dashboard pejabat terhubung ke data pejabat.
3. Pastikan sertifikat elektronik pejabat aktif.
4. Pastikan nomor surat sudah dicadangkan.
5. Admin/Carik menekan **Siapkan sesi TTE PSrE**.
6. Pejabat membuka antrean TTE dengan akunnya sendiri.

### 8.2 Penandatanganan

1. Pejabat memeriksa jenis surat, pemohon, isi, dan nomor surat.
2. Pejabat melanjutkan ke halaman autentikasi PSrE.
3. Pejabat memasukkan passphrase/OTP/biometrik langsung pada sistem PSrE.
4. Sistem menerima callback keberhasilan.
5. PDF final, hash, metadata sertifikat, dan waktu tanda tangan tersimpan.
6. Warga menerima notifikasi dan tautan unduh.

### 8.3 Larangan

- Admin tidak boleh mengetahui passphrase/OTP pejabat.
- Gambar tanda tangan tidak boleh ditempel sebagai pengganti TTE.
- PDF simulasi tidak boleh diberikan sebagai surat sah.
- Dokumen tidak boleh dinyatakan selesai sebelum callback production berhasil.

### 8.4 Kegagalan TTE

1. Catat pesan kegagalan.
2. Periksa masa berlaku sertifikat dan koneksi PSrE.
3. Jangan membuat nomor surat baru untuk permohonan yang sama tanpa alasan resmi.
4. Ulangi sesi TTE dengan nomor yang sama.
5. Hubungi Diskominfo/BSrE/PSrE bila kegagalan berulang.

## 9. SOP pengaduan masyarakat

1. Pengaduan baru masuk dengan kode `PGD-XXXX-XXXX`.
2. Petugas memeriksa kategori, isi, dan foto pendukung.
3. Petugas menentukan penanggung jawab tindak lanjut.
4. Status diperbarui menjadi ditangani, selesai, atau tidak dapat ditindaklanjuti.
5. Tanggapan untuk warga ditulis jelas dan tidak memuat data pribadi pihak lain.
6. Foto dan isi pengaduan hanya dibuka petugas berwenang.

Pengaduan darurat yang mengancam keselamatan tidak boleh hanya menunggu dashboard. Warga diarahkan menghubungi layanan darurat/instansi berwenang sesuai prosedur setempat.

## 10. SOP pengelolaan konten

Admin/Carik dapat mengelola:

- layanan dan persyaratan;
- template surat;
- kode dan format nomor;
- profil kalurahan;
- pejabat;
- pengguna dashboard.

Setiap perubahan konten resmi harus:

1. berdasarkan dokumen/keputusan yang dapat ditunjukkan;
2. diperiksa orang kedua bila menyangkut persyaratan, template, atau penomoran;
3. dicatat tanggal dan penanggung jawabnya;
4. diuji dengan satu pengajuan contoh setelah perubahan besar.

Template surat yang disimpan membuat versi baru. Draft lama tetap menggunakan versi saat dibuat.

## 11. SOP data kependudukan dan rumah tangga

Data Kanigoro yang diimpor bersifat privat.

Ketentuan:

- Halaman publik hanya menampilkan statistik agregat.
- Pencarian penduduk hanya untuk petugas berwenang.
- NIK ditampilkan tersamar.
- Nama, NIK, nomor KK, dan tanggal lahir disimpan terenkripsi.
- Workbook asli tidak diunggah ke GitHub atau website publik.
- Ekspor data massal memerlukan persetujuan pimpinan dan alasan resmi.
- Data yang tidak cocok, duplikat, atau kosong harus divalidasi sebelum digunakan untuk keputusan.
- Impor ulang hanya dilakukan setelah backup dan persetujuan penanggung jawab data.

Masalah kualitas data yang perlu ditindaklanjuti meliputi perbedaan jumlah anggota antar-sheet, duplikat NIK/nomor rumah tangga, dan field kosong.

## 12. SOP akun dan keamanan

### 12.1 Akun petugas

- Gunakan email resmi atau email kerja yang dikuasai kalurahan.
- Kata sandi minimal kuat dan unik.
- Aktifkan autentikasi dua faktor pada email, server, repository, dan Meta bila tersedia.
- Nonaktifkan akun petugas yang pindah/berhenti pada hari yang sama.
- Tinjau daftar pengguna setiap bulan.

### 12.2 Rahasia sistem

Rahasia berikut tidak boleh ditulis di dokumen serah terima terbuka:

- kata sandi database;
- `ENCRYPTION_KEY`;
- token WhatsApp/Meta;
- App Secret Meta;
- kredensial API PSrE;
- secret callback;
- kata sandi server/repository/email.

Serah terima rahasia dilakukan melalui pengelola kata sandi atau amplop tertutup yang dicatat penerimaannya. Setelah serah terima, ganti kata sandi yang pernah diketahui mahasiswa/pihak luar.

### 12.3 Perangkat

- Kunci komputer setelah digunakan.
- Jangan mengunduh dokumen warga ke perangkat pribadi tanpa kebutuhan resmi.
- Hapus unduhan sementara setelah selesai.
- Jangan membagikan tautan unduh dokumen kepada pihak lain.

## 13. SOP backup dan pemulihan

### 13.1 Jadwal

- Backup database dan storage: setiap hari bila layanan aktif, minimal setiap minggu.
- Salinan di luar server: setiap minggu.
- Uji restore: setiap tiga bulan.
- Backup sebelum update: wajib.

### 13.2 Perintah

```bash
npm run deploy:backup
```

Backup mencakup database dan storage privat. `ENCRYPTION_KEY` dibackup terpisah.

### 13.3 Restore

```bash
bash scripts/deploy/restore.sh \
  backups/sikelurah-db-YYYYMMDD-HHMMSS.sql.gz \
  backups/sikelurah-storage-YYYYMMDD-HHMMSS.tar.gz
```

Restore menimpa data aktif dan hanya dilakukan dengan persetujuan penanggung jawab.

## 14. SOP update aplikasi

1. Umumkan waktu pemeliharaan bila diperlukan.
2. Buat backup.
3. Ambil versi terbaru dari repository resmi.
4. Jalankan:

```bash
npm run deploy:update
```

5. Periksa `/health`.
6. Uji login, pengajuan contoh, pengaduan, dan cek status.
7. Catat versi, tanggal, pelaksana, dan hasil pengujian.
8. Bila gagal, hentikan perubahan lanjutan dan gunakan backup/restore sesuai persetujuan.

## 15. SOP insiden

### Website tidak dapat dibuka

1. Periksa koneksi dan domain.
2. Periksa status container/server.
3. Periksa `/health`.
4. Jangan menghapus database atau volume.
5. Hubungi pengelola server/Diskominfo.
6. Sampaikan informasi gangguan kepada warga melalui kanal resmi.

### Dugaan akun disalahgunakan

1. Nonaktifkan akun terkait.
2. Ganti kata sandi akun penting.
3. Periksa audit log.
4. Catat waktu, akun, dan tindakan yang terlihat.
5. Laporkan kepada Lurah/Carik dan pengelola teknis.
6. Jangan menghapus bukti log.

### Dugaan data pribadi bocor

1. Batasi akses sistem terkait.
2. Dokumentasikan kejadian.
3. Laporkan segera kepada pimpinan dan pengelola teknis/Diskominfo.
4. Ikuti kewajiban pelaporan perlindungan data pribadi yang berlaku.
5. Jangan menyebarkan ulang data yang bocor.

### WhatsApp atau TTE gagal

1. Catat waktu dan pesan kesalahan.
2. Periksa status token/template/sertifikat.
3. Jangan menyatakan dokumen selesai.
4. Gunakan prosedur manual resmi yang disetujui kalurahan bila layanan mendesak.
5. Hubungi Meta/BSrE/PSrE/Diskominfo sesuai jalur dukungan.

## 16. Pelatihan perangkat

Pelatihan minimal mencakup:

1. Login dan keamanan akun.
2. Pemeriksaan permohonan.
3. Koreksi dan draft versi baru.
4. Penomoran surat.
5. Pemilihan pejabat dan antrean TTE.
6. Pengaduan dan tanggapan warga.
7. Pengelolaan layanan, template, profil, pejabat, dan pengguna.
8. Pencarian penduduk privat.
9. Backup dan pemantauan kesehatan sistem.
10. Prosedur insiden dan eskalasi.

Setiap peserta melakukan praktik dengan data contoh, bukan data warga asli.

## 17. Jadwal pemeliharaan

| Frekuensi | Kegiatan |
|---|---|
| Setiap hari kerja | Periksa permohonan dan pengaduan baru |
| Setiap minggu | Backup, periksa storage, periksa kegagalan notifikasi/TTE |
| Setiap bulan | Tinjau akun petugas, audit log, statistik layanan |
| Setiap tiga bulan | Uji restore, tinjau template/persyaratan, periksa sertifikat pejabat |
| Setiap tahun | Tinjau domain/server/anggaran, format nomor, kewenangan, retensi data |

## 18. Biaya dan keberlanjutan

Biaya yang perlu direncanakan kalurahan:

- server/VPS;
- domain/subdomain bila berbayar;
- backup eksternal;
- nomor WhatsApp dan biaya percakapan/template Meta;
- sertifikat/TTE PSrE bila berbayar;
- pemeliharaan teknis;
- pelatihan petugas baru.

Semua langganan sebaiknya atas nama kalurahan/pemerintah daerah, bukan mahasiswa atau petugas pribadi.

## 19. Batasan yang harus diketahui

Pada saat panduan ini dibuat:

- Persyaratan dan redaksi template awal masih perlu verifikasi resmi.
- Kode dan format nomor awal masih contoh.
- WhatsApp live memerlukan akun Meta/WABA, nomor resmi, token, webhook HTTPS, dan template disetujui.
- TTE live memerlukan jalur BSrE/PSrE resmi, sertifikat pejabat, API/sandbox, kredensial, dan callback HTTPS.
- Deployment live memerlukan server dan subdomain resmi.
- Data rumah tangga memiliki masalah kualitas yang perlu validasi.
- SIKELURAH tidak menerbitkan KTP, KK, atau akta; perannya adalah informasi, pengantar, dan pengajuan awal sesuai kewenangan kalurahan.

## 20. Daftar kontak eskalasi

Isi dan perbarui tabel berikut setelah serah terima.

| Kebutuhan | Nama/unit | Kontak | Keterangan |
|---|---|---|---|
| Penanggung jawab kalurahan |  |  |  |
| Admin SIKELURAH |  |  |  |
| Carik |  |  |  |
| Pengelola server |  |  |  |
| Diskominfo |  |  |  |
| Meta/WhatsApp |  |  |  |
| BSrE/PSrE |  |  |  |
| Tim KKN pendamping awal |  |  | Batas waktu pendampingan: |

## 21. Inventaris aset serah terima

| No. | Aset | Lokasi/akun | Penanggung jawab | Status |
|---:|---|---|---|---|
| 1 | Repository SIKELURAH |  |  |  |
| 2 | Domain/subdomain |  |  |  |
| 3 | Server/VPS |  |  |  |
| 4 | Database MySQL |  |  |  |
| 5 | Storage dokumen |  |  |  |
| 6 | Backup |  |  |  |
| 7 | Meta Business/WABA |  |  |  |
| 8 | Nomor WhatsApp resmi |  |  |  |
| 9 | Sertifikat pejabat |  |  |  |
| 10 | Email resmi |  |  |  |
| 11 | Dokumen panduan |  |  |  |
| 12 | Data Kanigoro privat |  |  |  |

## 22. Berita acara serah terima

Pada hari ini, __________ tanggal __________ bulan __________ tahun __________, bertempat di ______________________________, telah dilakukan serah terima SIKELURAH.

### Pihak yang menyerahkan

Nama: ________________________________________  
Jabatan/peran: ________________________________  
Instansi/tim: _________________________________

### Pihak yang menerima

Nama: ________________________________________  
Jabatan: ______________________________________  
Instansi: Pemerintah Kalurahan Kanigoro

### Barang dan akses yang diserahkan

- [ ] Source code/repository
- [ ] Dokumentasi dan panduan
- [ ] Domain/subdomain
- [ ] Server/hosting
- [ ] Database dan storage
- [ ] Backup dan prosedur restore
- [ ] Akun dashboard
- [ ] Meta Business/WABA dan nomor WhatsApp
- [ ] Informasi jalur BSrE/PSrE
- [ ] Data Kanigoro privat
- [ ] Lainnya: ___________________________________

### Catatan dan tindak lanjut

____________________________________________________________________

____________________________________________________________________

____________________________________________________________________

Pihak penerima menyatakan telah menerima aset di atas dan memahami batasan sistem, termasuk bahwa dokumen belum sah sebelum TTE production berhasil.

| Pihak yang menyerahkan | Pihak yang menerima |
|---|---|
|  |  |
|  |  |
| Nama: __________________ | Nama: __________________ |
| Tanggal: ________________ | Tanggal: ________________ |

Mengetahui,

Lurah Kalurahan Kanigoro

<br><br>

Nama: ________________________________________  
Tanggal: ______________________________________

## 23. Lampiran rujukan teknis

- `docs/01-analisis-dan-rancangan.md`
- `docs/02-whatsapp-cloud-api.md`
- `docs/03-dashboard-admin-carik.md`
- `docs/04-pengaduan-dan-qr-verifikasi.md`
- `docs/05-template-surat.md`
- `docs/06-penomoran-surat.md`
- `docs/07-tte-psre.md`
- `docs/08-deployment-domain.md`
- `README.md`
