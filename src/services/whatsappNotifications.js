const config = require('../config/env');
const store = require('../repositories/store');
const {
  buildTextMessage,
  buildTemplateMessage,
  bodyParameters,
  urlButtonParameter,
  sendPayload,
} = require('./whatsappCloud');

async function logNotification(input) {
  try {
    await store.createNotification(input);
  } catch (error) {
    console.error('Gagal mencatat log notifikasi WhatsApp:', error.message);
  }
}

async function notifyApplicationSubmitted({ application, applicant, downloadToken }) {
  if (config.whatsapp.mode === 'off') return { skipped: true };

  const templateName = config.whatsapp.applicationTemplate;
  try {
    let payload;
    if (templateName) {
      payload = buildTemplateMessage(applicant.whatsapp, templateName, [
        bodyParameters([
          applicant.name,
          application.serviceName,
          application.registrationCode,
          application.statusLabel,
        ]),
        urlButtonParameter(0, downloadToken),
      ]);
    } else if (config.whatsapp.mode === 'mock') {
      payload = buildTextMessage(applicant.whatsapp, [
        "Assalamu'alaikum.",
        '',
        'Pengajuan surat Anda telah diterima SIKELURAH Kalurahan Kanigoro.',
        '',
        `Jenis surat: ${application.serviceName}`,
        `Nama: ${applicant.name}`,
        `Kode registrasi: ${application.registrationCode}`,
        `Status: ${application.statusLabel}`,
        '',
        `PDF draft: ${config.appUrl}/unduh/${downloadToken}`,
        `Cek status: ${config.appUrl}/cek-status`,
      ].join('\n'));
    } else {
      await logNotification({
        applicationId: application.id,
        templateName: null,
        status: 'tertunda',
        errorCode: 'TEMPLATE_NOT_CONFIGURED',
      });
      return { skipped: true, reason: 'template_not_configured' };
    }

    const sent = await sendPayload(payload);
    await logNotification({
      applicationId: application.id,
      templateName: templateName || 'mock_text',
      status: 'terkirim',
      externalMessageId: sent.id,
    });
    return sent;
  } catch (error) {
    await logNotification({
      applicationId: application.id,
      templateName: templateName || null,
      status: 'gagal',
      errorCode: error.code || 'WHATSAPP_SEND_FAILED',
    });
    return { ok: false, error };
  }
}

// Dipakai dashboard admin setelah TTE PSrE berhasil. Template final yang
// dirancang memiliki body: nama, jenis surat, nomor surat, status; serta
// tombol URL Unduh PDF (index 0) dan Lihat Status (index 1).
async function notifyLetterCompleted({
  applicationId,
  whatsapp,
  applicantName,
  serviceName,
  letterNumber,
  downloadToken,
}) {
  const templateName = config.whatsapp.letterCompletedTemplate;
  try {
    let payload;
    if (templateName) {
      payload = buildTemplateMessage(whatsapp, templateName, [
        bodyParameters([applicantName, serviceName, letterNumber, 'Selesai']),
        urlButtonParameter(0, downloadToken),
        urlButtonParameter(1, ''),
      ]);
    } else if (config.whatsapp.mode === 'mock') {
      payload = buildTextMessage(whatsapp, [
        "Assalamu'alaikum.",
        '',
        'Permohonan surat Anda telah selesai diproses.',
        '',
        `Jenis surat: ${serviceName}`,
        `Nama: ${applicantName}`,
        `Nomor surat: ${letterNumber}`,
        'Status: Selesai.',
        '',
        `Unduh PDF: ${config.appUrl}/unduh/${downloadToken}`,
        `Lihat status: ${config.appUrl}/cek-status`,
        `Hubungi petugas: ${config.appUrl}/kontak`,
      ].join('\n'));
    } else {
      await logNotification({
        applicationId,
        templateName: null,
        status: 'tertunda',
        errorCode: 'TEMPLATE_NOT_CONFIGURED',
      });
      return { skipped: true, reason: 'template_not_configured' };
    }

    const sent = await sendPayload(payload);
    await logNotification({
      applicationId,
      templateName: templateName || 'mock_text',
      status: 'terkirim',
      externalMessageId: sent.id,
    });
    return sent;
  } catch (error) {
    await logNotification({
      applicationId,
      templateName: templateName || null,
      status: 'gagal',
      errorCode: error.code || 'WHATSAPP_SEND_FAILED',
    });
    return { ok: false, error };
  }
}

module.exports = { notifyApplicationSubmitted, notifyLetterCompleted };
