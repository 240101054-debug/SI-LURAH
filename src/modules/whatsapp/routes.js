const express = require('express');
const crypto = require('node:crypto');
const config = require('../../config/env');
const store = require('../../repositories/store');
const {
  menuItems,
  welcomeText,
  buildMenuListMessage,
  buildTextMessage,
  buildCtaUrlMessage,
  sendPayload,
  markAsRead,
  verifyWebhookSignature,
  findMenuChoice,
} = require('../../services/whatsappCloud');
const { answerQuestion } = require('../../services/aiAssistant');
const {
  buildTwimlMessage,
  verifyTwilioSignature,
  normalizeWhatsAppPhone,
} = require('../../services/twilioWhatsapp');
const dialog360 = require('../../services/dialog360Whatsapp');
const kapso = require('../../services/kapsoWhatsapp');

const router = express.Router();

function normalizePhone(value) {
  let phone = String(value || '').replace(/\D/g, '');
  if (phone.startsWith('0')) phone = `62${phone.slice(1)}`;
  return phone;
}

function phoneHash(phone) {
  return crypto.createHash('sha256').update(String(phone || '')).digest('hex');
}

function extractChoice(message) {
  if (message.type === 'interactive') {
    return message.interactive?.list_reply?.id
      || message.interactive?.button_reply?.id
      || message.interactive?.list_reply?.title
      || message.interactive?.button_reply?.title
      || '';
  }
  if (message.type === 'button') {
    return message.button?.payload || message.button?.text || '';
  }
  if (message.type === 'text') return message.text?.body || '';
  return '';
}

async function handleIncomingMessage(message) {
  const from = message.from;
  const input = extractChoice(message).trim();
  const registrationMatch = input.toUpperCase().match(/SKL-[A-Z0-9]{4}-[A-Z0-9]{4}/);
  const choice = registrationMatch ? null : findMenuChoice(input);
  const aiAnswer = !registrationMatch && input ? await answerQuestion(input) : null;
  const isNew = await store.recordChatbotMessage({
    messageId: message.id,
    phoneHash: phoneHash(from),
    eventType: message.type || 'unknown',
    menuChoice: registrationMatch ? 'cek_status_kode' : aiAnswer?.intent || choice?.id || null,
  });
  if (!isNew) return { duplicate: true };

  await markAsRead(message.id).catch(() => {});

  if (registrationMatch) {
    const result = await store.findStatus(registrationMatch[0], from);
    const body = result
      ? [
        'Status permohonan SIKELURAH',
        '',
        `Jenis layanan: ${result.serviceName}`,
        `Kode registrasi: ${result.registrationCode}`,
        `Status: ${result.statusLabel}`,
        `Dokumen persyaratan: ${result.documentCount} file`,
        '',
        `Detail: ${config.appUrl}/cek-status`,
      ].join('\n')
      : 'Kode registrasi tidak ditemukan untuk nomor WhatsApp ini. Periksa kembali kode Anda atau ketik MENU.';
    const sent = await sendPayload(buildTextMessage(from, body));
    return { action: 'status', sent };
  }

  if (aiAnswer && aiAnswer.intent !== 'menu' && aiAnswer.intent !== 'unknown') {
    if (aiAnswer.path) {
      const sent = await sendPayload(buildCtaUrlMessage(from, {
        title: aiAnswer.title,
        path: aiAnswer.path,
        body: aiAnswer.text,
      }));
      return { action: aiAnswer.intent, ai: aiAnswer, sent };
    }
    const sent = await sendPayload(buildTextMessage(from, aiAnswer.text));
    return { action: aiAnswer.intent, ai: aiAnswer, sent };
  }

  if (choice && !/^(menu|halo|hai|mulai)$/i.test(input)) {
    const sent = await sendPayload(buildCtaUrlMessage(from, choice));
    return { action: choice.id, sent };
  }

  const sent = await sendPayload(buildMenuListMessage(from));
  return { action: 'menu', ai: aiAnswer, sent };
}


router.get('/bot-whatsapp', (req, res) => {
  res.render('pages/whatsapp-simulator', {
    title: 'Bot WhatsApp',
    menuItems: menuItems.map((item) => ({ id: item.id, title: item.title, path: item.path })),
  });
});

