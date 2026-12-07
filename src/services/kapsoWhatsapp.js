const crypto = require('node:crypto');
const config = require('../config/env');
const dialog360 = require('./dialog360Whatsapp');

const {
  buildTextPayload,
  buildMenuPayload,
  buildMenuButtonPayloads,
  buildCtaPayload,
} = dialog360;

function recipientFromMessage(message = {}, value = {}) {
  const contact = Array.isArray(value.contacts) ? value.contacts[0] : null;
  const phoneCandidates = [message.from, contact?.wa_id, value.conversation?.phone_number];
  for (const candidate of phoneCandidates) {
    const digits = String(candidate || '').replace(/\D/g, '');
    if (/^\d{7,15}$/.test(digits)) return { to: digits };
  }
  const bsuid = message.from_user_id || message.user_id || message.recipient
    || contact?.user_id || value.conversation?.business_scoped_user_id
    || value.conversation?.parent_business_scoped_user_id;
  return bsuid ? { recipient: String(bsuid) } : {};
}

function timingSafeEqualText(actual, expected) {
  const actualBuffer = Buffer.from(String(actual || ''));
  const expectedBuffer = Buffer.from(String(expected || ''));
  return actualBuffer.length === expectedBuffer.length
    && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function verifyWebhookRequest(req) {
  const secret = config.kapso.webhookSecret;
  if (!secret) return config.kapso.mode === 'mock';
  if (!req.rawBody) return false;
  const expected = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');
  const signature = String(req.get('x-webhook-signature') || '').replace(/^sha256=/i, '');
  return timingSafeEqualText(signature, expected);
}

function apiError(data, status, fallback) {
  const detail = data?.error?.error_data?.details || data?.error?.details || '';
  const baseMessage = data?.error?.message || data?.message || fallback;
  const message = detail ? `${baseMessage} (${detail})` : baseMessage;
  const error = new Error(message);
  error.code = data?.error?.code ? `KAPSO_${data.error.code}` : 'KAPSO_API_ERROR';
  error.status = status;
  return error;
}

async function sendPayload(payload, fetchImpl = fetch, options = {}) {
  if (config.kapso.mode === 'off') {
    return { ok: false, skipped: true, reason: 'kapso_off', payload };
  }
  if (config.kapso.mode === 'mock') {
    return { ok: true, mock: true, id: `kapso-mock-${crypto.randomUUID()}`, payload };
  }
  if (config.kapso.mode !== 'sandbox') {
    const error = new Error('KAPSO_MODE harus mock, sandbox, atau off.');
    error.code = 'KAPSO_MODE_INVALID';
    throw error;
  }
  const apiKey = options.apiKey || config.kapso.apiKey;
  const phoneNumberId = options.phoneNumberId || config.kapso.phoneNumberId;
  if (!apiKey || !phoneNumberId) {
    const error = new Error('KAPSO_API_KEY dan KAPSO_PHONE_NUMBER_ID wajib diatur untuk mode sandbox Kapso.');
    error.code = 'KAPSO_NOT_CONFIGURED';
    throw error;
  }
  const response = await fetchImpl(`${config.kapso.apiBaseUrl}/${encodeURIComponent(phoneNumberId)}/messages`, {
    method: 'POST',
    headers: {
      'X-API-Key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data, response.status, `Kapso Sandbox gagal (${response.status}).`);
  return { ok: true, id: data?.messages?.[0]?.id || null, data, payload };
}

async function sendWithTextFallback(payload, fallbackText, fetchImpl = fetch, options = {}) {
  try {
    return await sendPayload(payload, fetchImpl, options);
  } catch (error) {
    if (config.kapso.mode !== 'sandbox' || payload.type === 'text') throw error;
    const recipient = payload.recipient ? { recipient: payload.recipient } : { to: payload.to };
    const sent = await sendPayload(buildTextPayload(recipient, fallbackText), fetchImpl, options);
    return { ...sent, fallback: true, interactiveError: error.message };
  }
}

async function sendMenuButtons(recipient, fetchImpl = fetch, options = {}) {
  const payloads = buildMenuButtonPayloads(recipient);
  const sent = [];
  for (const payload of payloads) sent.push(await sendPayload(payload, fetchImpl, options));
  return { ok: true, mock: sent.every((item) => item.mock), payloads, sent };
}

async function sendMenuWithFallback(recipient, fallbackText, fetchImpl = fetch, options = {}) {
  try {
    const sent = await sendPayload(buildMenuPayload(recipient), fetchImpl, options);
    return { ...sent, payloads: [sent.payload] };
  } catch (listError) {
    if (config.kapso.mode !== 'sandbox') throw listError;
    console.warn(`List menu Kapso gagal, mencoba tombol: ${listError.message}`);
    try {
      const sent = await sendMenuButtons(recipient, fetchImpl, options);
      return { ...sent, fallback: 'buttons', interactiveError: listError.message };
    } catch (buttonError) {
      console.warn(`Tombol menu Kapso gagal, memakai teks: ${buttonError.message}`);
      const sent = await sendPayload(buildTextPayload(recipient, fallbackText), fetchImpl, options);
      return {
        ...sent,
        fallback: 'text',
        interactiveError: `${listError.message}; ${buttonError.message}`,
      };
    }
  }
}

module.exports = {
  recipientFromMessage,
  buildTextPayload,
  buildMenuPayload,
  buildMenuButtonPayloads,
  buildCtaPayload,
  sendPayload,
  sendWithTextFallback,
  sendMenuButtons,
  sendMenuWithFallback,
  verifyWebhookRequest,
};
