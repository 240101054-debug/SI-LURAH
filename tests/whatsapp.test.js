process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.WHATSAPP_VERIFY_TOKEN = 'verify-test';
process.env.META_APP_SECRET = 'secret-test';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const app = require('../src/app');
const {
  menuItems,
  buildMenuListMessage,
  buildCtaUrlMessage,
  buildTemplateMessage,
  verifyWebhookSignature,
  findMenuChoice,
} = require('../src/services/whatsappCloud');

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

function metaPayload(message) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'waba-test',
      changes: [{
        field: 'messages',
        value: {
          messaging_product: 'whatsapp',
          metadata: { phone_number_id: 'phone-test' },
          messages: [message],
        },
      }],
    }],
  };
}

test('payload menu list berisi enam layanan Kanigoro', () => {
  const payload = buildMenuListMessage('6281234567890');
  const rows = payload.interactive.action.sections[0].rows;
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map((row) => row.id), menuItems.map((item) => item.id));
  assert.match(payload.interactive.body.text, /Kalurahan Kanigoro/);
  assert.equal(findMenuChoice('1').id, 'menu_1');
  assert.equal(findMenuChoice('mau buat surat domisili').id, 'menu_1');
  assert.equal(findMenuChoice('cek status').id, 'menu_5');
});

test('payload CTA dan template sesuai format Cloud API', () => {
  const cta = buildCtaUrlMessage('6281234567890', menuItems[0]);
  assert.equal(cta.type, 'interactive');
  assert.equal(cta.interactive.type, 'cta_url');
  assert.match(cta.interactive.action.parameters.url, /\/layanan\/administrasi$/);

  const template = buildTemplateMessage('6281234567890', 'sikelurah_surat_selesai', []);
  assert.equal(template.type, 'template');
  assert.equal(template.template.language.code, 'id');
});

test('verifikasi tanda tangan webhook Meta', () => {
  const rawBody = Buffer.from(JSON.stringify({ hello: 'kanigoro' }));
  const signature = `sha256=${crypto.createHmac('sha256', 'secret-test').update(rawBody).digest('hex')}`;
  assert.equal(verifyWebhookSignature(rawBody, signature), true);
  assert.equal(verifyWebhookSignature(rawBody, 'sha256=salah'), false);
});

test('webhook GET verifikasi dan POST payload Meta mode mock', async () => {
  await withServer(async (baseUrl) => {
    const verify = await fetch(
      `${baseUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-test&hub.challenge=12345`,
    );
    assert.equal(verify.status, 200);
    assert.equal(await verify.text(), '12345');

    const payload = metaPayload({
      from: '6281234567890',
      id: 'wamid.test-menu',
      timestamp: '1765177200',
      type: 'interactive',
      interactive: { type: 'list_reply', list_reply: { id: 'menu_3', title: 'Informasi Kalurahan' } },
    });
    const response = await fetch(`${baseUrl}/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.actions[0].action, 'menu_3');
    assert.equal(data.actions[0].sent.mock, true);
    assert.match(data.actions[0].sent.payload.interactive.action.parameters.url, /\/informasi$/);

    const duplicate = await fetch(`${baseUrl}/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const duplicateData = await duplicate.json();
    assert.equal(duplicateData.actions[0].duplicate, true);
  });
});

test('webhook teks tidak dikenal membalas menu list', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(metaPayload({
        from: '6281234567890',
        id: 'wamid.test-unknown',
        type: 'text',
        text: { body: 'halo' },
      })),
    });
    const data = await response.json();
    assert.equal(data.actions[0].action, 'menu');
    assert.equal(data.actions[0].sent.payload.interactive.type, 'list');
  });
});
