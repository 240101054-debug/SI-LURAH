const crypto = require('node:crypto');
const config = require('../config/env');

function parseKey(value) {
  if (!value) return null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) return Buffer.from(value, 'hex');
  const decoded = Buffer.from(value, 'base64');
  return decoded.length === 32 ? decoded : null;
}

function hasEncryptionKey() {
  return Boolean(parseKey(config.encryptionKey));
}

function hashText(value) {
  if (value === null || value === undefined || value === '') return null;
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

// Format: iv(12) + authTag(16) + ciphertext, disimpan sebagai VARBINARY.
function encryptText(value) {
  if (value === null || value === undefined || value === '') return null;
  const key = parseKey(config.encryptionKey);
  if (!key) {
    const error = new Error('ENCRYPTION_KEY belum diatur dengan benar.');
    error.code = 'ENCRYPTION_KEY_MISSING';
    throw error;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

function decryptText(payload) {
  if (!payload) return null;
  const key = parseKey(config.encryptionKey);
  if (!key) {
    const error = new Error('ENCRYPTION_KEY belum diatur dengan benar.');
    error.code = 'ENCRYPTION_KEY_MISSING';
    throw error;
  }
  const buffer = Buffer.from(payload);
  const iv = buffer.subarray(0, 12);
  const authTag = buffer.subarray(12, 28);
  const ciphertext = buffer.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

module.exports = {
  hasEncryptionKey,
  hashText,
  encryptText,
  decryptText,
  hashNik: hashText,
  encryptNik: encryptText,
};
