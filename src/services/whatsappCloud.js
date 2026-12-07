const crypto = require('node:crypto');
const config = require('../config/env');

const menuItems = [
  { id: 'menu_1', number: '1', title: 'Layanan Administrasi', description: 'Surat domisili, pengantar, usaha, SKTM', path: '/layanan/administrasi' },
  { id: 'menu_2', number: '2', title: 'Layanan Kependudukan', description: 'Informasi KTP, KK, dan pengantar', path: '/layanan/kependudukan' },
  { id: 'menu_3', number: '3', title: 'Informasi Kalurahan', description: 'Profil dan data agregat Kanigoro', path: '/informasi' },
  { id: 'menu_4', number: '4', title: 'Pengaduan Masyarakat', description: 'Sampaikan pengaduan ke kalurahan', path: '/pengaduan' },
  { id: 'menu_5', number: '5', title: 'Cek Status Permohonan', description: 'Pantau pengajuan dengan kode registrasi', path: '/cek-status' },
  { id: 'menu_6', number: '6', title: 'Hubungi Petugas', description: 'Kontak dan bantuan petugas', path: '/kontak' },
];

const welcomeText = [
  "Assalamu'alaikum, Selamat Datang di SIKELURAH 👋",
  '',
  'Asisten Digital Pelayanan Kalurahan Kanigoro.',
  '',
  'Kami siap membantu Anda mendapatkan informasi dan mengakses layanan kalurahan dengan lebih mudah.',
  '',
  'Silakan pilih layanan yang Anda butuhkan:',
  '1. Layanan Administrasi',
  '2. Layanan Kependudukan',
  '3. Informasi Kalurahan',
  '4. Pengaduan Masyarakat',
  '5. Cek Status Permohonan',
  '6. Hubungi Petugas',
  '',
  'Ketik angka, ketik MENU, pilih tombol, atau tulis kebutuhan Anda, misalnya “saya mau membuat surat domisili”.',
  'Untuk cek status, kirim kode registrasi Anda, misalnya SKL-ABCD-1234.',
].join('\n');

function buildMenuListMessage(to) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      header: { type: 'text', text: 'SIKELURAH Kanigoro' },
      body: { text: welcomeText },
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
  };
}

function buildTextMessage(to, body) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: true, body },
  };
}

function buildCtaUrlMessage(to, item) {
  const url = `${config.appUrl}${item.path}`;
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'cta_url',
      header: { type: 'text', text: item.title },
      body: {
        text: `${item.body || `Silakan buka halaman ${item.title} SIKELURAH Kalurahan Kanigoro melalui tombol berikut.`}\n\n${url}`.slice(0, 1024),
      },
      footer: { text: 'SIKELURAH Kanigoro' },
      action: {
        name: 'cta_url',
        parameters: {
          display_text: 'Buka Layanan',
          url,
        },
      },
    },
  };
}

function buildTemplateMessage(to, templateName, components = []) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: config.whatsapp.templateLanguage },
      components,
    },
  };
}

function bodyParameters(values) {
  return {
    type: 'body',
    parameters: values.map((value) => ({ type: 'text', text: String(value) })),
  };
}

function urlButtonParameter(index, value) {
  return {
    type: 'button',
    sub_type: 'url',
    index: String(index),
    parameters: [{ type: 'text', text: String(value) }],
  };
}

function isConfigured() {
  return Boolean(config.whatsapp.token && config.whatsapp.phoneNumberId);
}

async function sendPayload(payload, fetchImpl = fetch) {
  if (config.whatsapp.mode === 'off') {
    return { ok: false, skipped: true, reason: 'whatsapp_off' };
  }
  if (config.whatsapp.mode === 'mock') {
    return {
      ok: true,
      mock: true,
      id: `mock-${crypto.randomUUID()}`,
      payload,
    };
  }
  if (!isConfigured()) {
    const error = new Error('WHATSAPP_TOKEN dan WHATSAPP_PHONE_NUMBER_ID belum diatur.');
    error.code = 'WHATSAPP_NOT_CONFIGURED';
    throw error;
  }

  const url = `https://graph.facebook.com/${config.whatsapp.graphApiVersion}/${config.whatsapp.phoneNumberId}/messages`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.whatsapp.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `WhatsApp Cloud API gagal (${response.status}).`);
    error.code = data?.error?.code ? `WHATSAPP_${data.error.code}` : 'WHATSAPP_API_ERROR';
    error.status = response.status;
    throw error;
  }
  return { ok: true, id: data?.messages?.[0]?.id || null, data };
}

async function markAsRead(messageId, fetchImpl = fetch) {
  if (config.whatsapp.mode !== 'production' || !isConfigured() || !messageId) {
    return { ok: true, skipped: true };
  }
  const url = `https://graph.facebook.com/${config.whatsapp.graphApiVersion}/${config.whatsapp.phoneNumberId}/messages`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.whatsapp.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    }),
  });
  return { ok: response.ok };
}

function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!config.whatsapp.appSecret) return false;
  if (!rawBody || !signatureHeader) return false;
  const expected = `sha256=${crypto
    .createHmac('sha256', config.whatsapp.appSecret)
    .update(rawBody)
    .digest('hex')}`;
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(String(signatureHeader));
  return expectedBuffer.length === actualBuffer.length
    && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

function findMenuChoice(input = '') {
  const normalized = String(input).trim().toLowerCase();
  const byIdOrNumber = menuItems.find((item) => item.id === normalized || item.number === normalized);
  if (byIdOrNumber) return byIdOrNumber;
  const keywords = [
    ['administrasi', 'menu_1'],
    ['domisili', 'menu_1'],
    ['pengantar', 'menu_1'],
    ['usaha', 'menu_1'],
    ['sktm', 'menu_1'],
    ['kependudukan', 'menu_2'],
    ['ktp', 'menu_2'],
    ['kartu keluarga', 'menu_2'],
    ['informasi', 'menu_3'],
    ['profil', 'menu_3'],
    ['pengaduan', 'menu_4'],
    ['lapor', 'menu_4'],
    ['cek status', 'menu_5'],
    ['status', 'menu_5'],
    ['petugas', 'menu_6'],
    ['kontak', 'menu_6'],
  ];
  const match = keywords.find(([keyword]) => normalized.includes(keyword));
  return match ? menuItems.find((item) => item.id === match[1]) : null;
}

module.exports = {
  menuItems,
  welcomeText,
  buildMenuListMessage,
  buildTextMessage,
  buildCtaUrlMessage,
  buildTemplateMessage,
  bodyParameters,
  urlButtonParameter,
  isConfigured,
  sendPayload,
  markAsRead,
  verifyWebhookSignature,
  findMenuChoice,
};
