const test = require('node:test');
const assert = require('node:assert/strict');

const enabled = process.env.MYSQL_INTEGRATION === '1';
if (enabled) {
  process.env.DATA_STORE = 'mysql';
  process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY
    || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
}

test('integrasi MySQL: layanan, pengajuan, upload, token, dan status tersimpan', { skip: !enabled }, async () => {
  const app = require('../src/app');
  const { getPool } = require('../src/repositories/db');
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), {
      ok: true,
      service: 'sikelurah',
      store: 'mysql',
      database: true,
    });

    const body = new FormData();
    body.set('name', 'Warga Integrasi Dummy');
    body.set('nik', '1234567890123456');
    body.set('whatsapp', '081298765432');
    body.set('address', 'Jalan Integrasi Dummy Nomor 2');
    body.set('extra_dusun', 'Kanigoro');
    body.set('extra_rtRw', 'RT 001/RW 001');
    body.set('extra_lamaTinggal', 'sejak tahun 2020');
    body.set('purpose', 'Pengujian integrasi MySQL');
    body.set('consent', 'yes');
    body.append('documents', new Blob(['%PDF-1.4 dummy'], { type: 'application/pdf' }), 'ktp-dummy.pdf');

    const response = await fetch(`${baseUrl}/pengajuan/surat-domisili`, { method: 'POST', body });
    assert.equal(response.status, 201);
    const html = await response.text();
    const registrationCode = html.match(/SKL-[A-Z0-9]{4}-[A-Z0-9]{4}/)[0];
    const token = html.match(/href="\/unduh\/([^"]+)"/)[1];

    const [rows] = await getPool().query(
      `SELECT a.registration_code, a.nik_encrypted, a.nik_hash,
              COUNT(DISTINCT d.id) AS document_count,
              COUNT(DISTINCT l.id) AS letter_count,
              COUNT(DISTINCT t.id) AS token_count
         FROM applications a
         LEFT JOIN application_documents d ON d.application_id = a.id
         LEFT JOIN letter_documents l ON l.application_id = a.id
         LEFT JOIN download_tokens t ON t.application_id = a.id
        WHERE a.registration_code = ?
        GROUP BY a.id`,
      [registrationCode],
    );
    assert.equal(rows.length, 1);
    assert.ok(rows[0].nik_encrypted.length > 16);
    assert.equal(rows[0].nik_hash.length, 64);
    assert.equal(Number(rows[0].document_count), 1);
    assert.equal(Number(rows[0].letter_count), 1);
    assert.equal(Number(rows[0].token_count), 1);

    const pdfResponse = await fetch(`${baseUrl}/unduh/${token}`);
    assert.equal(pdfResponse.status, 200);
    assert.equal((await pdfResponse.arrayBuffer()).byteLength > 1000, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await getPool().end();
  }
});
