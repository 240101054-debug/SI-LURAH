# Pengaduan Publik dan QR Verifikasi

## Pengaduan masyarakat

Warga membuka `/pengaduan`, mengisi nomor WhatsApp, kategori, isi pengaduan, dan dapat mengunggah satu foto JPG/PNG. Nama pelapor bersifat opsional.

Setelah terkirim, warga menerima kode pelacakan `PGD-XXXX-XXXX`. Status dapat dicek di `/cek-status` memakai kode tersebut dan nomor WhatsApp yang sama. Isi pengaduan tidak ditampilkan pada halaman status publik.

Foto disimpan privat di `storage-private/complaints/` dan hanya dapat dibuka petugas melalui dashboard admin/Carik. Petugas mengubah status dan tanggapan dari menu **Pengaduan**.

## QR verifikasi dokumen

Setiap PDF draft baru dan draft hasil koreksi memiliki QR code menuju:

```text
https://domain-resmi-kalurahan.example/verifikasi/<token-acak>
```

Token asli hanya berada di QR/tautan; database menyimpan hash SHA-256 token. Halaman verifikasi menampilkan metadata minimal:

- status keabsahan;
- penerbit;
- jenis surat;
- jenis dan versi dokumen;
- nomor surat bila sudah diterbitkan;
- pejabat bila sudah ditetapkan;
- status permohonan;
- waktu dokumen dibuat/diterbitkan.

Nama pemohon, NIK, alamat, keperluan, dan isi surat tidak ditampilkan.

Selama dokumen masih draft atau menunggu TTE PSrE, halaman verifikasi menyatakan **Draft — belum disahkan**. Status **Dokumen final terverifikasi** hanya muncul untuk dokumen `final` yang memiliki waktu terbit dan tidak dicabut, setelah alur TTE resmi selesai.
