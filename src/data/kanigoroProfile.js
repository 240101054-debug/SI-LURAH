// Profil dan statistik agregat dari workbook pemutakhiran rumah tangga
// Kalurahan Kanigoro yang diberikan Reyes pada 7 Desember 2026.
// File ini hanya berisi data agregat, bukan nama/NIK/nomor KK warga.
module.exports = {
  name: 'Kalurahan Kanigoro',
  district: 'Kapanewon Saptosari',
  regency: 'Kabupaten Gunungkidul',
  province: 'Daerah Istimewa Yogyakarta',
  address: 'Jl. Pantai Ngrenehan KM 6,5, Mendak 003/003, Kanigoro, Saptosari, Gunungkidul',
  operatingHours: 'Belum diverifikasi',
  officialPhone: 'Belum diverifikasi',
  officialEmail: 'Belum diverifikasi',
  sourceLabel: 'Workbook pemutakhiran indikator rumah tangga Kalurahan Kanigoro',
  stats: {
    households: 2237,
    residents: 6539,
    uniqueHouseholdCodes: 2174,
    rwCount: 10,
    rtCount: 44,
    medianAge: 37,
    under18: 1702,
    age18To59: 3471,
    age60Plus: 1365,
    schoolParticipation: {
      notYetOrNever: 2275,
      currentlyInSchool: 937,
      noLongerInSchool: 2724,
    },
  },
  hamlets: [
    { name: 'Bengkak', households: 92, residents: 249 },
    { name: 'Gebang', households: 331, residents: 979 },
    { name: 'Gedang Klutuk', households: 151, residents: 335 },
    { name: 'Kanigoro', households: 203, residents: 621 },
    { name: 'Klumpit', households: 345, residents: 1062 },
    { name: 'Kranon', households: 105, residents: 314 },
    { name: 'Mendak', households: 497, residents: 1527 },
    { name: 'Ngresik', households: 195, residents: 554 },
    { name: 'Sawah', households: 168, residents: 479 },
    { name: 'Widoro', households: 150, residents: 418 },
  ],
  dataQualityNotes: [
    'Jumlah anggota pada sheet rumah tangga adalah 6.353, sedangkan sheet anggota rumah tangga berisi 6.539 baris.',
    'Sebanyak 310 rumah tangga memiliki jumlah anggota yang tidak cocok antar-sheet.',
    'Ditemukan 34 baris NIK duplikat dan 286 anggota tanpa jenis kelamin serta tanggal lahir.',
    'Statistik publik harus diperbarui setelah data divalidasi pihak kalurahan.',
  ],
};
