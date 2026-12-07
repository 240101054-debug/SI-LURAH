process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.TWILIO_MODE = 'mock';
process.env.D360_MODE = 'mock';
process.env.APP_URL = 'https://sikelurah.example';
process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const config = require('../src/config/env');
const store = require('../src/repositories/store');
const {
  buildTextPayload,
  buildWebhookConfigPayload,
  recipientFromMessage,
  setWebhook,
  validateWebhookUrl,
} = require('../src/services/dialog360Whatsapp');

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

function payloadFor(message, value = {}) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'sandbox-entry',
      changes: [{
        field: 'messages',
        value: {
          messaging_product: 'whatsapp',
          metadata: { display_phone_number: '551146733492', phone_number_id: 'sandbox' },
          ...value,
          messages: [message],
        },
      }],
    }],
  };
}

async function postDialog360(baseUrl, payload, headers = {}) {
  return fetch(`${baseUrl}/webhooks/360dialog/whatsapp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
}

test('360Dialog mock membalas MENU dengan dua pesan tombol enam layanan', async () => {
  config.dialog360.mode = 'mock';
  config.dialog360.webhookSecret = '';
  await withServer(async (baseUrl) => {
    const response = await postDialog360(baseUrl, payloadFor({
      id: 'wamid.d360.menu.1',
      from: '6281234567890',
      type: 'text',
      text: { body: 'MENU' },
    }));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.mode, 'mock');
    const sent = data.actions[0].sent;
    assert.equal(sent.mock, true);
    assert.equal(sent.payloads.length, 2);
    assert.equal(sent.payloads[0].to, '6281234567890');
    assert.equal(sent.payloads[0].type, 'interactive');
    assert.equal(sent.payloads[0].interactive.type, 'button');
    const buttons = sent.payloads.flatMap(
      (payload) => payload.interactive.action.buttons,
    );
    assert.equal(buttons.length, 6);
    assert.deepEqual(
      buttons.map((button) => button.reply.id),
      ['menu_1', 'menu_2', 'menu_3', 'menu_4', 'menu_5', 'menu_6'],
    );
    assert.equal(buttons[0].reply.title, 'Administrasi');
    assert.equal(buttons[5].reply.title, 'Hubungi Petugas');
  });
});

test('360Dialog mock menanggapi pencetan tombol menu dengan CTA layanan', async () => {
  config.dialog360.mode = 'mock';
  config.dialog360.webhookSecret = '';
  await withServer(async (baseUrl) => {
    const response = await postDialog360(baseUrl, payloadFor({
      id: 'wamid.d360.button.1',
      from: '6281234567890',
      type: 'interactive',
      interactive: {
        type: 'button_reply',
        button_reply: { id: 'menu_1', title: 'Administrasi' },
      },
    }));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.actions[0].action, 'menu_1');
    const payload = data.actions[0].sent.payload;
    assert.equal(payload.interactive.type, 'cta_url');
    assert.equal(
      payload.interactive.action.parameters.url,
      'https://sikelurah.example/layanan/administrasi',
    );
  });
});

test('360Dialog mock menjawab surat domisili dengan CTA dan tautan APP_URL', async () => {
  config.dialog360.mode = 'mock';
  config.dialog360.webhookSecret = '';
  await withServer(async (baseUrl) => {
    const response = await postDialog360(baseUrl, payloadFor({
      id: 'wamid.d360.domisili.1',
      from: '6281234567890',
      type: 'text',
      text: { body: 'Saya mau membuat surat domisili' },
    }));
    assert.equal(response.status, 200);
    const data = await response.json();
    const payload = data.actions[0].sent.payload;
    assert.equal(payload.interactive.type, 'cta_url');
    assert.equal(
      payload.interactive.action.parameters.url,
      'https://sikelurah.example/pengajuan/surat-domisili',
    );
    assert.match(payload.interactive.body.text, /Surat Keterangan Domisili/);
    assert.match(payload.interactive.body.text, /https:\/\/sikelurah\.example\/pengajuan\/surat-domisili/);
  });
});

test('teman tim dapat mendaftarkan sandbox sendiri untuk mencoba bot', async () => {
  config.dialog360.mode = 'mock';
  config.dialog360.webhookSecret = '';
  await withServer(async (baseUrl) => {
    const page = await fetch(`${baseUrl}/coba-bot-wa`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Coba Bot WA SIKELURAH/);

    const response = await fetch(`${baseUrl}/api/bot-whatsapp/sandbox-register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        phone: '081234567890',
        apiKey: 'sandbox-key-teman-123456',
      }),
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.ok, true);
    assert.match(data.message, /kirim MENU/);

    const crypto = require('node:crypto');
    const phoneHash = crypto.createHash('sha256').update('6281234567890').digest('hex');
    assert.equal(
      await store.findSandboxTesterApiKey(phoneHash),
      'sandbox-key-teman-123456',
    );
  });
});

