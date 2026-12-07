process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.ADMIN_DEMO_EMAIL = 'admin@sikelurah.local';
process.env.ADMIN_DEMO_PASSWORD = 'admin123';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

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

function cookieFrom(response) {
  return response.headers.get('set-cookie').split(';')[0];
}

function csrfFrom(html) {
  return html.match(/name="_csrf" value="([^"]+)"/)[1];
}

test('dashboard admin/Carik: login, permohonan, koreksi, dan pejabat', async () => {
  await withServer(async (baseUrl) => {
    const protectedPage = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    assert.equal(protectedPage.status, 302);
    assert.match(protectedPage.headers.get('location'), /\/admin\/login/);

    const form = new FormData();
    form.set('name', 'Warga Uji Admin');
    form.set('nik', '');
    form.set('whatsapp', '081234567890');
    form.set('address', 'Dusun Kanigoro RT 001 RW 001');
    form.set('extra_dusun', 'Kanigoro');
    form.set('extra_rtRw', 'RT 001/RW 001');
    form.set('extra_lamaTinggal', 'sejak tahun 2020');
    form.set('purpose', 'Keperluan uji dashboard');
    form.set('consent', 'yes');
    form.append('documents', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'ktp.pdf');
    const submitted = await fetch(`${baseUrl}/pengajuan/surat-domisili`, {
      method: 'POST',
      body: form,
    });
    assert.equal(submitted.status, 201);

    const badLogin = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'admin@sikelurah.local', password: 'salah' }),
    });
    assert.equal(badLogin.status, 401);

    const login = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'admin@sikelurah.local', password: 'admin123' }),
      redirect: 'manual',
    });
    assert.equal(login.status, 302);
    const cookie = cookieFrom(login);

    const dashboard = await fetch(`${baseUrl}/admin`, { headers: { cookie } });
    assert.equal(dashboard.status, 200);
    const dashboardHtml = await dashboard.text();
    assert.match(dashboardHtml, /Dashboard Admin\/Carik/);
    assert.match(dashboardHtml, /Warga Uji Admin/);
    const csrf = csrfFrom(dashboardHtml);

    const list = await fetch(`${baseUrl}/admin/permohonan`, { headers: { cookie } });
    const listHtml = await list.text();
    const applicationId = listHtml.match(/\/admin\/permohonan\/(\d+)">Periksa/)[1];

    const detail = await fetch(`${baseUrl}/admin/permohonan/${applicationId}`, { headers: { cookie } });
    assert.equal(detail.status, 200);
    assert.match(await detail.text(), /Dokumen persyaratan/);

    const noCsrf = await fetch(`${baseUrl}/admin/permohonan/${applicationId}/status`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ status: 'sedang_diproses' }),
    });
    assert.equal(noCsrf.status, 403);

    const statusUpdate = await fetch(`${baseUrl}/admin/permohonan/${applicationId}/status`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        _csrf: csrf,
        status: 'sedang_diproses',
        citizenNote: 'Sedang diperiksa petugas.',
        internalNote: 'Dokumen lengkap.',
      }),
      redirect: 'manual',
    });
    assert.equal(statusUpdate.status, 302);

    const correction = await fetch(`${baseUrl}/admin/permohonan/${applicationId}/koreksi`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        _csrf: csrf,
        applicantName: 'Warga Uji Admin Terkoreksi',
        whatsapp: '6281234567890',
        address: 'Dusun Kanigoro RT 001 RW 001',
        purpose: 'Keperluan uji dashboard',
        reason: 'Perbaikan nama uji',
      }),
      redirect: 'manual',
    });
    assert.equal(correction.status, 302);
    assert.match(decodeURIComponent(correction.headers.get('location')), /draft versi 2/);

    const officialCreate = await fetch(`${baseUrl}/admin/pejabat`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        _csrf: csrf,
        name: 'Pejabat Uji',
        position: 'Carik',
        nip: '',
        delegationType: 'definitif',
      }),
      redirect: 'manual',
    });
    assert.equal(officialCreate.status, 302);

    const assign = await fetch(`${baseUrl}/admin/permohonan/${applicationId}/pejabat`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ _csrf: csrf, officialId: '1' }),
      redirect: 'manual',
    });
    assert.equal(assign.status, 302);
    assert.match(decodeURIComponent(assign.headers.get('location')), /menunggu tanda tangan pejabat/);

    const finalDetail = await fetch(`${baseUrl}/admin/permohonan/${applicationId}`, { headers: { cookie } });
    const finalHtml = await finalDetail.text();
    assert.match(finalHtml, /Warga Uji Admin Terkoreksi/);
    assert.match(finalHtml, /Menunggu tanda tangan/);
    assert.match(finalHtml, /Riwayat koreksi/);
  });
});
