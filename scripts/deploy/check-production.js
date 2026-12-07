const fs = require('node:fs');
const path = require('node:path');

const envPath = path.resolve(process.argv[2] || '.env.production');
if (!fs.existsSync(envPath)) {
  console.error(`File tidak ditemukan: ${envPath}`);
  process.exit(1);
}

const values = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match) values[match[1]] = match[2].trim();
}

const problems = [];
const warnings = [];
function required(key) {
  if (!values[key] || values[key].startsWith('ganti-') || values[key].includes('example')) {
    problems.push(`${key} belum diisi dengan nilai production.`);
  }
}

[
  'APP_URL', 'SIKELURAH_DOMAIN', 'ACME_EMAIL', 'DB_PASSWORD',
  'MYSQL_ROOT_PASSWORD', 'ENCRYPTION_KEY',
].forEach(required);

if (values.APP_URL && !values.APP_URL.startsWith('https://')) problems.push('APP_URL harus HTTPS.');
if (values.APP_URL && values.SIKELURAH_DOMAIN && !values.APP_URL.includes(values.SIKELURAH_DOMAIN)) {
  problems.push('APP_URL dan SIKELURAH_DOMAIN tidak sama.');
}
if (values.ENCRYPTION_KEY && !/^[a-f0-9]{64}$/i.test(values.ENCRYPTION_KEY)) {
  problems.push('ENCRYPTION_KEY harus 64 karakter hex.');
}
if ((values.DB_PASSWORD || '').length < 20) problems.push('DB_PASSWORD minimal 20 karakter.');
if ((values.MYSQL_ROOT_PASSWORD || '').length < 20) problems.push('MYSQL_ROOT_PASSWORD minimal 20 karakter.');
if (values.DB_PASSWORD && values.DB_PASSWORD === values.MYSQL_ROOT_PASSWORD) {
  problems.push('Password database aplikasi dan root tidak boleh sama.');
}
if (values.WHATSAPP_MODE === 'production') {
  ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'META_APP_SECRET']
    .forEach((key) => { if (!values[key]) problems.push(`${key} wajib untuk WhatsApp production.`); });
} else {
  warnings.push('WhatsApp belum production; notifikasi dan webhook live belum aktif.');
}
if (values.SIGNING_MODE === 'production') {
  ['SIGNING_API_URL', 'SIGNING_CALLBACK_SECRET', 'SIGNING_CALLBACK_URL']
    .forEach((key) => { if (!values[key]) problems.push(`${key} wajib untuk TTE production.`); });
  if (!values.SIGNING_API_KEY && !(values.SIGNING_CLIENT_ID && values.SIGNING_CLIENT_SECRET)) {
    problems.push('Kredensial API PSrE belum lengkap.');
  }
} else {
  warnings.push('TTE belum production; dokumen tetap draft/simulasi dan tidak sah.');
}

warnings.forEach((warning) => console.warn(`PERINGATAN: ${warning}`));
if (problems.length) {
  problems.forEach((problem) => console.error(`MASALAH: ${problem}`));
  process.exit(1);
}
console.log('Konfigurasi production dasar siap.');
