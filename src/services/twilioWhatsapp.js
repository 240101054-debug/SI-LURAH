const crypto = require('node:crypto');
const config = require('../config/env');

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildTwimlMessage(body) {
  if (!body) return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(body)}</Message></Response>`;
}

function computeTwilioSignature(authToken, publicWebhookUrl, params = {}) {
  let data = String(publicWebhookUrl || '');
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    if (Array.isArray(value)) {
      for (const item of value) data += `${key}${item}`;
    } else if (value !== undefined && value !== null) {
      data += `${key}${value}`;
    }
  }
  return crypto.createHmac('sha1', String(authToken || '')).update(data).digest('base64');
}

function verifyTwilioSignature(signatureHeader, params = {}) {
  if (!config.twilio.authToken || !config.twilio.publicWebhookUrl || !signatureHeader) return false;
  const expected = computeTwilioSignature(
    config.twilio.authToken,
    config.twilio.publicWebhookUrl,
    params,
  );
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(String(signatureHeader));
  return expectedBuffer.length === actualBuffer.length
    && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

function normalizeWhatsAppPhone(from) {
  return String(from || '').replace(/^whatsapp:/i, '').replace(/\D/g, '');
}

module.exports = {
  escapeXml,
  buildTwimlMessage,
  computeTwilioSignature,
  verifyTwilioSignature,
  normalizeWhatsAppPhone,
};
