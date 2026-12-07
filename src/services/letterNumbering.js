const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const defaultLetterCodes = {
  'surat-domisili': 'DOM',
  'surat-pengantar': 'PNG',
  'surat-keterangan-usaha': 'USAHA',
  sktm: 'SKTM',
  'surat-keterangan-lainnya': 'KET',
  'surat-pindah': 'PINDAH',
  'surat-datang': 'DATANG',
  ktp: 'KTP',
  'kartu-keluarga': 'KK',
  'akta-kelahiran': 'AKTA-L',
  'akta-kematian': 'AKTA-M',
};

const defaultNumberFormat = '{kode}/{nomor:3}/{bulanRomawi}/{tahun}';

function formatLetterNumber(format, { sequence, code, date = new Date() }) {
  const pattern = format && format.includes('{nomor') ? format : defaultNumberFormat;
  const month = date.getMonth() + 1;
  return pattern
    .replace(/\{nomor(?::(\d+))?\}/g, (match, width) => String(sequence).padStart(Number(width || 0), '0'))
    .replaceAll('{kode}', code || 'SURAT')
    .replaceAll('{bulanRomawi}', romanMonths[month - 1])
    .replaceAll('{bulan}', String(month).padStart(2, '0'))
    .replaceAll('{tahun}', String(date.getFullYear()))
    .replaceAll('{tanggal}', String(date.getDate()).padStart(2, '0'));
}

function numberingScope(serviceSlug, date = new Date()) {
  return `${serviceSlug}:${date.getFullYear()}`;
}

module.exports = {
  defaultLetterCodes,
  defaultNumberFormat,
  formatLetterNumber,
  numberingScope,
};
