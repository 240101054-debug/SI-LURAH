const crypto = require('node:crypto');
const config = require('../config/env');

function signingReadiness() {
  const checks = [
    { key: 'mode', label: 'Mode TTE', ok: ['mock', 'sandbox', 'production'].includes(config.signing.mode), value: config.signing.mode },
    { key: 'provider', label: 'Penyedia PSrE', ok: Boolean(config.signing.provider), value: config.signing.provider || 'belum dipilih' },
    { key: 'apiUrl', label: 'URL API/modul PSrE', ok: config.signing.mode === 'mock' || Boolean(config.signing.apiUrl), value: config.signing.apiUrl ? 'terisi' : 'belum terisi' },
    { key: 'credential', label: 'Kredensial API', ok: config.signing.mode === 'mock' || Boolean(config.signing.apiKey || (config.signing.clientId && config.signing.clientSecret)), value: config.signing.apiKey || config.signing.clientId ? 'terisi' : 'belum terisi' },
    { key: 'callbackSecret', label: 'Secret callback', ok: config.signing.mode === 'mock' || Boolean(config.signing.callbackSecret), value: config.signing.callbackSecret ? 'terisi' : 'belum terisi' },
    { key: 'callbackUrl', label: 'URL callback HTTPS', ok: config.signing.mode === 'mock' || /^https:\/\//.test(config.signing.callbackUrl), value: config.signing.callbackUrl || 'belum terisi' },
  ];
  return {
    mode: config.signing.mode,
    provider: config.signing.provider,
    ready: checks.every((check) => check.ok),
    checks,
  };
}

async function startSigning({ transactionId, application, official, unsignedSha256 }) {
  if (config.signing.mode === 'mock') {
    return {
      providerTransactionId: transactionId,
      signingUrl: `/admin/tte/${transactionId}/simulasi`,
      status: 'proses',
    };
  }
  const readiness = signingReadiness();
  if (!readiness.ready) {
    const error = new Error('Konfigurasi PSrE belum lengkap.');
    error.code = 'PSRE_NOT_CONFIGURED';
    throw error;
  }

  // Adapter generik. Payload ini disesuaikan dengan dokumentasi modul/API
  // BSrE atau PSrE terpilih setelah akses sandbox resmi diberikan.
  const response = await fetch(config.signing.apiUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(config.signing.apiKey ? { authorization: `Bearer ${config.signing.apiKey}` } : {}),
      ...(config.signing.clientId ? { 'x-client-id': config.signing.clientId } : {}),
      ...(config.signing.clientSecret ? { 'x-client-secret': config.signing.clientSecret } : {}),
    },
    body: JSON.stringify({
      transaction_id: transactionId,
      callback_url: config.signing.callbackUrl,
      document: {
        registration_code: application.registrationCode,
        letter_number: application.letterNumber?.letterNumber || null,
        sha256: unsignedSha256,
      },
      signer: {
        name: official.name,
        position: official.position,
        email: official.certificateEmail || null,
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || `PSrE menolak permintaan (${response.status}).`);
    error.code = payload.code || 'PSRE_REQUEST_FAILED';
    throw error;
  }
  return {
    providerTransactionId: payload.transaction_id || payload.transactionId || transactionId,
    signingUrl: payload.signing_url || payload.signingUrl || payload.authorization_url || null,
    status: 'proses',
    providerPayload: payload,
  };
}

function verifyCallbackSignature(rawBody, signature) {
  if (!config.signing.callbackSecret) return config.signing.mode === 'mock';
  if (!signature || !rawBody) return false;
  const expected = crypto
    .createHmac('sha256', config.signing.callbackSecret)
    .update(rawBody)
    .digest('hex');
  const provided = String(signature).replace(/^sha256=/, '');
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}

async function downloadSignedPdf(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('URL PDF final harus HTTPS.');
  if (
    config.signing.signedPdfHostAllowlist.length
    && !config.signing.signedPdfHostAllowlist.includes(parsed.hostname.toLowerCase())
  ) {
    throw new Error('Host PDF final tidak termasuk daftar yang diizinkan.');
  }
  const response = await fetch(parsed);
  if (!response.ok) throw new Error(`Unduhan PDF final gagal (${response.status}).`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > 20 * 1024 * 1024) throw new Error('PDF final melebihi batas 20 MB.');
  return buffer;
}

module.exports = {
  signingReadiness,
  startSigning,
  verifyCallbackSignature,
  downloadSignedPdf,
};
