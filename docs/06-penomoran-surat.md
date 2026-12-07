# Penomoran Surat Final

Penomoran SIKELURAH memakai reservasi agar nomor unik dan tidak berubah selama proses pemeriksaan serta tanda tangan.

## Alur

1. Admin/Carik memeriksa permohonan dan dokumen.
2. Admin/Carik menekan **Cadangkan nomor surat** pada detail permohonan.
3. Sistem mengambil nomor urut berikutnya secara atomik per layanan dan tahun.
4. Sistem membuat PDF draft versi baru yang mencantumkan nomor tersebut dan QR verifikasi baru.
5. Pejabat melakukan TTE melalui PSrE.
6. Setelah TTE berhasil, reservasi diubah menjadi **diterbitkan** dan nomor yang sama dipakai pada PDF final.

Nomor yang dibatalkan tidak dipakai ulang, sehingga register tetap memiliki jejak audit.

## Format

Format awal contoh:

```text
{kode}/{nomor:3}/{bulanRomawi}/{tahun}
```

Contoh hasil: `USAHA/001/XII/2026`.

Placeholder yang tersedia:

- `{kode}`: kode layanan.
- `{nomor}` atau `{nomor:3}`: nomor urut, dengan lebar digit opsional.
- `{bulan}`: bulan dua digit.
- `{bulanRomawi}`: bulan Romawi.
- `{tahun}`: tahun empat digit.
- `{tanggal}`: tanggal dua digit.

Kode layanan, format, dan nomor urut berikutnya dapat diubah admin/Carik di menu **Template Surat**. Nomor awal dapat disesuaikan dengan register manual kalurahan yang sudah berjalan.

## Nomor manual

Admin/Carik dapat mengisi nomor manual bila mengikuti register resmi. Sistem menolak nomor yang pernah digunakan, termasuk nomor yang sebelumnya dibatalkan.

Kode layanan dan format awal masih contoh. Ketentuan klasifikasi dan penomoran resmi wajib diverifikasi Kalurahan Kanigoro sebelum digunakan untuk surat final.
