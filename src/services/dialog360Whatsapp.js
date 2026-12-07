const crypto = require('node:crypto');
const config = require('../config/env');
const {
  menuItems,
  welcomeText,
} = require('./whatsappCloud');

function isPhoneNumber(value) {
  return /^\d{7,15}$/.test(String(value || '').replace(/\D/g, ''))
    && /^[+\d][\d\s-]*$/.test(String(value || '').trim());
}

function recipientFromMessage(message = {}, value = {}) {
  const contact = Array.isArray(value.contacts) ? value.contacts[0] : null;
  const candidates = [
    message.from_user_id,
    message.user_id,
    message.recipient,
    contact?.user_id,
    message.from,
    contact?.wa_id,
  ].filter((item) => item !== undefined && item !== null && String(item).trim() !== '');

  for (const candidate of candidates) {
    const raw = String(candidate).trim();
    if (isPhoneNumber(raw)) return { to: raw.replace(/\D/g, '') };
    // BSUID bukan nomor telepon. Nilai ini harus dikirim kembali sebagai recipient,
    // bukan sebagai to, agar balasan sampai ke pengguna yang sama.
    if (candidate === message.from_user_id || candidate === message.user_id
      || candidate === message.recipient || candidate === contact?.user_id) {
      return { recipient: raw };
    }
  }
  return {};
}

function withRecipient(payload, recipient) {
  const result = { ...payload };
  delete result.to;
  delete result.recipient;
  if (recipient?.recipient) result.recipient = String(recipient.recipient);
  else if (recipient?.to) result.to = String(recipient.to).replace(/\D/g, '');
  return result;
}

function buildTextPayload(recipient, body) {
  return withRecipient({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    type: 'text',
    text: { preview_url: true, body: String(body || '').slice(0, 4096) },
  }, recipient);
}

function buildMenuPayload(recipient) {
  return withRecipient({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    type: 'interactive',
    interactive: {
      type: 'list',
      header: { type: 'text', text: 'SIKELURAH Kanigoro' },
      body: { text: welcomeText.slice(0, 1024) },
      footer: { text: 'Kalurahan Kanigoro · Saptosari · Gunungkidul' },
      action: {
        button: 'Pilih Layanan',
        sections: [{
          title: 'Menu Layanan',
          rows: menuItems.map((item) => ({
            id: item.id,
            title: item.title.slice(0, 24),
            description: item.description.slice(0, 72),
          })),
        }],
      },
    },
  }, recipient);
}

const menuButtonTitles = {
  menu_1: 'Administrasi',
  menu_2: 'Kependudukan',
  menu_3: 'Info Kalurahan',
  menu_4: 'Pengaduan',
  menu_5: 'Cek Status',
  menu_6: 'Hubungi Petugas',
};

function buildMenuButtonPayloads(recipient) {
  const groups = [menuItems.slice(0, 3), menuItems.slice(3, 6)];
  const bodies = [
    [
      "Assalamu'alaikum, Selamat Datang di SIKELURAH 👋",
      '',
      'Asisten Digital Pelayanan Kalurahan Kanigoro.',
      '',
      'Silakan pencet layanan yang Anda butuhkan:',
    ].join('\n'),
    'Pilihan layanan lainnya, silakan pencet salah satu:',
  ];

  return groups.map((group, index) => withRecipient({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: bodies[index] },
      footer: { text: 'SIKELURAH Kanigoro' },
      action: {
        buttons: group.map((item) => ({
          type: 'reply',
          reply: {
            id: item.id,
            title: (menuButtonTitles[item.id] || item.title).slice(0, 20),
          },
        })),
      },
    },
  }, recipient));
}

async function sendMenuButtons(recipient, fetchImpl = fetch, options = {}) {
  const payloads = buildMenuButtonPayloads(recipient);
  const sent = [];
  for (const payload of payloads) {
    sent.push(await sendPayload(payload, fetchImpl, options));
  }
  return {
    ok: true,
    mock: sent.every((item) => item.mock),
    payloads,
    sent,
  };
}

async function sendMenuWithFallback(recipient, fallbackText, fetchImpl = fetch, options = {}) {
  try {
    return await sendMenuButtons(recipient, fetchImpl, options);
  } catch (buttonError) {
    if (config.dialog360.mode !== 'sandbox') throw buttonError;
    console.warn(`Tombol menu 360Dialog gagal, mencoba list: ${buttonError.message}`);
    try {
      const sent = await sendPayload(buildMenuPayload(recipient), fetchImpl, options);
      return { ...sent, fallback: 'list', interactiveError: buttonError.message };
    } catch (listError) {
      console.warn(`List menu 360Dialog gagal, memakai teks: ${listError.message}`);
      const sent = await sendPayload(buildTextPayload(recipient, fallbackText), fetchImpl, options);
      return {
        ...sent,
        fallback: 'text',
        interactiveError: `${buttonError.message}; ${listError.message}`,
      };
    }
  }
}

