#!/usr/bin/env node
const config = require('../src/config/env');
const { setWebhook, validateWebhookUrl } = require('../src/services/dialog360Whatsapp');

async function main() {
  const webhookUrl = process.argv[2];
  if (!webhookUrl) {
    console.error('Pemakaian: npm run d360:webhook -- https://alamat-tunnel/webhooks/360dialog/whatsapp');
    process.exitCode = 1;
    return;
  }
  const validUrl = validateWebhookUrl(webhookUrl);
  if (!config.dialog360.apiKey) {
    console.error('D360_API_KEY belum diatur di .env. API key tidak ditampilkan oleh script ini.');
    process.exitCode = 1;
    return;
  }
  const result = await setWebhook(validUrl);
  console.log(`Webhook 360Dialog Sandbox berhasil diatur ke ${result.url}`);
  if (config.dialog360.webhookSecret) {
    console.log('Header autentikasi webhook dari D360_WEBHOOK_SECRET ikut dikonfigurasi.');
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Gagal mengatur webhook 360Dialog: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main };
