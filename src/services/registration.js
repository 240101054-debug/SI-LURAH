const crypto = require('node:crypto');

function randomCode(length = 8) {
  // Hindari karakter yang mudah tertukar saat dibaca warga.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += alphabet[crypto.randomInt(alphabet.length)];
  }
  return result;
}

function createRegistrationCode() {
  return `SKL-${randomCode(4)}-${randomCode(4)}`;
}

function createComplaintCode() {
  return `PGD-${randomCode(4)}-${randomCode(4)}`;
}

function createDownloadToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function normalizeWhatsapp(value = '') {
  const digits = String(value).replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

module.exports = {
  createRegistrationCode,
  createComplaintCode,
  createDownloadToken,
  hashToken,
  normalizeWhatsapp,
};