router.get('/coba-bot-wa', (req, res) => {
  res.render('pages/whatsapp-sandbox-register', {
    title: 'Coba Bot WhatsApp',
  });
});

router.post('/api/bot-whatsapp/sandbox-register', async (req, res, next) => {
  try {
    if (config.dialog360.mode === 'off') {
      return res.status(404).json({ ok: false, message: '360Dialog WhatsApp Sandbox nonaktif.' });
    }
    const phone = normalizePhone(req.body?.phone);
    const apiKey = String(req.body?.apiKey || '').trim();
    if (!/^62\d{8,13}$/.test(phone)) {
      return res.status(400).json({ ok: false, message: 'Nomor WhatsApp tidak valid. Gunakan nomor Indonesia yang aktif.' });
    }
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(apiKey)) {
      return res.status(400).json({ ok: false, message: 'API key sandbox tidak valid. Salin API key dari balasan 360Dialog setelah mengirim START.' });
    }
    const webhookUrl = `${config.appUrl}/webhooks/360dialog/whatsapp`;
    if (config.dialog360.mode === 'sandbox') {
      await dialog360.setWebhook(webhookUrl, { apiKey });
    }
    await store.saveSandboxTester({ phoneHash: phoneHash(phone), apiKey });
    return res.json({
      ok: true,
      message: 'Berhasil terhubung. Sekarang kirim MENU ke nomor sandbox 360Dialog +55 11 4673-3492 dari WhatsApp kamu.',
    });
  } catch (error) {
    if (error.code === 'ENCRYPTION_KEY_MISSING') {
      return res.status(503).json({ ok: false, message: 'Server belum siap menyimpan API key sandbox secara terenkripsi.' });
    }
    if (error.status) {
      return res.status(400).json({ ok: false, message: 'API key ditolak 360Dialog. Pastikan kamu mengirim START dari nomor yang sama dan menyalin API key terbaru.' });
    }
    return next(error);
  }
});

