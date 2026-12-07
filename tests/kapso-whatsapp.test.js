process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.TWILIO_MODE = 'mock';
process.env.D360_MODE = 'mock';
process.env.KAPSO_MODE = 'mock';
process.env.APP_URL = 'https://sikelurah.example';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const { buildMenuButtonPayloads, recipientFromMessage, verifyWebhookRequest } = require('../src/services/kapsoWhatsapp');

async function withServer(run) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try { await run(baseUrl); } finally { await new Promise((resolve) => server.close(resolve)); }
}

function payloadFor(message) {
  return {
    object: 'whatsapp_business_account',
    entry: [{ id: 'kapso-sandbox', changes: [{ field: 'messages', value: {
      messaging_product: 'whatsapp',
      contacts: [{ wa_id: message.from }],
      messages: [message],
    } }] }],
  };
}

test('payload tombol Kapso berisi enam menu dalam dua pesan', () => {
  const payloads = buildMenuButtonPayloads({ to: '6281234567890' });
  assert.equal(payloads.length, 2);
  const ids = payloads.flatMap((payload) => payload.interactive.action.buttons.map((button) => button.reply.id));
  assert.deepEqual(ids, ['menu_1', 'menu_2', 'menu_3', 'menu_4', 'menu_5', 'menu_6']);
});

test('webhook Kapso mode mock membalas MENU dengan satu list menu', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/kapso/whatsapp`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadFor({ id: 'kapso-test-menu', from: '6281234567890', type: 'text', text: { body: 'MENU' } })),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.actions[0].action, 'menu');
    assert.equal(data.actions[0].sent.payloads.length, 1);
    assert.equal(data.actions[0].sent.payload.interactive.type, 'list');
    assert.equal(data.actions[0].sent.payload.interactive.action.sections[0].rows.length, 6);
  });
});

test('pencetan tombol Kapso membuka CTA layanan', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/kapso/whatsapp`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadFor({
        id: 'kapso-test-button', from: '6281234567890', type: 'interactive',
        interactive: { type: 'button_reply', button_reply: { id: 'menu_1', title: 'Administrasi' } },
      })),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.actions[0].action, 'menu_1');
    assert.match(data.actions[0].sent.payload.interactive.body.text, /\/layanan\/administrasi/);
  });
});

test('verifikasi webhook Kapso mode mock tanpa secret diterima untuk uji lokal', () => {
  assert.equal(verifyWebhookRequest({ rawBody: Buffer.from('{}'), get: () => '' }), true);
});


test('webhook format event Kapso sandbox membalas MENU', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/webhooks/kapso/whatsapp`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Webhook-Event': 'whatsapp.message.received' },
      body: JSON.stringify({
        message: { id: 'kapso-event-menu', type: 'text', text: { body: 'MENU' } },
        conversation: { phone_number: '6281234567890', contact_name: 'Penguji' },
        phone_number_id: '597907523413541',
      }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.actions[0].action, 'menu');
    assert.equal(data.actions[0].sent.payload.to, '6281234567890');
  });
});


test('penerima Kapso sandbox memakai nomor telepon, bukan BSUID', () => {
  const recipient = recipientFromMessage(
    { from_user_id: 'bsuid-123' },
    { contacts: [{ wa_id: '6281234567890', user_id: 'bsuid-123' }] },
  );
  assert.deepEqual(recipient, { to: '6281234567890' });
});
