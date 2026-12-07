process.env.DATA_STORE = 'memory';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { generateDraftLetterPdf, maskNik } = require('../src/services/draftLetterPdf');
const { findService } = require('../src/data/services');
const { detectType } = require('../src/services/uploadValidation');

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

function applicationForm({ documentName = 'ktp-dummy.pdf', documentType = 'application/pdf', documentBody = '%PDF-1.4 dummy' } = {}) {
  const body = new FormData();
  body.set('name', 'Warga Dummy');
  body.set('nik', '1234567890123456');
  body.set('whatsapp', '081234567890');
  body.set('address', 'Jalan Dummy Nomor 1, Kelurahan Contoh');
  body.set('extra_dusun', 'Kanigoro');
    body.set('extra_rtRw', 'RT 001/RW 001');
    body.set('extra_lamaTinggal', 'sejak tahun 2020');
    body.set('purpose', 'Pengujian SIKELURAH');
  body.set('consent', 'yes');
  body.set('notifyWhatsapp', 'yes');
  body.append('documents', new Blob([documentBody], { type: documentType }), documentName);
  return body;
}

test('health endpoint mode demo', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      ok: true,
      service: 'sikelurah',
      store: 'memory',
      database: null,
    });
  });
});

test('beranda dan detail layanan dummy tampil', async () => {
  await withServer(async (baseUrl) => {
    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.match(homeHtml, /Kalurahan Kanigoro/);
    assert.match(homeHtml, /6\.539/);
    assert.doesNotMatch(homeHtml, /\b\d{16}\b/);

    const profile = await fetch(`${baseUrl}/informasi`);
    assert.equal(profile.status, 200);
    const profileHtml = await profile.text();
    assert.match(profileHtml, /Dusun di Kalurahan Kanigoro/);
    assert.match(profileHtml, /Mendak/);
    assert.doesNotMatch(profileHtml, /\b\d{16}\b/);

    const detail = await fetch(`${baseUrl}/layanan/surat-domisili`);
    assert.equal(detail.status, 200);
    assert.match(await detail.text(), /Surat Keterangan Domisili/);
  });
});

test('pengajuan dengan upload membuat kode, status, dan tautan PDF draft', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/pengajuan/surat-domisili`, {
      method: 'POST',
      body: applicationForm(),
    });
    assert.equal(response.status, 201);
    const html = await response.text();
    const registrationCode = html.match(/SKL-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0];
    assert.match(html, /Dokumen persyaratan diterima: <strong>1 file<\/strong>/);
    const token = html.match(/href="\/unduh\/([^"]+)"/)[1];

    const pdfResponse = await fetch(`${baseUrl}/unduh/${token}`);
    assert.equal(pdfResponse.status, 200);
    assert.equal(pdfResponse.headers.get('content-type'), 'application/pdf');
    const pdf = Buffer.from(await pdfResponse.arrayBuffer());
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    assert.match(pdf.toString('latin1'), /DRAFT/);
    assert.match(pdf.toString('latin1'), /42454c554d2044495341484b414e/);
    assert.match(pdf.toString('latin1'), /\/Count 1/);

    const statusResponse = await fetch(`${baseUrl}/cek-status`, {
      method: 'POST',
      body: new URLSearchParams({ registrationCode, whatsapp: '081234567890' }),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    assert.equal(statusResponse.status, 200);
    assert.match(await statusResponse.text(), /Menunggu pemeriksaan/);
  });
});

test('upload file bukan PDF/JPG/PNG valid ditolak', async () => {
  assert.equal(detectType(Buffer.from('%PDF-1.4')), 'pdf');
  assert.equal(detectType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(detectType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(detectType(Buffer.from('bukan dokumen')), null);

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/pengajuan/surat-domisili`, {
      method: 'POST',
      body: applicationForm({ documentBody: 'bukan pdf' }),
    });
    assert.equal(response.status, 422);
    assert.match(await response.text(), /harus berupa PDF, JPG, atau PNG yang valid/);
  });
});

test('generator PDF draft dan penyamaran NIK', async () => {
  assert.equal(maskNik('1234567890123456'), '123456******3456');
  const pdf = await generateDraftLetterPdf({
    service: findService('surat-domisili'),
    applicant: {
      name: 'Warga Dummy',
      nik: '1234567890123456',
      whatsapp: '6281234567890',
      address: 'Jalan Dummy Nomor 1',
      purpose: 'Pengujian',
    },
    registrationCode: 'SKL-TEST-1234',
  });
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 1000);
});

test('webhook WhatsApp mode mock mengembalikan tautan menu', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: '1' }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.mode, 'mock');
    assert.match(data.reply, /Layanan Administrasi/);
    assert.match(JSON.stringify(data.payload), /\/layanan\/administrasi/);
  });
});
