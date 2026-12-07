// Template awal SIKELURAH. Redaksi ini dapat diubah admin/Carik dan
// wajib diverifikasi pihak kalurahan sebelum digunakan sebagai surat resmi.
const hamlets = [
  'Bengkak', 'Gebang', 'Gedang Klutuk', 'Kanigoro', 'Klumpit',
  'Kranon', 'Mendak', 'Ngresik', 'Sawah', 'Widoro',
];

const templates = {
  'surat-domisili': {
    title: 'Surat Keterangan Domisili',
    fields: [
      { name: 'dusun', label: 'Dusun tempat tinggal', type: 'select', options: hamlets, required: true },
      { name: 'rtRw', label: 'RT/RW', required: true, placeholder: 'Contoh: RT 003/RW 002' },
      { name: 'lamaTinggal', label: 'Lama tinggal', required: true, placeholder: 'Contoh: sejak tahun 2020' },
    ],
    body: [
      'Berdasarkan data pengajuan dan dokumen yang diterima melalui SIKELURAH, nama tersebut tercatat berdomisili di Dusun {{dusun}}, {{rtRw}}, Kalurahan Kanigoro, Kapanewon Saptosari, Kabupaten Gunungkidul.',
      'Keterangan domisili ini diajukan untuk keperluan {{keperluan}}. Lama tinggal yang disampaikan pemohon adalah {{lamaTinggal}}.',
      'Kebenaran data domisili tetap harus diperiksa petugas berdasarkan dokumen kependudukan dan keterangan wilayah setempat sebelum surat final diterbitkan.',
    ].join('\n\n'),
  },
  'surat-pengantar': {
    title: 'Surat Pengantar',
    fields: [
      { name: 'tujuanInstansi', label: 'Tujuan instansi/lembaga', required: true },
      { name: 'jenisPengantar', label: 'Jenis pengantar', required: true, placeholder: 'Contoh: pengantar administrasi kependudukan' },
    ],
    body: [
      'Bersama ini kami menerangkan bahwa nama tersebut adalah warga Kalurahan Kanigoro yang mengajukan {{jenisPengantar}}.',
      'Surat pengantar ini ditujukan kepada {{tujuanInstansi}} untuk keperluan {{keperluan}}.',
      'Dokumen pendukung wajib diperiksa petugas sebelum surat final diterbitkan dan ditandatangani pejabat berwenang.',
    ].join('\n\n'),
  },
  'surat-keterangan-usaha': {
    title: 'Surat Keterangan Usaha',
    fields: [
      { name: 'namaUsaha', label: 'Nama usaha', required: true },
      { name: 'jenisUsaha', label: 'Jenis usaha', required: true },
      { name: 'alamatUsaha', label: 'Alamat usaha', required: true },
      { name: 'sejakTahun', label: 'Usaha berjalan sejak', required: true, placeholder: 'Contoh: tahun 2021' },
    ],
    body: [
      'Berdasarkan data pengajuan yang diterima melalui SIKELURAH, nama tersebut menyampaikan memiliki usaha {{namaUsaha}} dengan jenis usaha {{jenisUsaha}}.',
      'Usaha tersebut beralamat di {{alamatUsaha}}, Kalurahan Kanigoro, dan disampaikan telah berjalan sejak {{sejakTahun}}.',
      'Surat keterangan usaha ini diajukan untuk keperluan {{keperluan}}. Keberadaan dan data usaha wajib diverifikasi petugas sebelum surat final diterbitkan.',
    ].join('\n\n'),
  },
  sktm: {
    title: 'Surat Keterangan Tidak Mampu',
    fields: [
      { name: 'pekerjaan', label: 'Pekerjaan', required: true },
      { name: 'jumlahTanggungan', label: 'Jumlah tanggungan keluarga', type: 'number', required: true },
      { name: 'tujuanBantuan', label: 'Tujuan penggunaan SKTM', required: true },
    ],
    body: [
      'Berdasarkan data pengajuan yang diterima melalui SIKELURAH, nama tersebut bekerja sebagai {{pekerjaan}} dengan jumlah tanggungan keluarga {{jumlahTanggungan}} orang.',
      'Surat keterangan tidak mampu ini diajukan untuk {{tujuanBantuan}}, dengan keperluan {{keperluan}}.',
      'Kondisi sosial-ekonomi pemohon wajib diverifikasi petugas sesuai kebijakan kalurahan sebelum surat final diterbitkan. Draft ini tidak dengan sendirinya menyatakan pemohon memenuhi syarat bantuan.',
    ].join('\n\n'),
  },
  'surat-keterangan-lainnya': {
    title: 'Surat Keterangan',
    fields: [
      { name: 'judulKeterangan', label: 'Judul keterangan', required: true },
      { name: 'isiKeterangan', label: 'Isi keterangan yang dimohonkan', type: 'textarea', required: true },
    ],
    body: [
      'Surat ini menerangkan perihal {{judulKeterangan}} atas nama pemohon tersebut.',
      '{{isiKeterangan}}',
      'Keterangan ini diajukan untuk keperluan {{keperluan}} dan wajib diperiksa serta disesuaikan petugas dengan kewenangan kalurahan sebelum surat final diterbitkan.',
    ].join('\n\n'),
  },
  'surat-pindah': {
    title: 'Surat Pengantar Pindah',
    fields: [
      { name: 'alamatTujuan', label: 'Alamat tujuan pindah', type: 'textarea', required: true },
      { name: 'alasanPindah', label: 'Alasan pindah', required: true },
      { name: 'jumlahPengikut', label: 'Jumlah anggota yang ikut pindah', type: 'number', required: true },
    ],
    body: [
      'Nama tersebut mengajukan pengantar pindah dari Kalurahan Kanigoro menuju {{alamatTujuan}}.',
      'Alasan pindah yang disampaikan adalah {{alasanPindah}}, dengan jumlah anggota yang ikut pindah sebanyak {{jumlahPengikut}} orang.',
      'Dokumen final kepindahan diterbitkan melalui prosedur dan kewenangan instansi kependudukan terkait. SIKELURAH hanya memproses pengantar/pengajuan awal sesuai kewenangan kalurahan.',
    ].join('\n\n'),
  },
  'surat-datang': {
    title: 'Surat Pengantar Datang',
    fields: [
      { name: 'alamatAsal', label: 'Alamat asal', type: 'textarea', required: true },
      { name: 'dusunTujuan', label: 'Dusun tujuan di Kanigoro', type: 'select', options: hamlets, required: true },
      { name: 'alasanDatang', label: 'Alasan datang', required: true },
    ],
    body: [
      'Nama tersebut mengajukan pengantar datang dan menetap di Dusun {{dusunTujuan}}, Kalurahan Kanigoro.',
      'Alamat asal yang disampaikan adalah {{alamatAsal}}, dengan alasan datang {{alasanDatang}}.',
      'Dokumen final kedatangan diterbitkan melalui prosedur dan kewenangan instansi kependudukan terkait setelah dokumen asal diperiksa petugas.',
    ].join('\n\n'),
  },
  ktp: {
    title: 'Surat Pengantar KTP',
    fields: [
      { name: 'jenisPengajuanKtp', label: 'Jenis pengajuan KTP', type: 'select', options: ['Baru', 'Penggantian rusak/hilang', 'Perubahan data'], required: true },
    ],
    body: [
      'Nama tersebut mengajukan pengantar {{jenisPengajuanKtp}} Kartu Tanda Penduduk untuk keperluan {{keperluan}}.',
      'SIKELURAH tidak menerbitkan KTP. Penerbitan dilakukan instansi kependudukan sesuai prosedur resmi.',
    ].join('\n\n'),
  },
  'kartu-keluarga': {
    title: 'Surat Pengantar Kartu Keluarga',
    fields: [
      { name: 'jenisPengajuanKk', label: 'Jenis pengajuan KK', type: 'select', options: ['Baru', 'Perubahan anggota', 'Penggantian rusak/hilang', 'Pisah KK'], required: true },
    ],
    body: [
      'Nama tersebut mengajukan pengantar {{jenisPengajuanKk}} Kartu Keluarga untuk keperluan {{keperluan}}.',
      'SIKELURAH tidak menerbitkan Kartu Keluarga. Penerbitan dilakukan instansi kependudukan sesuai prosedur resmi.',
    ].join('\n\n'),
  },
  'akta-kelahiran': {
    title: 'Surat Pengantar Akta Kelahiran',
    fields: [
      { name: 'namaAnak', label: 'Nama anak', required: true },
      { name: 'tanggalLahirAnak', label: 'Tanggal lahir anak', type: 'date', required: true },
      { name: 'tempatLahirAnak', label: 'Tempat lahir anak', required: true },
    ],
    body: [
      'Nama tersebut mengajukan pengantar akta kelahiran untuk anak bernama {{namaAnak}}, lahir di {{tempatLahirAnak}} pada {{tanggalLahirAnak}}.',
      'SIKELURAH tidak menerbitkan akta kelahiran. Penerbitan dilakukan instansi kependudukan sesuai prosedur resmi.',
    ].join('\n\n'),
  },
  'akta-kematian': {
    title: 'Surat Pengantar Akta Kematian',
    fields: [
      { name: 'namaAlmarhum', label: 'Nama almarhum/almarhumah', required: true },
      { name: 'tanggalMeninggal', label: 'Tanggal meninggal', type: 'date', required: true },
      { name: 'tempatMeninggal', label: 'Tempat meninggal', required: true },
    ],
    body: [
      'Nama tersebut mengajukan pengantar akta kematian untuk {{namaAlmarhum}}, yang meninggal di {{tempatMeninggal}} pada {{tanggalMeninggal}}.',
      'SIKELURAH tidak menerbitkan akta kematian. Penerbitan dilakukan instansi kependudukan sesuai prosedur resmi.',
    ].join('\n\n'),
  },
};

function getTemplate(slug) {
  return templates[slug] || {
    title: 'Surat Keterangan',
    fields: [],
    body: 'Berdasarkan data pengajuan yang diterima melalui SIKELURAH, nama tersebut mengajukan layanan ini untuk keperluan {{keperluan}}.\n\nRedaksi resmi wajib diverifikasi pihak kalurahan sebelum surat final diterbitkan.',
  };
}

function renderTemplate(body, values) {
  return String(body || '').replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key) => {
    const value = values[key];
    return value === undefined || value === null || value === '' ? '-' : String(value);
  });
}

module.exports = { templates, hamlets, getTemplate, renderTemplate };
