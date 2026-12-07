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

const router = express.Router();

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

module.exports = router;
module.exports.menuItems = menuItems;