router.post('/api/bot-whatsapp/simulator', async (req, res, next) => {
  try {
    const input = String(req.body?.message || '').trim().slice(0, 1000);
    if (!input) {
      return res.status(400).json({ ok: false, reply: 'Pesan tidak boleh kosong.' });
    }

    const registrationMatch = input.toUpperCase().match(/SKL-[A-Z0-9]{4}-[A-Z0-9]{4}/);
    if (registrationMatch) {
      const phone = String(req.body?.phone || '').replace(/\D/g, '');
      const result = phone ? await store.findStatus(registrationMatch[0], phone) : null;
      return res.json({
        ok: true,
        intent: 'cek_status_kode',
        reply: result
          ? `Status permohonan ${result.registrationCode}\nJenis layanan: ${result.serviceName}\nStatus: ${result.statusLabel}\nDokumen persyaratan: ${result.documentCount} file`
          : 'Untuk mengecek kode SKL melalui bot, nomor WhatsApp pengirim harus sama dengan nomor saat pengajuan. Di simulator, gunakan halaman Cek Status untuk memasukkan kode dan nomor WhatsApp.',
        path: '/cek-status',
        title: 'Cek Status Permohonan',
      });
    }

    const aiAnswer = await answerQuestion(input);
    return res.json({
      ok: true,
      intent: aiAnswer.intent,
      reply: aiAnswer.text,
      path: aiAnswer.path,
      title: aiAnswer.title,
      menu: aiAnswer.intent === 'menu' || aiAnswer.intent === 'unknown'
        ? menuItems.map((item) => ({ id: item.id, title: item.title, path: item.path }))
        : [],
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && config.whatsapp.verifyToken && token === config.whatsapp.verifyToken) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

router.post('/webhooks/whatsapp', async (req, res, next) => {
  try {
    // Format sederhana untuk pengujian lokal lama: { "text": "1" }.
    if (config.whatsapp.mode === 'mock' && !req.body?.entry) {
      const input = String(req.body?.text || req.body?.message || '').trim();
      const aiAnswer = await answerQuestion(input);
      if (aiAnswer.intent === 'menu' || aiAnswer.intent === 'unknown') {
        return res.json({
          ok: true, mode: 'mock', reply: aiAnswer.text, ai: aiAnswer,
          payload: buildMenuListMessage('6280000000000'),
        });
      }
      return res.json({
        ok: true,
        mode: 'mock',
        reply: aiAnswer.text,
        ai: aiAnswer,
        payload: aiAnswer.path
          ? buildCtaUrlMessage('6280000000000', { title: aiAnswer.title, path: aiAnswer.path, body: aiAnswer.text })
          : buildTextMessage('6280000000000', aiAnswer.text),
      });
    }

    if (config.whatsapp.mode === 'production') {
      if (!config.whatsapp.appSecret) {
        return res.status(503).json({ ok: false, message: 'META_APP_SECRET belum diatur.' });
      }
      if (!verifyWebhookSignature(req.rawBody, req.get('x-hub-signature-256'))) {
        return res.sendStatus(403);
      }
    }

    const actions = [];
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        for (const status of value.statuses || []) {
          await store.updateDeliveryStatus(status.id, status.status);
          actions.push({ action: 'delivery_status', status: status.status });
        }
        for (const message of value.messages || []) {
          actions.push(await handleIncomingMessage(message));
        }
      }
    }

    // Meta mengharapkan 200 agar webhook tidak dikirim ulang terus-menerus.
    // Di mode mock, actions dikembalikan untuk pengujian lokal.
    if (config.whatsapp.mode === 'mock') {
      return res.json({ ok: true, mode: 'mock', actions });
    }
    return res.sendStatus(200);
  } catch (error) {
    return next(error);
  }
});

async function handleSandboxMessage(message, value, provider = '360dialog') {
  const providerService = provider === 'kapso' ? kapso : dialog360;
  const recipient = providerService.recipientFromMessage(message, value);
  const senderIdentity = recipient.to || recipient.recipient || '';
  const input = extractChoice(message).trim().slice(0, 1000);
  const registrationMatch = input.toUpperCase().match(/SKL-[A-Z0-9]{4}-[A-Z0-9]{4}/);
  const choice = registrationMatch ? null : findMenuChoice(input);
  const aiAnswer = registrationMatch ? null : await answerQuestion(input || 'MENU');
  const intent = registrationMatch
    ? 'cek_status_kode'
    : (/^menu_[1-6]$/i.test(input) && choice ? choice.id : aiAnswer.intent);
  const messageId = String(message.id || '').trim() || `${provider}-mock-${crypto.randomUUID()}`;

  const isNew = await store.recordChatbotMessage({
    messageId,
    phoneHash: phoneHash(senderIdentity),
    eventType: `${provider}_${message.type || 'unknown'}`,
    menuChoice: intent,
  });
  if (!isNew) return { action: 'duplicate', duplicate: true };

  if (!senderIdentity) {
    return { action: intent, skipped: true, reason: 'recipient_not_found' };
  }

  const testerApiKey = provider === '360dialog' && recipient.to
    ? await store.findSandboxTesterApiKey(phoneHash(normalizePhone(recipient.to)))
    : null;
  const sendOptions = testerApiKey ? { apiKey: testerApiKey } : {};

  if (registrationMatch) {
    // Cek status hanya aman bila pengirim berupa nomor telepon yang sama dengan
    // nomor saat pengajuan. BSUID tidak dipakai untuk mencocokkan nomor WhatsApp.
    const result = recipient.to
      ? await store.findStatus(registrationMatch[0], recipient.to)
      : null;
    const body = result
      ? [
        'Status permohonan SIKELURAH',
        '',
        `Jenis layanan: ${result.serviceName}`,
        `Kode registrasi: ${result.registrationCode}`,
        `Status: ${result.statusLabel}`,
        `Dokumen persyaratan: ${result.documentCount} file`,
        '',
        `Detail: ${config.appUrl}/cek-status`,
      ].join('\n')
      : 'Kode registrasi tidak ditemukan untuk nomor WhatsApp ini. Periksa kembali kode Anda atau ketik MENU.';
    const sent = await providerService.sendPayload(providerService.buildTextPayload(recipient, body), fetch, sendOptions);
    return { action: 'status', sent };
  }

  if (choice && /^menu_[1-6]$/i.test(input)) {
    const fallbackText = `Silakan buka halaman ${choice.title} SIKELURAH Kalurahan Kanigoro:\n${config.appUrl}${choice.path}`;
    const sent = await providerService.sendWithTextFallback(
      providerService.buildCtaPayload(recipient, choice),
      fallbackText,
      fetch,
      sendOptions,
    );
    return { action: choice.id, sent };
  }

  if (aiAnswer.intent === 'menu' || aiAnswer.intent === 'unknown') {
    const sent = await providerService.sendMenuWithFallback(recipient, welcomeText, fetch, sendOptions);
    return { action: 'menu', ai: aiAnswer, sent };
  }

  if (aiAnswer.path) {
    const fallbackText = `${aiAnswer.text}\n\nBuka layanan: ${config.appUrl}${aiAnswer.path}`;
    const sent = await providerService.sendWithTextFallback(
      providerService.buildCtaPayload(recipient, {
        title: aiAnswer.title,
        path: aiAnswer.path,
        body: aiAnswer.text,
      }),
      fallbackText,
      fetch,
      sendOptions,
    );
    return { action: aiAnswer.intent, ai: aiAnswer, sent };
  }

  if (choice && !/^(menu|halo|hai|mulai)$/i.test(input)) {
    const fallbackText = `Silakan buka halaman ${choice.title} SIKELURAH Kalurahan Kanigoro:\n${config.appUrl}${choice.path}`;
    const sent = await providerService.sendWithTextFallback(
      providerService.buildCtaPayload(recipient, choice),
      fallbackText,
      fetch,
      sendOptions,
    );
    return { action: choice.id, sent };
  }

  const sent = await providerService.sendPayload(providerService.buildTextPayload(recipient, aiAnswer.text), fetch, sendOptions);
  return { action: aiAnswer.intent, ai: aiAnswer, sent };
}

router.post('/webhooks/360dialog/whatsapp', async (req, res, next) => {
  try {
    if (config.dialog360.mode === 'off') {
      return res.status(404).json({ ok: false, message: '360Dialog WhatsApp Sandbox nonaktif.' });
    }
    if (!['mock', 'sandbox'].includes(config.dialog360.mode)) {
      return res.status(503).json({ ok: false, message: 'D360_MODE harus mock, sandbox, atau off.' });
    }
    if (config.dialog360.mode === 'sandbox' && !config.dialog360.apiKey) {
      return res.status(503).json({
        ok: false,
        message: 'Konfigurasi 360Dialog belum lengkap: D360_API_KEY wajib diatur pada mode sandbox.',
      });
    }
    if (!dialog360.verifyWebhookRequest(req)) {
      return res.status(403).json({ ok: false, message: 'Webhook 360Dialog tidak terverifikasi.' });
    }

    const actions = [];
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        for (const status of value.statuses || []) {
          await store.updateDeliveryStatus(status.id, status.status);
          actions.push({ action: 'delivery_status', status: status.status });
        }
        for (const message of value.messages || []) {
          actions.push(await handleSandboxMessage(message, value, '360dialog'));
        }
      }
    }

    if (config.dialog360.mode === 'mock') {
      return res.json({ ok: true, mode: 'mock', actions });
    }
    return res.sendStatus(200);
  } catch (error) {
    return next(error);
  }
});


