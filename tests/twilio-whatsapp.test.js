process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.TWILIO_MODE = 'mock';
process.env.APP_URL = 'https://sikelurah.example';

const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const config = require('../src/config/env');
const store = require('../src/repositories/store');
const {
  buildTwimlMessage,
  computeTwilioSignature,
  escapeXml,
} = require('../src/services/twilioWhatsapp');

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

async function postTwilio(baseUrl, params, headers = {}) {
  return fetch(`${baseUrl}/webhooks/twilio/whatsapp`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(params),
  });
}

test('Twilio Sandbox mock membalas MENU dengan enam layanan dalam TwiML', async () => {
  config.twilio.mode = 'mock';
  await withServer(async (baseUrl) => {
    const response = await postTwilio(baseUrl, {
      Body: 'MENU',
      From: 'whatsapp:+6281234567890',
      MessageSid: 'SM_TWILIO_MENU_1',
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/xml/);
    const xml = await response.text();
    assert.match(xml, /<Response><Message>/);
    assert.match(xml, /1\. Layanan Administrasi/);
    assert.match(xml, /6\. Hubungi Petugas/);
  });
});

test('Twilio Sandbox mock menjawab surat domisili dengan tautan APP_URL', async () => {
  config.twilio.mode = 'mock';
  await withServer(async (baseUrl) => {
    const response = await postTwilio(baseUrl, {
      Body: 'Saya mau membuat surat domisili',
      From: 'whatsapp:+6281234567890',
      MessageSid: 'SM_TWILIO_DOMISILI_1',
    });
    assert.equal(response.status, 200);
    const xml = await response.text();
    assert.match(xml, /Surat Keterangan Domisili/);
    assert.match(xml, /https:\/\/sikelurah\.example\/pengajuan\/surat-domisili/);
  });
});

test('Twilio Sandbox cek status SKL hanya untuk nomor pengirim yang cocok dan idempoten', async () => {
  config.twilio.mode = 'mock';
  store._memory.applications.set('SKL-ABCD-1234', {
    registrationCode: 'SKL-ABCD-1234',
    serviceName: 'Surat Keterangan Domisili',
    whatsapp: '6281234567890',
    status: 'menunggu_pemeriksaan',
    statusLabel: 'Menunggu pemeriksaan',
    documentCount: 2,
  });
  await withServer(async (baseUrl) => {
    const params = {
      Body: 'SKL-ABCD-1234',
      From: 'whatsapp:+6281234567890',
      MessageSid: 'SM_TWILIO_STATUS_1',
    };
    const response = await postTwilio(baseUrl, params);
    assert.equal(response.status, 200);
    const xml = await response.text();
    assert.match(xml, /Status: Menunggu pemeriksaan/);
    assert.match(xml, /Dokumen persyaratan: 2 file/);

    const duplicate = await postTwilio(baseUrl, params);
    assert.equal(duplicate.status, 200);
    assert.equal(await duplicate.text(), '<?xml version="1.0" encoding="UTF-8"?><Response></Response>');

    const wrongNumber = await postTwilio(baseUrl, {
      Body: 'SKL-ABCD-1234',
      From: 'whatsapp:+6289999999999',
      MessageSid: 'SM_TWILIO_STATUS_2',
    });
    assert.match(await wrongNumber.text(), /tidak ditemukan untuk nomor WhatsApp ini/);
  });
});

test('TwiML meng-escape karakter XML', () => {
  assert.equal(escapeXml('<SIKELURAH> & "Kanigoro"'), '&lt;SIKELURAH&gt; &amp; &quot;Kanigoro&quot;');
  assert.match(buildTwimlMessage('A < B & C > D'), /A &lt; B &amp; C &gt; D/);
});

test('signature Twilio sandbox valid diterima dan invalid ditolak', async () => {
  const original = { ...config.twilio };
  config.twilio.mode = 'sandbox';
  config.twilio.authToken = 'test-auth-token';
  config.twilio.publicWebhookUrl = 'https://tunnel.example/webhooks/twilio/whatsapp';
  try {
    await withServer(async (baseUrl) => {
      const params = {
        Body: 'MENU',
        From: 'whatsapp:+6281234567890',
        MessageSid: 'SM_TWILIO_SIGNATURE_1',
      };
      const signature = computeTwilioSignature(
        config.twilio.authToken,
        config.twilio.publicWebhookUrl,
        params,
      );
      const valid = await postTwilio(baseUrl, params, { 'x-twilio-signature': signature });
      assert.equal(valid.status, 200);
      assert.match(await valid.text(), /Layanan Administrasi/);

      const invalid = await postTwilio(baseUrl, {
        ...params,
        MessageSid: 'SM_TWILIO_SIGNATURE_2',
      }, { 'x-twilio-signature': 'signature-salah' });
      assert.equal(invalid.status, 403);
    });
  } finally {
    Object.assign(config.twilio, original);
  }
});

test('mode sandbox tanpa konfigurasi signature mengembalikan error jelas', async () => {
  const original = { ...config.twilio };
  config.twilio.mode = 'sandbox';
  config.twilio.authToken = '';
  config.twilio.publicWebhookUrl = '';
  try {
    await withServer(async (baseUrl) => {
      const response = await postTwilio(baseUrl, {
        Body: 'MENU',
        From: 'whatsapp:+6281234567890',
        MessageSid: 'SM_TWILIO_CONFIG_1',
      });
      assert.equal(response.status, 503);
      assert.match(await response.text(), /TWILIO_AUTH_TOKEN dan TWILIO_PUBLIC_WEBHOOK_URL wajib diatur/);
    });
  } finally {
    Object.assign(config.twilio, original);
  }
});
