process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.APP_URL = 'http://localhost:3000';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { generateDraftLetterPdf } = require('../src/services/draftLetterPdf');

async function withServer(run) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('pengaduan publik membuat kode PGD dan dapat dicek statusnya', async () => {
  await withServer(async (baseUrl) => {
    const page = await fetch(`${baseUrl}/pengaduan`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Pengaduan Masyarakat/);

    const form = new FormData();
    form.set('reporterName', '');
    form.set('whatsapp', '081234567890');
    form.set('category', 'Infrastruktur');
    form.set('body', 'Jalan dusun berlubang dan membahayakan pengendara pada malam hari.');
    form.set('consent', 'yes');
    const submitted = await fetch(`${baseUrl}/pengaduan`, { method: 'POST', body: form });
    assert.equal(submitted.status, 201);
    const html = await submitted.text();
    const code = html.match(/PGD-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0];

    const status = await fetch(`${baseUrl}/cek-status`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ registrationCode: code, whatsapp: '081234567890' }),
    });
    assert.equal(status.status, 200);
    const statusHtml = await status.text();
    assert.match(statusHtml, /Status Pengaduan/);
    assert.match(statusHtml, /Baru diterima/);
    assert.doesNotMatch(statusHtml, /Jalan dusun berlubang/);
  });
});

test('PDF draft memiliki QR dan halaman verifikasi hanya metadata minimal', async () => {
  const pdf = await generateDraftLetterPdf({
    service: { name: 'Surat Keterangan Domisili', slug: 'surat-domisili' },
    applicant: {
      name: 'Warga Uji QR',
      nik: '3400000000000001',
      whatsapp: '6281234567890',
      address: 'Alamat rahasia warga',
      purpose: 'Keperluan rahasia',
    },
    registrationCode: 'SKL-TEST-QR12',
    verificationUrl: 'http://localhost:3000/verifikasi/token-uji',
  });
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.match(pdf.toString('latin1'), /\/Subtype \/Image/);

  await withServer(async (baseUrl) => {
    const form = new FormData();
    form.set('name', 'Warga Uji Verifikasi');
    form.set('nik', '3400000000000001');
    form.set('whatsapp', '081234567890');
    form.set('address', 'Alamat rahasia warga Kanigoro');
    form.set('extra_dusun', 'Kanigoro');
    form.set('extra_rtRw', 'RT 001/RW 001');
    form.set('extra_lamaTinggal', 'sejak tahun 2020');
    form.set('purpose', 'Keperluan rahasia warga');
    form.set('consent', 'yes');
    form.append('documents', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'ktp.pdf');
    const submitted = await fetch(`${baseUrl}/pengajuan/surat-domisili`, { method: 'POST', body: form });
    assert.equal(submitted.status, 201);

    // Token verifikasi tidak ditampilkan di halaman sukses; ambil dari store memory
    // untuk memastikan route publik dan hash token terhubung.
    const store = require('../src/repositories/store');
    const application = [...store._memory.applications.values()].at(-1);
    assert.ok(application.drafts[0].verificationTokenHash);

    // Buat token yang diketahui melalui koreksi tidak diperlukan di sini:
    // verifikasi token salah harus 404 dan tidak membocorkan data.
    const invalid = await fetch(`${baseUrl}/verifikasi/${'a'.repeat(43)}`);
    assert.equal(invalid.status, 404);
    const invalidHtml = await invalid.text();
    assert.match(invalidHtml, /Dokumen tidak ditemukan/);
    assert.doesNotMatch(invalidHtml, /3400000000000001|Alamat rahasia|Keperluan rahasia/);
  });
});

test('halaman verifikasi draft menyatakan belum disahkan', async () => {
  await withServer(async (baseUrl) => {
    const crypto = require('node:crypto');
    const store = require('../src/repositories/store');
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await store.createApplication({
      service: { id: 1, slug: 'surat-domisili', name: 'Surat Keterangan Domisili' },
      applicant: {
        name: 'Nama Tidak Ditampilkan',
        nik: '3400000000000002',
        whatsapp: '6281234567890',
        address: 'Alamat tidak ditampilkan',
        purpose: 'Keperluan tidak ditampilkan',
      },
      registrationCode: 'SKL-QR12-TEST',
      documents: [],
      draft: { storedName: 'draft-test.pdf', sha256: 'a'.repeat(64), verificationTokenHash: tokenHash },
      downloadTokenHash: 'b'.repeat(64),
      downloadExpiresAt: new Date(Date.now() + 60000),
      notifyWhatsapp: false,
    });
    const response = await fetch(`${baseUrl}/verifikasi/${token}`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Draft — belum disahkan/);
    assert.match(html, /Surat Keterangan Domisili/);
    assert.doesNotMatch(html, /Nama Tidak Ditampilkan|3400000000000002|Alamat tidak ditampilkan|Keperluan tidak ditampilkan/);
  });
});