router.post('/webhooks/kapso/whatsapp', async (req, res, next) => {
  try {
    if (config.kapso.mode === 'off') {
      return res.status(404).json({ ok: false, message: 'Kapso WhatsApp Sandbox nonaktif.' });
    }
    if (!['mock', 'sandbox'].includes(config.kapso.mode)) {
      return res.status(503).json({ ok: false, message: 'KAPSO_MODE harus mock, sandbox, atau off.' });
    }
    if (config.kapso.mode === 'sandbox'
      && (!config.kapso.apiKey || !config.kapso.phoneNumberId || !config.kapso.webhookSecret)) {
      return res.status(503).json({
        ok: false,
        message: 'Konfigurasi Kapso belum lengkap: KAPSO_API_KEY, KAPSO_PHONE_NUMBER_ID, dan KAPSO_WEBHOOK_SECRET wajib diatur pada mode sandbox.',
      });
    }
    if (!kapso.verifyWebhookRequest(req)) {
      return res.status(403).json({ ok: false, message: 'Webhook Kapso tidak terverifikasi.' });
    }

    const actions = [];
    // Format utama yang dipilih di dashboard Kapso: Raw Meta webhook.
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        for (const status of value.statuses || []) {
          await store.updateDeliveryStatus(status.id, status.status);
          actions.push({ action: 'delivery_status', status: status.status });
        }
        for (const message of value.messages || []) {
          actions.push(await handleSandboxMessage(message, value, 'kapso'));
        }
      }
    }
    // Format event Kapso sandbox: { message, conversation, phone_number_id }.
    // Dukung juga envelope data/batch bila dashboard mengaktifkan buffering.
    if (!actions.length) {
      const envelopes = [];
      if (req.body?.message) envelopes.push(req.body);
      if (req.body?.data?.message) envelopes.push(req.body.data);
      if (Array.isArray(req.body?.data)) envelopes.push(...req.body.data.filter((item) => item?.message));
      for (const envelope of envelopes) {
        const message = envelope.message;
        const value = {
          conversation: envelope.conversation,
          contacts: [{
            wa_id: message.from || envelope.conversation?.phone_number,
            user_id: message.from_user_id || message.user_id
              || envelope.conversation?.business_scoped_user_id
              || envelope.conversation?.parent_business_scoped_user_id,
          }],
        };
        actions.push(await handleSandboxMessage(message, value, 'kapso'));
      }
    }
    console.info('Webhook Kapso diproses:', actions.map((item) => item.action || 'unknown').join(', ') || 'tanpa aksi');

    if (config.kapso.mode === 'mock') {
      return res.json({ ok: true, mode: 'mock', actions });
    }
    return res.sendStatus(200);
  } catch (error) {
    return next(error);
  }
});

