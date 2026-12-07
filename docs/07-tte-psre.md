# Persiapan TTE PSrE SIKELURAH

## Status saat ini

SIKELURAH sudah memiliki fondasi integrasi TTE:

- mode `mock`, `sandbox`, dan `production`;
- halaman kesiapan konfigurasi di `/admin/tte`;
- pengaitan pejabat dengan akun dashboard;
- status dan email sertifikat pejabat;
- PDF siap tanda tangan tanpa watermark draft, berisi nomor surat, nama/jabatan pejabat, dan QR verifikasi;
- sesi TTE dan antrean pejabat;
- simulasi mock yang hanya dapat dilanjutkan akun pejabat bersangkutan;
- adapter HTTP generik untuk API/modul PSrE;
- callback `POST /webhooks/psre` dengan verifikasi HMAC SHA-256;
- penyimpanan PDF final privat, hash SHA-256, metadata sertifikat, dan waktu tanda tangan;
- perubahan status menjadi selesai diterbitkan hanya pada callback production yang berhasil;
- penomoran berubah menjadi diterbitkan;
- token unduh PDF final dan notifikasi WhatsApp surat selesai.

Mode mock menghasilkan PDF ber-watermark **SIMULASI TTE / TIDAK SAH** dan tidak mengubah permohonan menjadi selesai.

## Jalur resmi yang perlu ditempuh kalurahan

Untuk instansi pemerintah, jalur pertama yang perlu dicek adalah **BSrE BSSN melalui pemerintah daerah/Diskominfo**. BSrE menyediakan layanan sertifikat elektronik, TTE, BeSign, verifikasi dokumen, AMS, dan modul eSign untuk integrasi aplikasi instansi.

Langkah administratif yang perlu dikonfirmasi ke Diskominfo Kabupaten Gunungkidul dan BSrE:

1. Apakah Kalurahan Kanigoro dapat memakai layanan BSrE melalui Pemerintah Kabupaten Gunungkidul.
2. Siapa verifikator instansi untuk pemerintah daerah/kalurahan.
3. Apakah Lurah, Carik, Kasi, dan pejabat lain memenuhi syarat sertifikat elektronik BSrE.
4. Bagaimana pendaftaran, aktivasi, pembaruan, dan pencabutan sertifikat melalui AMS.
5. Apakah modul eSign BSrE dapat diintegrasikan ke aplikasi kalurahan.
6. Dokumen kerja sama, rekomendasi, atau persetujuan yang diperlukan.
7. Ketersediaan sandbox, dokumentasi API, kredensial, callback, dan uji penerapan.
8. Biaya, masa berlaku sertifikat, dan pihak yang menanggung biaya operasional.

Sumber resmi:

- Produk BSrE: https://bsre.bssn.go.id/product/
- Solusi BSrE: https://bsre.bssn.go.id/solution/
- Petunjuk teknis AMS pengguna: https://bsre.bssn.go.id/doc/juknis/PETUNJUK-TEKNIS-PENGGUNAAN-APLIKASI-MANAJEMEN-SERTIFIKAT-AKUN-PENGGUNA.pdf
- Petunjuk teknis pendaftaran verifikator: https://bsre.bssn.go.id/doc/juknis/PETUNJUK-TEKNIS-PENDAFTARAN-VERIFIKATOR.pdf
- Standar pelayanan sertifikat elektronik: https://bsre.bssn.go.id/doc/kebijakan/STANDAR-PELAYANAN-SERTIFIKAT-ELEKTRONIK.pdf

## Konfigurasi

```env
SIGNING_MODE=mock
SIGNING_PROVIDER=bsre
SIGNING_API_URL=
SIGNING_API_KEY=
SIGNING_CLIENT_ID=
SIGNING_CLIENT_SECRET=
SIGNING_CALLBACK_SECRET=
SIGNING_CALLBACK_URL=https://domain-kalurahan.example/webhooks/psre
SIGNING_SIGNED_PDF_HOSTS=
SIGNING_SESSION_TTL_MINUTES=30
FINAL_DIR=storage-private/final
```

Jangan mengaktifkan `production` sebelum:

- penyedia PSrE dan jalur hukumnya disetujui;
- sertifikat pejabat aktif;
- dokumentasi API resmi diterima;
- payload adapter disesuaikan dengan API penyedia;
- sandbox berhasil diuji;
- callback HTTPS dan secret callback aktif;
- prosedur pencabutan, kegagalan, dan audit disepakati.

## Callback generik

Callback production harus mengirim header:

```text
x-sikelurah-signature: sha256=<HMAC-SHA256 body mentah>
```

Payload keberhasilan generik:

```json
{
  "transaction_id": "id-transaksi-penyedia",
  "status": "success",
  "signed_pdf_base64": "...",
  "certificate_subject": "identitas sertifikat",
  "certificate_serial": "nomor seri",
  "signed_at": "2026-12-07T06:20:00.000Z"
}
```

Sebagai pengganti `signed_pdf_base64`, penyedia dapat mengirim `signed_pdf_url` HTTPS. Host unduhan sebaiknya dibatasi melalui `SIGNING_SIGNED_PDF_HOSTS`.

Payload ini adalah kontrak generik SIKELURAH dan harus disesuaikan dengan dokumentasi resmi BSrE/PSrE terpilih.

## Keamanan

- Admin tidak menandatangani atas nama pejabat.
- SIKELURAH tidak menyimpan passphrase, OTP, PIN, atau kunci privat pejabat.
- Gambar tanda tangan tidak digunakan sebagai pengganti TTE.
- PDF final hanya diterima dari callback production bertanda tangan HMAC.
- PDF siap TTE dan PDF final disimpan di folder privat.
- QR verifikasi hanya menampilkan metadata minimal.
