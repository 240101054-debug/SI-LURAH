# SIKELURAH Terpadu: AI WhatsApp, QR Pejabat, dan Data Excel

## Alur layanan

```text
Warga menghubungi WhatsApp
→ asisten AI menyambut dan memahami kebutuhan
→ warga diarahkan ke halaman website yang sesuai
→ warga mengisi formulir dan mengunggah persyaratan
→ sistem membuat kode registrasi dan PDF draft
→ admin/Carik memeriksa permohonan
→ admin memilih pejabat dan membuat QR persetujuan
→ pejabat memindai QR, login, memeriksa, dan memberi keputusan
→ pejabat mengautentikasi TTE melalui PSrE
→ PDF final dikirim ke warga melalui WhatsApp
```

## Asisten AI WhatsApp

Warga dapat memakai menu enam layanan atau menulis kebutuhan dengan bahasa sehari-hari, misalnya:

- “Saya mau membuat surat domisili.”
- “Syarat SKTM apa saja?”
- “Saya ingin lapor jalan rusak.”
- “Bagaimana cara cek status permohonan?”
- Kode registrasi `SKL-XXXX-XXXX` untuk melihat status.

Mode bawaan adalah `AI_MODE=local`. Mode ini memakai mesin intent lokal SIKELURAH, tidak memerlukan biaya API, dan tidak mengirim percakapan ke penyedia AI eksternal.

Mode API opsional:

```env
AI_MODE=api
AI_API_URL=https://penyedia-ai.example/v1/chat/completions
AI_API_KEY=...
AI_MODEL=...
```

API harus kompatibel dengan format chat completions. Jawaban lokal tetap menjadi konteks dan fallback. Asisten dilarang mengarang persyaratan resmi atau meminta/menampilkan NIK, nomor KK, tanggal lahir, dan data pribadi lain.

WhatsApp live tetap memerlukan Meta/WABA, nomor resmi, token, webhook HTTPS, dan template yang disetujui.

## QR persetujuan pejabat

1. Admin/Carik membuka detail permohonan.
2. Admin memilih pejabat penandatangan.
3. Admin menekan **Buat QR persetujuan pejabat**.
4. Pejabat memindai QR dengan ponsel.
5. Pejabat login menggunakan akun dashboard yang terhubung ke data pejabatnya.
6. Pejabat memeriksa pemohon, data khusus, keperluan, nomor surat, dan PDF draft.
7. Pejabat memilih **Setujui dan lanjut TTE**, **Minta perbaikan**, atau **Tolak**.
8. Bila disetujui, pejabat melanjutkan autentikasi TTE melalui PSrE.

Keamanan:

- QR berlaku 24 jam.
- Token QR disimpan ter-hash di database.
- QR baru membatalkan QR menunggu sebelumnya untuk permohonan yang sama.
- Admin yang bukan pejabat bersangkutan tidak dapat memberi keputusan.
- QR persetujuan bukan tanda tangan elektronik.
- Dokumen belum sah sebelum TTE production berhasil.

## Dashboard data Excel

Menu **Data Excel** pada dashboard digunakan untuk:

- melihat jumlah rumah tangga, anggota, dan kelompok NIK duplikat lama;
- mengimpor workbook `.xlsx` dengan sheet `RT` dan `ART`;
- mencari penduduk berdasarkan nama, NIK, nomor KK, atau dusun;
- mencari rumah tangga berdasarkan nomor KK atau dusun;
- memperbarui nama, dusun, RT/RW, kode jenis kelamin, tanggal lahir, dan umur penduduk;
- memperbarui kepala rumah tangga, dusun, RT/RW, dan jumlah anggota;
- melihat riwayat impor.

Mode impor:

- **Perbarui dan tambah data baru**: mode anti-duplikasi. Penduduk dicocokkan berdasarkan NIK; rumah tangga berdasarkan nomor KK. Data yang sudah ada diperbarui, data baru ditambah, duplikat dalam file dilewati.
- **Ganti semua data lama**: menghapus data lama lalu mengimpor data unik dari file. Mode ini memerlukan konfirmasi dan sebaiknya didahului backup.

Nama, NIK, nomor KK, dan tanggal lahir disimpan terenkripsi. NIK pada dashboard ditampilkan tersamar. Workbook asli tidak boleh dimasukkan ke repository publik.

## Isi otomatis formulir

Pada formulir pengajuan, warga dapat memasukkan NIK dan nomor KK lalu menekan **Isi dari Data Kalurahan**. Bila pasangan NIK/KK cocok, sistem membantu mengisi:

- nama lengkap;
- alamat dusun/RT/RW;
- dusun pada field khusus;
- RT/RW pada field khusus.

Nomor KK hanya dipakai untuk pencocokan dan tidak disimpan pada pengajuan. Warga tetap wajib memeriksa hasil isi otomatis sebelum mengirim.

## Batasan

- Persyaratan layanan dan redaksi template masih perlu verifikasi kalurahan.
- Data Excel memiliki duplikat dan ketidaksesuaian yang harus divalidasi.
- Duplikat lama di database tidak dihapus otomatis pada mode perbarui; gunakan mode ganti semua setelah backup dan persetujuan bila ingin membersihkannya.
- AI lokal memahami intent layanan utama, bukan percakapan bebas tanpa batas.
- WhatsApp dan TTE production tetap memerlukan aktivasi resmi.

## CRUD tanda tangan QR pejabat

Menu **Tanda Tangan** digunakan admin/Carik untuk:

- menambah tanda tangan untuk pejabat;
- memilih jenis QR saja, QR + gambar tanda tangan, atau gambar saja;
- mengunggah gambar tanda tangan JPG/PNG;
- mengedit pejabat, nama tanda tangan, jenis, gambar, isi QR, status utama, dan status aktif;
- menghapus tanda tangan;
- melihat pratinjau QR.

Pada detail permohonan, admin memilih pejabat lalu memilih tanda tangan milik pejabat tersebut. Bila tidak dipilih manual, sistem memakai tanda tangan utama pejabat. Setelah pilihan disimpan, sistem membuat PDF draft versi baru dengan QR tanda tangan di blok penandatangan, di atas nama dan jabatan pejabat.

QR pada PDF secara bawaan menuju halaman verifikasi unik dokumen tersebut. Isi QR khusus hanya digunakan bila kalurahan memang memerlukan tautan/teks tertentu. QR visual dan gambar tanda tangan bukan pengganti TTE tersertifikasi PSrE.