router.post('/webhooks/twilio/whatsapp', async (req, res, next) => {
  try {
    if (config.twilio.mode === 'off') {
      return res.status(404).type('text/plain').send('Twilio WhatsApp Sandbox nonaktif.');
    }
    if (config.twilio.mode === 'sandbox') {
      if (!config.twilio.authToken || !config.twilio.publicWebhookUrl) {
        return res.status(503).type('text/plain').send(
          'Konfigurasi Twilio belum lengkap: TWILIO_AUTH_TOKEN dan TWILIO_PUBLIC_WEBHOOK_URL wajib diatur pada mode sandbox.',
        );
      }
      if (!verifyTwilioSignature(req.get('x-twilio-signature'), req.body || {})) {
        return res.status(403).type('text/plain').send('Signature Twilio tidak valid.');
      }
    } else if (config.twilio.mode !== 'mock') {
      return res.status(503).type('text/plain').send('TWILIO_MODE harus mock, sandbox, atau off.');
    }

    const input = String(req.body?.Body || '').trim().slice(0, 1000);
    const from = normalizeWhatsAppPhone(req.body?.From);
    const messageId = String(req.body?.MessageSid || req.body?.SmsMessageSid || '').trim()
      || `twilio-mock-${crypto.randomUUID()}`;
    const registrationMatch = input.toUpperCase().match(/SKL-[A-Z0-9]{4}-[A-Z0-9]{4}/);
    const aiAnswer = registrationMatch ? null : await answerQuestion(input || 'MENU');
    const intent = registrationMatch ? 'cek_status_kode' : aiAnswer.intent;

    const isNew = await store.recordChatbotMessage({
      messageId,
      phoneHash: phoneHash(from),
      eventType: 'twilio_whatsapp',
      menuChoice: intent,
    });
    res.type('text/xml');
    if (!isNew) return res.status(200).send(buildTwimlMessage(''));

    let reply;
    if (registrationMatch) {
      const result = from ? await store.findStatus(registrationMatch[0], from) : null;
      reply = result
        ? [
          'Status permohonan SIKELURAH',
          '',
          `Jenis layanan: ${result.serviceName}`,
          `Kode registrasi: ${result.registrationCode}`,
          `Status: ${result.statusLabel}`,
          `Dokumen persyaratan: ${result.documentCount} file`,
          '',
          `Detail: ${config.appUrl}/cek-status`,
        ].join('\n')
        : 'Kode registrasi tidak ditemukan untuk nomor WhatsApp ini. Periksa kembali kode Anda atau ketik MENU.';
    } else if (aiAnswer.intent === 'menu' || aiAnswer.intent === 'unknown') {
      reply = welcomeText;
    } else {
      reply = aiAnswer.text;
      if (aiAnswer.path) reply += `\n\nBuka layanan: ${config.appUrl}${aiAnswer.path}`;
    }

    return res.status(200).send(buildTwimlMessage(reply));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
module.exports.menuItems = menuItems;
