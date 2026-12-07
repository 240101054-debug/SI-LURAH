# Template Surat per Jenis Layanan

SIKELURAH memiliki template dan field khusus untuk:

- Surat Keterangan Domisili: dusun, RT/RW, lama tinggal.
- Surat Pengantar: tujuan instansi dan jenis pengantar.
- Surat Keterangan Usaha: nama, jenis, alamat, dan tahun usaha berjalan.
- SKTM: pekerjaan, jumlah tanggungan, dan tujuan penggunaan.
- Surat Keterangan Lainnya: judul dan isi keterangan.
- Surat Pengantar Pindah: alamat tujuan, alasan, dan jumlah pengikut.
- Surat Pengantar Datang: alamat asal, dusun tujuan, dan alasan datang.
- Pengantar KTP/KK: jenis pengajuan.
- Pengantar Akta Kelahiran/Kematian: identitas peristiwa yang diperlukan.

Field khusus tampil otomatis pada formulir pengajuan, tersimpan sebagai `extra_data`, ditampilkan di dashboard, dapat dikoreksi petugas, dan masuk ke PDF draft.

## Mengubah redaksi

Admin/Carik membuka **Template Surat** di dashboard. Setiap penyimpanan:

1. membuat versi template baru;
2. menonaktifkan versi aktif sebelumnya;
3. mengaktifkan versi baru untuk pengajuan berikutnya;
4. mencatat petugas yang menyetujui versi tersebut;
5. tidak mengubah draft lama.

Placeholder umum: `{{nama}}`, `{{nik}}`, `{{whatsapp}}`, `{{alamat}}`, `{{keperluan}}`, `{{layanan}}`, dan `{{kodeRegistrasi}}`. Placeholder khusus ditampilkan pada setiap template.

Redaksi awal dan format nomor surat belum merupakan ketentuan resmi. Keduanya wajib diverifikasi dan disetujui Kalurahan Kanigoro sebelum digunakan untuk dokumen final.
