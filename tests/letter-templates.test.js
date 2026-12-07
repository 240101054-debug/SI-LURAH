process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';

const test = require('node:test');
const assert = require('node:assert/strict');
const { templates, getTemplate, renderTemplate } = require('../src/data/letterTemplates');
const { generateDraftLetterPdf } = require('../src/services/draftLetterPdf');

test('semua jenis surat memiliki template dan field khusus', () => {
  const expected = [
    'surat-domisili', 'surat-pengantar', 'surat-keterangan-usaha', 'sktm',
    'surat-keterangan-lainnya', 'surat-pindah', 'surat-datang',
    'ktp', 'kartu-keluarga', 'akta-kelahiran', 'akta-kematian',
  ];
  assert.deepEqual(Object.keys(templates).sort(), expected.sort());
  for (const slug of expected) {
    assert.ok(getTemplate(slug).body.length > 80, slug);
    assert.ok(getTemplate(slug).fields.length > 0, slug);
  }
});

test('placeholder template usaha dan SKTM terisi berbeda', () => {
  const usaha = renderTemplate(getTemplate('surat-keterangan-usaha').body, {
    namaUsaha: 'Warung Kanigoro',
    jenisUsaha: 'Kuliner',
    alamatUsaha: 'Dusun Kanigoro',
    sejakTahun: 'tahun 2021',
    keperluan: 'pengajuan izin',
  });
  assert.match(usaha, /Warung Kanigoro/);
  assert.match(usaha, /Kuliner/);

  const sktm = renderTemplate(getTemplate('sktm').body, {
    pekerjaan: 'Petani',
    jumlahTanggungan: '4',
    tujuanBantuan: 'keringanan biaya pendidikan',
    keperluan: 'pendidikan anak',
  });
  assert.match(sktm, /Petani/);
  assert.match(sktm, /tidak dengan sendirinya menyatakan/);
});

test('PDF draft memakai redaksi template layanan', async () => {
  const pdf = await generateDraftLetterPdf({
    service: {
      slug: 'surat-keterangan-usaha',
      name: 'Surat Keterangan Usaha',
      templateBody: getTemplate('surat-keterangan-usaha').body,
    },
    applicant: {
      name: 'Warga Usaha',
      nik: '',
      whatsapp: '6281234567890',
      address: 'Dusun Kanigoro',
      purpose: 'pengajuan modal',
    },
    extraData: {
      namaUsaha: 'Warung Kanigoro',
      jenisUsaha: 'Kuliner',
      alamatUsaha: 'Dusun Kanigoro',
      sejakTahun: 'tahun 2021',
    },
    registrationCode: 'SKL-USAH-TEST',
    verificationUrl: 'http://localhost:3000/verifikasi/token',
  });
  const text = pdf.toString('latin1');
  // PDFKit menulis teks sebagai hex; decode untuk memeriksa isi.
  const decoded = [...text.matchAll(/<([0-9a-fA-F]+)>/g)]
    .map((match) => Buffer.from(match[1], 'hex').toString('latin1'))
    .join('');
  assert.match(decoded, /Warung Kanigoro/);
  assert.match(decoded, /Kuliner/);
  assert.match(decoded, /DRAFT/);
});
