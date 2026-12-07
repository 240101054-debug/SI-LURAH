process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';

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

test('simulator bot WhatsApp tampil dan menjawab kebutuhan surat', async () => {
  await withServer(async (baseUrl) => {
    const page = await fetch(`${baseUrl}/bot-whatsapp`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Bot WA SIKELURAH/);
    assert.match(html, /Login Petugas/);

    const response = await fetch(`${baseUrl}/api/bot-whatsapp/simulator`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Saya mau membuat surat domisili' }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.intent, 'surat-domisili');
    assert.equal(data.path, '/pengajuan/surat-domisili');
    assert.match(data.reply, /Surat Keterangan Domisili/);

    const menuResponse = await fetch(`${baseUrl}/api/bot-whatsapp/simulator`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'MENU' }),
    });
    const menuData = await menuResponse.json();
    assert.equal(menuData.menu.length, 6);
  });
});