function buildCtaPayload(recipient, item) {
  const url = `${config.appUrl}${item.path}`;
  const body = `${item.body || `Silakan buka halaman ${item.title} SIKELURAH Kalurahan Kanigoro melalui tombol berikut.`}\n\n${url}`;
  return withRecipient({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    type: 'interactive',
    interactive: {
      type: 'cta_url',
      header: { type: 'text', text: String(item.title || 'SIKELURAH').slice(0, 60) },
      body: { text: body.slice(0, 1024) },
      footer: { text: 'SIKELURAH Kanigoro' },
      action: {
        name: 'cta_url',
        parameters: {
          display_text: 'Buka Layanan',
          url,
        },
      },
    },
  }, recipient);
}

function apiError(data, status, fallback) {
  const message = data?.error?.message
    || data?.meta?.developer_message
    || data?.message
    || fallback;
  const error = new Error(message);
  error.code = data?.error?.code ? `D360_${data.error.code}` : 'D360_API_ERROR';
  error.status = status;
  return error;
}

async function sendPayload(payload, fetchImpl = fetch, options = {}) {
  if (config.dialog360.mode === 'off') {
    return { ok: false, skipped: true, reason: 'd360_off', payload };
  }
  if (config.dialog360.mode === 'mock') {
    return {
      ok: true,
      mock: true,
      id: `d360-mock-${crypto.randomUUID()}`,
      payload,
    };
  }
  if (config.dialog360.mode !== 'sandbox') {
    const error = new Error('D360_MODE harus mock, sandbox, atau off.');
    error.code = 'D360_MODE_INVALID';
    throw error;
  }
  const apiKey = options.apiKey || config.dialog360.apiKey;
  if (!apiKey) {
    const error = new Error('D360_API_KEY belum diatur untuk mode sandbox 360Dialog.');
    error.code = 'D360_NOT_CONFIGURED';
    throw error;
  }

  const response = await fetchImpl(`${config.dialog360.apiBaseUrl}/messages`, {
    method: 'POST',
    headers: {
      'D360-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data, response.status, `360Dialog Sandbox gagal (${response.status}).`);
  return { ok: true, id: data?.messages?.[0]?.id || null, data, payload };
}

async function sendWithTextFallback(payload, fallbackText, fetchImpl = fetch, options = {}) {
  try {
    return await sendPayload(payload, fetchImpl, options);
  } catch (error) {
    if (config.dialog360.mode !== 'sandbox' || payload.type === 'text') throw error;
    const recipient = payload.recipient ? { recipient: payload.recipient } : { to: payload.to };
    const fallbackPayload = buildTextPayload(recipient, fallbackText);
    const sent = await sendPayload(fallbackPayload, fetchImpl, options);
    return { ...sent, fallback: true, interactiveError: error.message };
  }
}

function validateWebhookUrl(webhookUrl) {
  let parsed;
  try {
    parsed = new URL(String(webhookUrl || ''));
  } catch {
    throw new Error('URL webhook 360Dialog tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL webhook 360Dialog wajib memakai HTTPS.');
  }
  return parsed.toString();
}

function buildWebhookConfigPayload(webhookUrl, webhookSecret = config.dialog360.webhookSecret) {
  const payload = { url: validateWebhookUrl(webhookUrl) };
  if (webhookSecret) {
    payload.headers = {
      Authorization: `Basic ${Buffer.from(`sikelurah:${webhookSecret}`).toString('base64')}`,
    };
  }
  return payload;
}

async function setWebhook(webhookUrl, options = {}) {
  const apiKey = options.apiKey ?? config.dialog360.apiKey;
  const apiBaseUrl = String(options.apiBaseUrl ?? config.dialog360.apiBaseUrl).replace(/\/$/, '');
  const webhookSecret = options.webhookSecret ?? config.dialog360.webhookSecret;
  const fetchImpl = options.fetchImpl || fetch;
  if (!apiKey) throw new Error('D360_API_KEY belum diatur di .env.');
  const payload = buildWebhookConfigPayload(webhookUrl, webhookSecret);
  const response = await fetchImpl(`${apiBaseUrl}/configs/webhook`, {
    method: 'POST',
    headers: {
      'D360-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data, response.status, `Pengaturan webhook 360Dialog gagal (${response.status}).`);
  return { ok: true, url: payload.url, data };
}

function timingSafeEqualText(actual, expected) {
  const actualBuffer = Buffer.from(String(actual || ''));
  const expectedBuffer = Buffer.from(String(expected || ''));
  return actualBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function verifyWebhookRequest(req) {
  const secret = config.dialog360.webhookSecret;
  if (!secret) return true;
  const expectedBasic = `Basic ${Buffer.from(`sikelurah:${secret}`).toString('base64')}`;
  if (timingSafeEqualText(req.get('authorization'), expectedBasic)) return true;
  if (timingSafeEqualText(req.get('x-sikelurah-webhook-secret'), secret)) return true;

  const signature = req.get('x-360dialog-signature');
  if (signature && req.rawBody) {
    const expected = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');
    return timingSafeEqualText(String(signature).replace(/^sha256=/i, ''), expected);
  }
  return false;
}

module.exports = {
  recipientFromMessage,
  buildTextPayload,
  buildMenuPayload,
  buildMenuButtonPayloads,
  sendMenuButtons,
  sendMenuWithFallback,
  buildCtaPayload,
  sendPayload,
  sendWithTextFallback,
  validateWebhookUrl,
  buildWebhookConfigPayload,
  setWebhook,
  verifyWebhookRequest,
};
