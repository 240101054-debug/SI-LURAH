const path = require('node:path');
require('dotenv').config();

const projectRoot = path.join(__dirname, '../..');

module.exports = {
  appEnv: process.env.APP_ENV || 'development',
  appUrl: (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
  port: Number(process.env.PORT || 3000),
  // mysql = penyimpanan persisten. memory hanya untuk demo/pengujian tanpa database.
  dataStore: process.env.DATA_STORE || 'mysql',
  downloadTokenTtlMinutes: Number(process.env.DOWNLOAD_TOKEN_TTL_MINUTES || 30),
  upload: {
    dir: path.resolve(projectRoot, process.env.UPLOAD_DIR || 'storage-private/uploads'),
    draftDir: path.resolve(projectRoot, process.env.DRAFT_DIR || 'storage-private/drafts'),
    complaintDir: path.resolve(projectRoot, process.env.COMPLAINT_DIR || 'storage-private/complaints'),
    finalDir: path.resolve(projectRoot, process.env.FINAL_DIR || 'storage-private/final'),
    signatureDir: path.resolve(projectRoot, process.env.SIGNATURE_DIR || 'storage-private/signatures'),
    maxFileMb: Number(process.env.MAX_UPLOAD_MB || 5),
    maxFiles: Number(process.env.MAX_UPLOAD_FILES || 5),
  },
  encryptionKey: process.env.ENCRYPTION_KEY || '',
  admin: {
    sessionTtlHours: Number(process.env.ADMIN_SESSION_TTL_HOURS || 12),
    demoEmail: process.env.ADMIN_DEMO_EMAIL || 'admin@sikelurah.local',
    demoPassword: process.env.ADMIN_DEMO_PASSWORD || 'admin123',
  },
  whatsapp: {
    mode: process.env.WHATSAPP_MODE || 'mock', // mock | production | off
    token: process.env.WHATSAPP_TOKEN || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || '',
    appSecret: process.env.META_APP_SECRET || '',
    graphApiVersion: process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0',
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'id',
    applicationTemplate: process.env.WHATSAPP_APPLICATION_TEMPLATE || '',
    letterCompletedTemplate: process.env.WHATSAPP_LETTER_COMPLETED_TEMPLATE || '',
    officerPhone: process.env.WHATSAPP_OFFICER_PHONE || '',
  },
  twilio: {
    mode: process.env.TWILIO_MODE || 'mock', // mock | sandbox | off
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    publicWebhookUrl: process.env.TWILIO_PUBLIC_WEBHOOK_URL || '',
  },
  dialog360: {
    mode: process.env.D360_MODE || 'mock', // mock | sandbox | off
    apiKey: process.env.D360_API_KEY || '',
    apiBaseUrl: (process.env.D360_API_BASE_URL || 'https://waba-sandbox.360dialog.io/v1').replace(/\/$/, ''),
    webhookSecret: process.env.D360_WEBHOOK_SECRET || '',
  },
  kapso: {
    mode: process.env.KAPSO_MODE || 'mock', // mock | sandbox | off
    apiKey: process.env.KAPSO_API_KEY || '',
    phoneNumberId: process.env.KAPSO_PHONE_NUMBER_ID || '',
    webhookSecret: process.env.KAPSO_WEBHOOK_SECRET || '',
    apiBaseUrl: (process.env.KAPSO_API_BASE_URL || 'https://api.kapso.ai/meta/whatsapp/v24.0').replace(/\/$/, ''),
  },
  ai: {
    mode: process.env.AI_MODE || 'local', // local | api
    apiUrl: process.env.AI_API_URL || '',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || '',
  },
  signing: {
    mode: process.env.SIGNING_MODE || 'mock', // mock | sandbox | production
    provider: process.env.SIGNING_PROVIDER || 'bsre',
    apiUrl: process.env.SIGNING_API_URL || '',
    apiKey: process.env.SIGNING_API_KEY || '',
    clientId: process.env.SIGNING_CLIENT_ID || '',
    clientSecret: process.env.SIGNING_CLIENT_SECRET || '',
    callbackSecret: process.env.SIGNING_CALLBACK_SECRET || '',
    callbackUrl: process.env.SIGNING_CALLBACK_URL || '',
    signedPdfHostAllowlist: (process.env.SIGNING_SIGNED_PDF_HOSTS || '')
      .split(',').map((item) => item.trim().toLowerCase()).filter(Boolean),
    sessionTtlMinutes: Number(process.env.SIGNING_SESSION_TTL_MINUTES || 30),
  },
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'sikelurah',
    user: process.env.DB_USER || 'sikelurah',
    password: process.env.DB_PASSWORD || '',
  },
};