test('360Dialog memakai recipient BSUID dan bukan to', async () => {
  config.dialog360.mode = 'mock';
  config.dialog360.webhookSecret = '';
  assert.deepEqual(
    recipientFromMessage({ from_user_id: 'bsuid-user-123' }, {}),
    { recipient: 'bsuid-user-123' },
  );
  assert.deepEqual(buildTextPayload({ recipient: 'bsuid-user-123' }, 'Halo'), {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    type: 'text',
    text: { preview_url: true, body: 'Halo' },
    recipient: 'bsuid-user-123',
  });

  await withServer(async (baseUrl) => {
    const response = await postDialog360(baseUrl, payloadFor({
      id: 'wamid.d360.bsuid.1',
      from_user_id: 'bsuid-user-123',
      type: 'text',
      text: { body: 'MENU' },
    }, {
      contacts: [{ user_id: 'bsuid-user-123', profile: { name: 'Penguji' } }],
    }));
    assert.equal(response.status, 200);
    const data = await response.json();
    const payloads = data.actions[0].sent.payloads;
    assert.equal(payloads.length, 2);
    assert.equal(payloads[0].recipient, 'bsuid-user-123');
    assert.equal(payloads[0].to, undefined);
  });
});

test('360Dialog cek status SKL hanya untuk nomor cocok dan idempoten', async () => {
  config.dialog360.mode = 'mock';
  config.dialog360.webhookSecret = '';
  store._memory.applications.set('SKL-EFGH-5678', {
    registrationCode: 'SKL-EFGH-5678',
    serviceName: 'Surat Keterangan Domisili',
    whatsapp: '6281234567890',
    status: 'menunggu_pemeriksaan',
    statusLabel: 'Menunggu pemeriksaan',
    documentCount: 2,
  });
  await withServer(async (baseUrl) => {
    const payload = payloadFor({
      id: 'wamid.d360.status.1',
      from: '6281234567890',
      type: 'text',
      text: { body: 'SKL-EFGH-5678' },
    });
    const response = await postDialog360(baseUrl, payload);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.match(data.actions[0].sent.payload.text.body, /Status: Menunggu pemeriksaan/);
    assert.match(data.actions[0].sent.payload.text.body, /Dokumen persyaratan: 2 file/);

    const duplicate = await postDialog360(baseUrl, payload);
    const duplicateData = await duplicate.json();
    assert.equal(duplicateData.actions[0].duplicate, true);

    const wrongNumber = await postDialog360(baseUrl, payloadFor({
      id: 'wamid.d360.status.2',
      from: '6289999999999',
      type: 'text',
      text: { body: 'SKL-EFGH-5678' },
    }));
    const wrongData = await wrongNumber.json();
    assert.match(
      wrongData.actions[0].sent.payload.text.body,
      /tidak ditemukan untuk nomor WhatsApp ini/,
    );
  });
});

test('mode sandbox 360Dialog tanpa API key mengembalikan error jelas', async () => {
  const original = { ...config.dialog360 };
  config.dialog360.mode = 'sandbox';
  config.dialog360.apiKey = '';
  config.dialog360.webhookSecret = '';
  try {
    await withServer(async (baseUrl) => {
      const response = await postDialog360(baseUrl, payloadFor({
        id: 'wamid.d360.config.1',
        from: '6281234567890',
        type: 'text',
        text: { body: 'MENU' },
      }));
      assert.equal(response.status, 503);
      const data = await response.json();
      assert.match(data.message, /D360_API_KEY wajib diatur/);
    });
  } finally {
    Object.assign(config.dialog360, original);
  }
});

test('helper webhook 360Dialog memvalidasi HTTPS dan tidak menaruh API key di payload', async () => {
  assert.throws(
    () => validateWebhookUrl('http://tunnel.example/webhooks/360dialog/whatsapp'),
    /wajib memakai HTTPS/,
  );
  const payload = buildWebhookConfigPayload(
    'https://tunnel.example/webhooks/360dialog/whatsapp',
    'secret-uji',
  );
  assert.equal(payload.url, 'https://tunnel.example/webhooks/360dialog/whatsapp');
  assert.match(payload.headers.Authorization, /^Basic /);
  assert.equal(JSON.stringify(payload).includes('api-key-uji'), false);

  let request;
  const result = await setWebhook(payload.url, {
    apiKey: 'api-key-uji',
    apiBaseUrl: 'https://waba-sandbox.360dialog.io/v1',
    webhookSecret: 'secret-uji',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({ url: payload.url }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(request.url, 'https://waba-sandbox.360dialog.io/v1/configs/webhook');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['D360-API-KEY'], 'api-key-uji');
  assert.equal(JSON.parse(request.options.body).url, payload.url);
  assert.equal(request.options.body.includes('api-key-uji'), false);
});
