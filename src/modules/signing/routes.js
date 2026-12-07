const express = require('express');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const path = require('node:path');
const config = require('../../config/env');
const adminStore = require('../../repositories/adminStore');
const store = require('../../repositories/store');
const {
  verifyCallbackSignature,
  downloadSignedPdf,
} = require('../../services/psreSigning');
const { notifyLetterCompleted } = require('../../services/whatsappNotifications');

const router = express.Router();

function hash(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

router.post('/webhooks/psre', async (req, res, next) => {
  try {
    const signature = req.get('x-sikelurah-signature') || req.get('x-psre-signature');
    if (!verifyCallbackSignature(req.rawBody, signature)) {
      return res.status(401).json({ ok: false, error: 'invalid_signature' });
    }
    if (config.signing.mode !== 'production') {
      return res.status(409).json({ ok: false, error: 'signing_not_production' });
    }

    const transactionId = req.body.transaction_id || req.body.transactionId;
    const status = String(req.body.status || '').toLowerCase();
    if (!transactionId) return res.status(400).json({ ok: false, error: 'transaction_required' });

    if (['failed', 'gagal', 'rejected', 'expired'].includes(status)) {
      await adminStore.failSigningRequest(
        transactionId,
        req.body.failure_reason || req.body.message || 'TTE gagal dari PSrE.',
      );
      return res.json({ ok: true, status: 'gagal' });
    }
    if (!['success', 'succeeded', 'completed', 'berhasil'].includes(status)) {
      return res.json({ ok: true, status: 'proses' });
    }

    let signedPdf;
    if (req.body.signed_pdf_base64) {
      signedPdf = Buffer.from(req.body.signed_pdf_base64, 'base64');
    } else if (req.body.signed_pdf_url) {
      signedPdf = await downloadSignedPdf(req.body.signed_pdf_url);
    } else {
      return res.status(400).json({ ok: false, error: 'signed_pdf_required' });
    }
    if (!signedPdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      return res.status(400).json({ ok: false, error: 'invalid_pdf' });
    }

    const signedStoredName = `final-${crypto.randomUUID()}.pdf`;
    await fsp.mkdir(config.upload.finalDir, { recursive: true });
    await fsp.writeFile(path.join(config.upload.finalDir, signedStoredName), signedPdf, { mode: 0o600 });

    const verificationToken = crypto.randomBytes(32).toString('base64url');
    const completed = await adminStore.completeProductionSigning({
      transactionId,
      signedStoredName,
      signedSha256: hash(signedPdf),
      verificationTokenHash: hash(verificationToken),
      certificateSubject: req.body.certificate_subject || req.body.certificateSubject,
      certificateSerial: req.body.certificate_serial || req.body.certificateSerial,
      signedAt: req.body.signed_at ? new Date(req.body.signed_at) : new Date(),
      providerPayload: {
        transaction_id: transactionId,
        status,
        certificate_subject: req.body.certificate_subject || null,
        certificate_serial: req.body.certificate_serial || null,
        signed_at: req.body.signed_at || null,
      },
    });
    if (!completed) {
      await fsp.rm(path.join(config.upload.finalDir, signedStoredName), { force: true });
      return res.status(404).json({ ok: false, error: 'signing_request_not_found' });
    }

    if (!completed.alreadyCompleted) {
      const application = await adminStore.getApplication(completed.applicationId);
      const downloadToken = crypto.randomBytes(32).toString('base64url');
      await store.createDownloadToken({
        tokenHash: hash(downloadToken),
        applicationId: completed.applicationId,
        letterDocumentId: completed.letterDocumentId,
        registrationCode: completed.registrationCode,
        storedName: signedStoredName,
        kind: 'final',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60000),
      });
      await notifyLetterCompleted({
        applicationId: completed.applicationId,
        whatsapp: application.whatsapp,
        applicantName: application.applicantName,
        serviceName: application.serviceName,
        letterNumber: application.letterNumber?.letterNumber || '-',
        downloadToken,
      });
    }

    return res.json({
      ok: true,
      status: 'berhasil',
      verification_url: `${config.appUrl}/verifikasi/${verificationToken}`,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
