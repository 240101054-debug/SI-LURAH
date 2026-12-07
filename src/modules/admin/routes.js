const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const config = require('../../config/env');
const adminStore = require('../../repositories/adminStore');
const { verifyPassword, hashPassword } = require('../../services/passwords');
const { generateDraftLetterPdf } = require('../../services/draftLetterPdf');
const { signingReadiness, startSigning } = require('../../services/psreSigning');
const QRCode = require('qrcode');
const multer = require('multer');
const { importKanigoroWorkbook } = require('../../services/populationImport');
const populationUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const { detectType } = require('../../services/uploadValidation');
fs.mkdirSync(config.upload.signatureDir, { recursive: true });
const signatureUpload = multer({
  storage: multer.diskStorage({
    destination: config.upload.signatureDir,
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `signature-${crypto.randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
});

const router = express.Router();
const loginAttempts = new Map();

const roleLabels = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  carik: 'Carik',
  petugas: 'Petugas',
  pejabat: 'Pejabat',
};

function parseCookies(req) {
  return Object.fromEntries(
    String(req.headers.cookie || '')
      .split(';')
      .map((part) => part.trim().split(/=(.*)/s).slice(0, 2))
      .filter(([key]) => key),
  );
}

function setSessionCookie(res, token) {
  const secure = config.appEnv === 'production' || config.appUrl.startsWith('https://') ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `sikelurah_admin=${token}; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=${config.admin.sessionTtlHours * 3600}${secure}`,
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'sikelurah_admin=; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=0');
}

async function loadSession(req, res, next) {
  try {
    const token = parseCookies(req).sikelurah_admin;
    const session = await adminStore.findSession(token);
    req.adminToken = token;
    req.adminUser = session?.user || null;
    req.csrfToken = session?.csrfToken || '';
    res.locals.adminUser = req.adminUser;
    res.locals.csrfToken = req.csrfToken;
    res.locals.roleLabels = roleLabels;
    res.locals.message = req.query.msg || '';
    next();
  } catch (error) {
    next(error);
  }
}

function requireLogin(req, res, next) {
  if (!req.adminUser) return res.redirect('/admin/login');
  return next();
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.adminUser.role)) {
      return res.status(403).render('admin/forbidden', { title: 'Akses ditolak' });
    }
    return next();
  };
}

function requireCsrf(req, res, next) {
  if (!req.csrfToken || req.body._csrf !== req.csrfToken) {
    return res.status(403).render('admin/forbidden', { title: 'Token keamanan tidak valid' });
  }
  return next();
}

async function signatureForPdf(application) {
  if (!application?.assignedSignatureId) return null;
  const signature = await adminStore.getSignature(application.assignedSignatureId);
  if (!signature) return null;
  let imageBuffer = null;
  if (signature.imageStoredName) {
    const imagePath = path.join(config.upload.signatureDir, path.basename(signature.imageStoredName));
    if (fs.existsSync(imagePath)) imageBuffer = await fsp.readFile(imagePath);
  }
  return { ...signature, imageBuffer };
}

async function regenerateDraft(applicationId) {
  const application = await adminStore.getApplication(applicationId);
  if (!application) return null;
  const verificationToken = crypto.randomBytes(32).toString('base64url');
  const pdf = await generateDraftLetterPdf({
    verificationUrl: `${config.appUrl}/verifikasi/${verificationToken}`,
    service: {
      name: application.serviceName,
      slug: application.serviceSlug,
      templateBody: application.templateBody,
    },
    applicant: {
      name: application.applicantName,
      nik: application.nik || '',
      whatsapp: application.whatsapp,
      address: application.address,
      purpose: application.purpose,
    },
    extraData: application.extraData || {},
    registrationCode: application.registrationCode,
    letterNumber: application.letterNumber?.letterNumber,
    signer: application.assignedOfficialId
      ? { name: application.assignedOfficialName, position: application.assignedOfficialPosition }
      : null,
    signature: await signatureForPdf(application),
  });
  const storedName = `draft-${crypto.randomUUID()}.pdf`;
  await fsp.mkdir(config.upload.draftDir, { recursive: true });
  await fsp.writeFile(path.join(config.upload.draftDir, storedName), pdf, { mode: 0o600 });
  return adminStore.addDraftVersion(application.id, {
    storedName,
    sha256: crypto.createHash('sha256').update(pdf).digest('hex'),
    verificationTokenHash: crypto.createHash('sha256').update(verificationToken).digest('hex'),
  });
}

async function saveSignatureImage(req) {
  if (!req.file) return null;
  const buffer = await fsp.readFile(req.file.path);
  const type = detectType(buffer);
  if (!['jpg', 'png'].includes(type)) {
    await fsp.unlink(req.file.path).catch(() => {});
    const error = new Error('Gambar tanda tangan harus JPG atau PNG valid.');
    error.code = 'INVALID_SIGNATURE_IMAGE';
    throw error;
  }
  return req.file.filename;
}

function signatureFields(req, imageStoredName) {
  return {
    officialId: Number(req.body.officialId),
    label: String(req.body.label || '').trim(),
    signatureType: ['qr', 'qr_dengan_gambar', 'gambar'].includes(req.body.signatureType)
      ? req.body.signatureType
      : 'qr',
    qrText: String(req.body.qrText || '').trim(),
    imageStoredName,
    isDefault: req.body.isDefault === 'yes',
    isActive: req.body.isActive === 'yes',
    createdBy: req.adminUser.id,
  };
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

async function audit(req, action, objectType, objectId, summary) {
  await adminStore.audit({
    userId: req.adminUser?.id,
    action,
    objectType,
    objectId,
    summary,
    ipAddress: req.ip,
  }).catch((error) => console.error('Audit log gagal:', error.message));
}

router.use('/admin', loadSession);

router.get('/admin/login', (req, res) => {
  if (req.adminUser) return res.redirect('/admin');
  return res.render('admin/login', {
    title: 'Login Petugas',
    error: '',
    demoMode: config.dataStore === 'memory',
    demoEmail: config.admin.demoEmail,
  });
});

router.post('/admin/login', asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const attemptKey = `${req.ip}:${email}`;
  const attempt = loginAttempts.get(attemptKey) || { count: 0, blockedUntil: 0 };
  if (attempt.blockedUntil > Date.now()) {
    return res.status(429).render('admin/login', {
      title: 'Login Petugas',
      error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.',
      demoMode: config.dataStore === 'memory',
      demoEmail: config.admin.demoEmail,
    });
  }

  const user = await adminStore.findUserByEmail(email);
  const valid = user && await verifyPassword(password, user.passwordHash);
  if (!valid) {
    attempt.count += 1;
    if (attempt.count >= 5) {
      attempt.blockedUntil = Date.now() + 15 * 60 * 1000;
      attempt.count = 0;
    }
    loginAttempts.set(attemptKey, attempt);
    return res.status(401).render('admin/login', {
      title: 'Login Petugas',
      error: 'Email atau kata sandi tidak benar.',
      demoMode: config.dataStore === 'memory',
      demoEmail: config.admin.demoEmail,
    });
  }

  loginAttempts.delete(attemptKey);
  const token = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  await adminStore.createSession({
    userId: user.id,
    token,
    csrfToken,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
    expiresAt: new Date(Date.now() + config.admin.sessionTtlHours * 3600 * 1000),
  });
  setSessionCookie(res, token);
  req.adminUser = user;
  await audit(req, 'login', 'user', user.id, `${user.name} masuk ke dashboard.`);
  return res.redirect('/admin');
}));

router.post('/admin/logout', requireLogin, requireCsrf, asyncRoute(async (req, res) => {
  await audit(req, 'logout', 'user', req.adminUser.id, `${req.adminUser.name} keluar dari dashboard.`);
  await adminStore.deleteSession(req.adminToken);
  clearSessionCookie(res);
  return res.redirect('/admin/login');
}));

router.get('/admin', requireLogin, asyncRoute(async (req, res) => {
  const stats = await adminStore.dashboardStats();
  res.render('admin/dashboard', { title: 'Dashboard', stats });
}));

router.get('/admin/permohonan', requireLogin, asyncRoute(async (req, res) => {
  const applications = await adminStore.listApplications({
    status: req.query.status || '',
    query: req.query.q || '',
  });
  res.render('admin/applications', {
    title: 'Permohonan',
    applications,
    statusLabels: adminStore.statusLabels,
    filters: { status: req.query.status || '', q: req.query.q || '' },
  });
}));

router.get('/admin/permohonan/:id', requireLogin, asyncRoute(async (req, res) => {
  const application = await adminStore.getApplication(req.params.id);
  if (!application) return res.status(404).render('admin/not-found', { title: 'Tidak ditemukan' });
  await audit(req, 'view_application', 'application', application.id, `Melihat permohonan ${application.registrationCode}.`);
  return res.render('admin/application-detail', {
    title: `Permohonan ${application.registrationCode}`,
    application,
    statusLabels: adminStore.statusLabels,
    canEdit: ['super_admin', 'admin', 'carik', 'petugas'].includes(req.adminUser.role),
  });
}));

router.post(
  '/admin/permohonan/:id/status',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik', 'petugas'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const status = String(req.body.status || '');
    if (!adminStore.statusLabels[status]) return res.status(400).send('Status tidak valid.');
    const updated = await adminStore.updateApplicationStatus({
      id: req.params.id,
      status,
      citizenNote: String(req.body.citizenNote || '').trim(),
      internalNote: String(req.body.internalNote || '').trim(),
      userId: req.adminUser.id,
    });
    if (!updated) return res.status(404).send('Permohonan tidak ditemukan.');
    await audit(req, 'update_application_status', 'application', req.params.id, `Status diubah menjadi ${status}.`);
    return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Status permohonan diperbarui.')}`);
  }),
);

router.post(
  '/admin/permohonan/:id/koreksi',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik', 'petugas'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const application = await adminStore.getApplication(req.params.id);
    if (!application) return res.status(404).send('Permohonan tidak ditemukan.');
    const fields = {
      applicantName: String(req.body.applicantName || '').trim(),
      whatsapp: String(req.body.whatsapp || '').replace(/[^\d]/g, ''),
      address: String(req.body.address || '').trim(),
      purpose: String(req.body.purpose || '').trim(),
    };
    if (fields.applicantName.length < 3 || !/^62\d{8,13}$/.test(fields.whatsapp)
      || fields.address.length < 10 || fields.purpose.length < 5) {
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Data koreksi belum valid.')}`);
    }

    const extraData = {};
    for (const field of application.templateFields || []) {
      extraData[field.name] = String(req.body[`extra_${field.name}`] || '').trim();
    }
    const verificationToken = crypto.randomBytes(32).toString('base64url');
    const pdf = await generateDraftLetterPdf({
      verificationUrl: `${config.appUrl}/verifikasi/${verificationToken}`,
      service: {
        name: application.serviceName,
        slug: application.serviceSlug,
        templateBody: application.templateBody,
      },
      extraData,
      letterNumber: application.letterNumber?.letterNumber,
      applicant: {
        name: fields.applicantName,
        nik: application.nik || '',
        whatsapp: fields.whatsapp,
        address: fields.address,
        purpose: fields.purpose,
      },
      registrationCode: application.registrationCode,
      signer: application.assignedOfficialId ? { name: application.assignedOfficialName, position: application.assignedOfficialPosition } : null,
      signature: await signatureForPdf(application),
    });
    const storedName = `draft-${crypto.randomUUID()}.pdf`;
    const draftPath = path.join(config.upload.draftDir, storedName);
    await fsp.mkdir(config.upload.draftDir, { recursive: true });
    await fsp.writeFile(draftPath, pdf, { mode: 0o600 });
    try {
      const result = await adminStore.correctApplication({
        id: application.id,
        fields,
        extraData,
        reason: String(req.body.reason || '').trim(),
        userId: req.adminUser.id,
        draft: {
          storedName,
          sha256: crypto.createHash('sha256').update(pdf).digest('hex'),
          verificationTokenHash: crypto.createHash('sha256').update(verificationToken).digest('hex'),
        },
      });
      if (!result?.changed) {
        await fsp.rm(draftPath, { force: true });
        return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Tidak ada perubahan data.')}`);
      }
      await audit(req, 'correct_application', 'application', application.id, `Koreksi data membuat draft versi ${result.version}.`);
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent(`Koreksi tersimpan dan draft versi ${result.version} dibuat.`)}`);
    } catch (error) {
      await fsp.rm(draftPath, { force: true }).catch(() => {});
      throw error;
    }
  }),
);

router.post(
  '/admin/permohonan/:id/pejabat',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const assigned = await adminStore.assignOfficial({
      applicationId: req.params.id,
      officialId: req.body.officialId,
      signatureId: req.body.signatureId ? Number(req.body.signatureId) : null,
      userId: req.adminUser.id,
    });
    if (!assigned) {
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Pejabat atau tanda tangan aktif tidak ditemukan/tidak sesuai.')}`);
    }
    await regenerateDraft(req.params.id);
    await audit(req, 'assign_signer', 'application', req.params.id, 'Pejabat dan tanda tangan QR dipilih; draft baru dibuat. TTE belum dilakukan admin.');
    return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Pejabat dan tanda tangan QR dipilih. Draft baru dibuat dan status menunggu tanda tangan pejabat melalui PSrE.')}`);
  }),
);

router.get('/admin/permohonan/:id/dokumen/:documentId', requireLogin, asyncRoute(async (req, res) => {
  const file = await adminStore.getApplicationFile(req.params.id, 'document', req.params.documentId);
  if (!file) return res.status(404).send('Dokumen tidak ditemukan.');
  const filePath = path.join(config.upload.dir, path.basename(file.storedName));
  if (!fs.existsSync(filePath)) return res.status(404).send('File dokumen tidak tersedia di server.');
  await audit(req, 'download_requirement', 'application', req.params.id, `Mengunduh dokumen persyaratan ${file.originalName}.`);
  return res.download(filePath, file.originalName);
}));

router.get('/admin/permohonan/:id/draft/:draftId', requireLogin, asyncRoute(async (req, res) => {
  const file = await adminStore.getApplicationFile(req.params.id, 'draft', req.params.draftId);
  if (!file) return res.status(404).send('Draft tidak ditemukan.');
  const filePath = path.join(config.upload.draftDir, path.basename(file.storedName));
  if (!fs.existsSync(filePath)) return res.status(404).send('File draft tidak tersedia di server.');
  await audit(req, 'download_draft', 'application', req.params.id, `Mengunduh draft versi ${file.version}.`);
  return res.download(filePath, `draft-sikelurah-v${file.version}.pdf`);
}));

router.post(
  '/admin/permohonan/:id/nomor-surat',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    try {
      const result = await adminStore.reserveLetterNumber({
        applicationId: req.params.id,
        userId: req.adminUser.id,
        manualNumber: String(req.body.manualNumber || '').trim(),
        reason: String(req.body.reason || '').trim(),
      });
      if (!result) return res.status(404).send('Permohonan tidak ditemukan.');
      if (!result.alreadyReserved) {
        const application = await adminStore.getApplication(req.params.id);
        const verificationToken = crypto.randomBytes(32).toString('base64url');
        const pdf = await generateDraftLetterPdf({
          verificationUrl: `${config.appUrl}/verifikasi/${verificationToken}`,
          service: {
            name: application.serviceName,
            slug: application.serviceSlug,
            templateBody: application.templateBody,
          },
          applicant: {
            name: application.applicantName,
            nik: application.nik || '',
            whatsapp: application.whatsapp,
            address: application.address,
            purpose: application.purpose,
          },
          extraData: application.extraData || {},
          registrationCode: application.registrationCode,
          letterNumber: result.reservation.letterNumber,
          signer: application.assignedOfficialId ? { name: application.assignedOfficialName, position: application.assignedOfficialPosition } : null,
          signature: await signatureForPdf(application),
        });
        const storedName = `draft-${crypto.randomUUID()}.pdf`;
        await fsp.mkdir(config.upload.draftDir, { recursive: true });
        await fsp.writeFile(path.join(config.upload.draftDir, storedName), pdf, { mode: 0o600 });
        await adminStore.addDraftVersion(application.id, {
          storedName,
          sha256: crypto.createHash('sha256').update(pdf).digest('hex'),
          verificationTokenHash: crypto.createHash('sha256').update(verificationToken).digest('hex'),
        });
      }
      await audit(req, 'reserve_letter_number', 'application', req.params.id, `Nomor surat dicadangkan: ${result.reservation.letterNumber}.`);
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent(`Nomor surat ${result.reservation.letterNumber} dicadangkan dan draft baru dibuat.`)}`);
    } catch (error) {
      if (error.code === 'LETTER_NUMBER_DUPLICATE') {
        return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent(error.message)}`);
      }
      throw error;
    }
  }),
);

router.post(
  '/admin/permohonan/:id/nomor-surat/batal',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const cancelled = await adminStore.cancelLetterNumber({
      applicationId: req.params.id,
      userId: req.adminUser.id,
      reason: String(req.body.reason || '').trim(),
    });
    await audit(req, 'cancel_letter_number', 'application', req.params.id, 'Reservasi nomor surat dibatalkan; nomor tidak dipakai ulang.');
    return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent(cancelled ? 'Reservasi nomor dibatalkan dan nomor tersebut tidak akan dipakai ulang.' : 'Tidak ada reservasi nomor aktif.')}`);
  }),
);

router.get('/admin/pejabat', requireLogin, requireRoles('super_admin', 'admin', 'carik'), asyncRoute(async (req, res) => {
  res.render('admin/officials', {
    title: 'Pejabat Penandatangan',
    officials: await adminStore.listOfficials(),
    users: await adminStore.listUsers(),
  });
}));

router.post('/admin/pejabat', requireLogin, requireRoles('super_admin', 'admin', 'carik'), requireCsrf, asyncRoute(async (req, res) => {
  const official = await adminStore.createOfficial({
    name: String(req.body.name || '').trim(),
    position: String(req.body.position || '').trim(),
    nip: String(req.body.nip || '').trim(),
    delegationType: String(req.body.delegationType || 'definitif'),
    userId: req.body.userId ? Number(req.body.userId) : null,
    certificateEmail: String(req.body.certificateEmail || '').trim(),
    certificateStatus: String(req.body.certificateStatus || 'belum'),
  });
  await audit(req, 'create_official', 'official', official.id, `Menambah pejabat ${official.name}.`);
  res.redirect(`/admin/pejabat?msg=${encodeURIComponent('Pejabat ditambahkan.')}`);
}));

router.post('/admin/pejabat/:id/aktif', requireLogin, requireRoles('super_admin', 'admin', 'carik'), requireCsrf, asyncRoute(async (req, res) => {
  await adminStore.toggleOfficial(req.params.id);
  await audit(req, 'toggle_official', 'official', req.params.id, 'Mengubah status aktif pejabat.');
  res.redirect(`/admin/pejabat?msg=${encodeURIComponent('Status pejabat diperbarui.')}`);
}));

router.get('/admin/tanda-tangan', requireLogin, requireRoles('super_admin', 'admin', 'carik'), asyncRoute(async (req, res) => {
  const signatures = await adminStore.listSignatures();
  for (const signature of signatures) {
    signature.qrPreview = await QRCode.toDataURL(
      signature.qrText || `${config.appUrl}/informasi`,
      { width: 140, margin: 1 },
    );
  }
  res.render('admin/signatures', {
    title: 'Tanda Tangan QR Pejabat',
    signatures,
    officials: (await adminStore.listOfficials()).filter((item) => item.isActive),
  });
}));

router.post(
  '/admin/tanda-tangan',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  signatureUpload.single('image'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    try {
      const fields = signatureFields(req, await saveSignatureImage(req));
      if (!fields.officialId || fields.label.length < 3) throw new Error('Pejabat dan nama tanda tangan wajib diisi.');
      const signature = await adminStore.createSignature(fields);
      await audit(req, 'create_signature', 'official_signature', signature.id, `Menambah tanda tangan ${fields.label}.`);
      return res.redirect(`/admin/tanda-tangan?msg=${encodeURIComponent('Tanda tangan ditambahkan.')}`);
    } catch (error) {
      return res.redirect(`/admin/tanda-tangan?msg=${encodeURIComponent(error.message)}`);
    }
  }),
);

router.post(
  '/admin/tanda-tangan/:id/edit',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  signatureUpload.single('image'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    try {
      const fields = signatureFields(req, await saveSignatureImage(req));
      if (!fields.officialId || fields.label.length < 3) throw new Error('Pejabat dan nama tanda tangan wajib diisi.');
      const signature = await adminStore.updateSignature(req.params.id, fields);
      if (!signature) return res.status(404).send('Tanda tangan tidak ditemukan.');
      await audit(req, 'update_signature', 'official_signature', req.params.id, `Memperbarui tanda tangan ${fields.label}.`);
      return res.redirect(`/admin/tanda-tangan?msg=${encodeURIComponent('Tanda tangan diperbarui.')}`);
    } catch (error) {
      return res.redirect(`/admin/tanda-tangan?msg=${encodeURIComponent(error.message)}`);
    }
  }),
);

router.post(
  '/admin/tanda-tangan/:id/hapus',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const removed = await adminStore.deleteSignature(req.params.id);
    if (removed?.imageStoredName) {
      await fsp.unlink(path.join(config.upload.signatureDir, path.basename(removed.imageStoredName))).catch(() => {});
    }
    await audit(req, 'delete_signature', 'official_signature', req.params.id, 'Menghapus tanda tangan pejabat.');
    return res.redirect(`/admin/tanda-tangan?msg=${encodeURIComponent(removed ? 'Tanda tangan dihapus.' : 'Tanda tangan tidak ditemukan.')}`);
  }),
);

router.get('/admin/tanda-tangan/:id/gambar', requireLogin, asyncRoute(async (req, res) => {
  const signature = await adminStore.getSignature(req.params.id);
  if (!signature?.imageStoredName) return res.status(404).send('Gambar tanda tangan tidak ditemukan.');
  const imagePath = path.join(config.upload.signatureDir, path.basename(signature.imageStoredName));
  if (!fs.existsSync(imagePath)) return res.status(404).send('File gambar tidak tersedia.');
  return res.sendFile(imagePath);
}));

router.post(
  '/admin/permohonan/:id/qr-persetujuan',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const application = await adminStore.getApplication(req.params.id);
    if (!application?.assignedOfficialId) {
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Pilih pejabat penandatangan terlebih dahulu.')}`);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60000);
    await adminStore.createApprovalRequest({
      applicationId: application.id,
      officialId: application.assignedOfficialId,
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      createdBy: req.adminUser.id,
      expiresAt,
    });
    const approvalUrl = `${config.appUrl}/admin/persetujuan/${token}`;
    const qrDataUrl = await QRCode.toDataURL(approvalUrl, { width: 320, margin: 2 });
    await audit(req, 'create_official_approval_qr', 'application', application.id, 'QR persetujuan pejabat dibuat, berlaku 24 jam.');
    return res.render('admin/approval-qr', {
      title: 'QR Persetujuan Pejabat',
      application,
      approvalUrl,
      qrDataUrl,
      expiresAt,
    });
  }),
);

router.get('/admin/persetujuan/:token', requireLogin, asyncRoute(async (req, res) => {
  const tokenHash = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const approval = await adminStore.findApprovalRequest(tokenHash);
  if (!approval) return res.status(404).send('QR persetujuan tidak ditemukan.');
  const application = await adminStore.getApplication(approval.applicationId);
  const canDecide = approval.officialUserId
    && Number(approval.officialUserId) === Number(req.adminUser.id)
    && approval.status === 'menunggu'
    && !approval.expired;
  return res.render('admin/approval-review', {
    title: 'Persetujuan Pejabat',
    approval,
    application,
    canDecide,
    token: req.params.token,
  });
}));

router.post('/admin/persetujuan/:token', requireLogin, requireCsrf, asyncRoute(async (req, res) => {
  const decision = String(req.body.decision || '');
  if (!['disetujui', 'perlu_perbaikan', 'ditolak'].includes(decision)) {
    return res.status(400).send('Keputusan tidak valid.');
  }
  const tokenHash = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const result = await adminStore.decideApprovalRequest({
    tokenHash,
    userId: req.adminUser.id,
    decision,
    note: String(req.body.note || '').trim(),
  });
  if (!result) {
    return res.status(403).render('admin/forbidden', { title: 'QR tidak berlaku atau bukan pejabat bersangkutan' });
  }
  await audit(req, 'official_approval_decision', 'application', result.applicationId, `Keputusan pejabat melalui QR: ${decision}.`);
  if (decision === 'disetujui') {
    return res.redirect('/admin/tte?msg=' + encodeURIComponent('Permohonan disetujui. Lanjutkan autentikasi TTE sebagai pejabat bersangkutan.'));
  }
  return res.redirect('/admin/permohonan?msg=' + encodeURIComponent('Keputusan pejabat tersimpan dan status permohonan diperbarui.'));
}));

router.get('/admin/tte', requireLogin, asyncRoute(async (req, res) => {
  res.render('admin/signing', {
    title: 'Tanda Tangan Elektronik PSrE',
    readiness: signingReadiness(),
    queue: await adminStore.listSigningQueue(req.adminUser),
    officials: await adminStore.listOfficials(),
  });
}));

router.post(
  '/admin/permohonan/:id/tte/mulai',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik', 'pejabat'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    const application = await adminStore.getApplication(req.params.id);
    if (!application?.assignedOfficialId) {
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Pilih pejabat penandatangan terlebih dahulu.')}`);
    }
    if (!application.letterNumber) {
      return res.redirect(`/admin/permohonan/${req.params.id}?msg=${encodeURIComponent('Cadangkan nomor surat sebelum memulai TTE.')}`);
    }
    const officials = await adminStore.listOfficials();
    const official = officials.find((item) => item.id === application.assignedOfficialId);
    const verificationToken = crypto.randomBytes(32).toString('base64url');
    const pdf = await generateDraftLetterPdf({
      verificationUrl: `${config.appUrl}/verifikasi/${verificationToken}`,
      service: {
        name: application.serviceName,
        slug: application.serviceSlug,
        templateBody: application.templateBody,
      },
      applicant: {
        name: application.applicantName,
        nik: application.nik || '',
        whatsapp: application.whatsapp,
        address: application.address,
        purpose: application.purpose,
      },
      extraData: application.extraData || {},
      registrationCode: application.registrationCode,
      letterNumber: application.letterNumber.letterNumber,
      signer: official,
      signature: await signatureForPdf(application),
      documentState: 'ready',
    });
    const unsignedStoredName = `siap-tte-${crypto.randomUUID()}.pdf`;
    await fsp.mkdir(config.upload.finalDir, { recursive: true });
    await fsp.writeFile(path.join(config.upload.finalDir, unsignedStoredName), pdf, { mode: 0o600 });
    const unsignedSha256 = crypto.createHash('sha256').update(pdf).digest('hex');
    const transactionId = `SKL-TTE-${crypto.randomUUID()}`;
    const session = await adminStore.createSigningSession({
      applicationId: application.id,
      transactionId,
      unsignedStoredName,
      unsignedSha256,
    });
    try {
      const started = await startSigning({
        transactionId,
        application,
        official,
        unsignedSha256,
      });
      await adminStore.updateSigningSession(transactionId, {
        providerTransactionId: started.providerTransactionId,
        signingUrl: started.signingUrl,
        status: 'proses',
        providerPayload: started.providerPayload,
      });
      await audit(req, 'start_psre_signing', 'application', application.id, `Sesi TTE ${config.signing.mode} dibuat untuk ${official.name}.`);
      if (started.signingUrl && /^https?:\/\//.test(started.signingUrl)) {
        return res.redirect(started.signingUrl);
      }
      return res.redirect('/admin/tte?msg=' + encodeURIComponent('Sesi TTE dibuat. Pejabat yang bersangkutan harus melanjutkan autentikasi.'));
    } catch (error) {
      await adminStore.failSigningRequest(transactionId, error.message);
      return res.redirect(`/admin/tte?msg=${encodeURIComponent(error.message)}`);
    }
  }),
);

router.get('/admin/tte/:transactionId/simulasi', requireLogin, asyncRoute(async (req, res) => {
  const signing = await adminStore.findSigningRequest(req.params.transactionId);
  if (!signing) return res.status(404).send('Sesi TTE tidak ditemukan.');
  const canSign = signing.officialUserId && Number(signing.officialUserId) === Number(req.adminUser.id);
  res.render('admin/signing-mock', {
    title: 'Simulasi TTE',
    signing,
    canSign,
  });
}));

router.post('/admin/tte/:transactionId/simulasi', requireLogin, requireCsrf, asyncRoute(async (req, res) => {
  const signing = await adminStore.findSigningRequest(req.params.transactionId);
  if (!signing) return res.status(404).send('Sesi TTE tidak ditemukan.');
  if (!signing.officialUserId || Number(signing.officialUserId) !== Number(req.adminUser.id)) {
    return res.status(403).render('admin/forbidden', { title: 'Hanya pejabat bersangkutan yang dapat melanjutkan TTE' });
  }
  const application = await adminStore.getApplication(signing.applicationId);
  const officials = await adminStore.listOfficials();
  const official = officials.find((item) => item.id === signing.officialId);
  const pdf = await generateDraftLetterPdf({
    verificationUrl: `${config.appUrl}/cek-status`,
    service: {
      name: application.serviceName,
      slug: application.serviceSlug,
      templateBody: application.templateBody,
    },
    applicant: {
      name: application.applicantName,
      nik: application.nik || '',
      whatsapp: application.whatsapp,
      address: application.address,
      purpose: application.purpose,
    },
    extraData: application.extraData || {},
    registrationCode: application.registrationCode,
    letterNumber: application.letterNumber?.letterNumber,
    signer: official,
    signature: await signatureForPdf(application),
    documentState: 'simulation',
  });
  const signedStoredName = `simulasi-tte-${crypto.randomUUID()}.pdf`;
  await fsp.mkdir(config.upload.finalDir, { recursive: true });
  await fsp.writeFile(path.join(config.upload.finalDir, signedStoredName), pdf, { mode: 0o600 });
  await adminStore.completeMockSigning(
    req.params.transactionId,
    signedStoredName,
    crypto.createHash('sha256').update(pdf).digest('hex'),
  );
  await audit(req, 'complete_mock_signing', 'application', application.id, 'Simulasi TTE selesai; dokumen tidak sah.');
  return res.redirect('/admin/tte?msg=' + encodeURIComponent('Simulasi TTE selesai. Dokumen hasil simulasi tidak sah dan permohonan tetap menunggu TTE resmi.'));
}));

router.get('/admin/layanan', requireLogin, requireRoles('super_admin', 'admin', 'carik'), asyncRoute(async (req, res) => {
  res.render('admin/services', { title: 'Layanan', services: await adminStore.listServicesAdmin() });
}));

router.post('/admin/layanan/:id', requireLogin, requireRoles('super_admin', 'admin', 'carik'), requireCsrf, asyncRoute(async (req, res) => {
  await adminStore.updateService(req.params.id, {
    name: String(req.body.name || '').trim(),
    description: String(req.body.description || '').trim(),
    processText: String(req.body.processText || '').trim(),
    estimate: String(req.body.estimate || '').trim(),
    online: req.body.online === 'yes',
    active: req.body.active === 'yes',
    verified: req.body.verified === 'yes',
  }, req.adminUser.id);
  await audit(req, 'update_service', 'service', req.params.id, 'Memperbarui konten layanan.');
  res.redirect(`/admin/layanan?msg=${encodeURIComponent('Layanan diperbarui.')}`);
}));

router.get('/admin/template-surat', requireLogin, requireRoles('super_admin', 'admin', 'carik'), asyncRoute(async (req, res) => {
  res.render('admin/letter-templates', {
    title: 'Template Surat',
    templates: await adminStore.listLetterTemplates(),
  });
}));

router.post('/admin/template-surat/:serviceId', requireLogin, requireRoles('super_admin', 'admin', 'carik'), requireCsrf, asyncRoute(async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (body.length < 50) {
    return res.redirect(`/admin/template-surat?msg=${encodeURIComponent('Redaksi template terlalu pendek.')}`);
  }
  const version = await adminStore.updateLetterTemplate(req.params.serviceId, {
    body,
    numberFormat: String(req.body.numberFormat || '').trim(),
    letterCode: String(req.body.letterCode || '').trim().toUpperCase(),
    nextNumber: Number(req.body.nextNumber || 0),
  }, req.adminUser.id);
  await audit(req, 'update_letter_template', 'service', req.params.serviceId, `Template surat diperbarui menjadi versi ${version}.`);
  return res.redirect(`/admin/template-surat?msg=${encodeURIComponent(`Template surat versi ${version} disimpan dan diaktifkan.`)}`);
}));

router.get('/admin/profil', requireLogin, requireRoles('super_admin', 'admin', 'carik'), asyncRoute(async (req, res) => {
  res.render('admin/profile', { title: 'Profil Kalurahan', profile: await adminStore.getProfileAdmin() });
}));

router.post('/admin/profil', requireLogin, requireRoles('super_admin', 'admin', 'carik'), requireCsrf, asyncRoute(async (req, res) => {
  await adminStore.updateProfile({
    name: String(req.body.name || '').trim(),
    history: String(req.body.history || '').trim(),
    vision: String(req.body.vision || '').trim(),
    mission: String(req.body.mission || '').trim(),
    organizationText: String(req.body.organizationText || '').trim(),
    address: String(req.body.address || '').trim(),
    operatingHours: String(req.body.operatingHours || '').trim(),
    officialPhone: String(req.body.officialPhone || '').trim(),
    officialEmail: String(req.body.officialEmail || '').trim(),
  });
  await audit(req, 'update_profile', 'village_profile', 1, 'Memperbarui profil kalurahan.');
  res.redirect(`/admin/profil?msg=${encodeURIComponent('Profil kalurahan diperbarui.')}`);
}));

router.get('/admin/pengaduan', requireLogin, requireRoles('super_admin', 'admin', 'carik', 'petugas'), asyncRoute(async (req, res) => {
  res.render('admin/complaints', { title: 'Pengaduan', complaints: await adminStore.listComplaints() });
}));

router.post('/admin/pengaduan/:id', requireLogin, requireRoles('super_admin', 'admin', 'carik', 'petugas'), requireCsrf, asyncRoute(async (req, res) => {
  await adminStore.updateComplaint(
    req.params.id,
    String(req.body.status || 'ditangani'),
    String(req.body.citizenResponse || '').trim(),
    req.adminUser.id,
  );
  await audit(req, 'update_complaint', 'complaint', req.params.id, 'Memperbarui pengaduan.');
  res.redirect(`/admin/pengaduan?msg=${encodeURIComponent('Pengaduan diperbarui.')}`);
}));

router.get('/admin/pengaduan/:id/foto', requireLogin, requireRoles('super_admin', 'admin', 'carik', 'petugas'), asyncRoute(async (req, res) => {
  const complaints = await adminStore.listComplaints();
  const complaint = complaints.find((item) => item.id === Number(req.params.id));
  if (!complaint?.photoStoredName) return res.status(404).send('Foto pengaduan tidak ditemukan.');
  const filePath = path.join(config.upload.complaintDir, path.basename(complaint.photoStoredName));
  if (!fs.existsSync(filePath)) return res.status(404).send('File foto tidak tersedia di server.');
  await audit(req, 'download_complaint_photo', 'complaint', complaint.id, 'Mengunduh foto pengaduan.');
  return res.download(filePath);
}));

router.get('/admin/penduduk', requireLogin, requireRoles('super_admin', 'admin', 'carik'), asyncRoute(async (req, res) => {
  const filters = {
    nik: String(req.query.nik || '').trim(),
    kk: String(req.query.kk || '').trim(),
    name: String(req.query.name || '').trim(),
    hamlet: String(req.query.hamlet || '').trim(),
  };
  const result = await adminStore.searchResidents(filters);
  if (Object.values(filters).some(Boolean)) {
    await audit(req, 'search_residents', 'resident', null, `Pencarian data Excel privat, hasil ${result.residents.length} penduduk dan ${result.households.length} rumah tangga.`);
  }
  res.render('admin/residents', {
    title: 'Data Excel Kanigoro',
    ...result,
    filters,
  });
}));

router.post(
  '/admin/penduduk/impor',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  populationUpload.single('workbook'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    if (!req.file) {
      return res.redirect(`/admin/penduduk?msg=${encodeURIComponent('Pilih file Excel .xlsx terlebih dahulu.')}`);
    }
    if (!req.file.originalname.toLowerCase().endsWith('.xlsx')) {
      return res.redirect(`/admin/penduduk?msg=${encodeURIComponent('File harus berformat .xlsx.')}`);
    }
    const mode = req.body.mode === 'replace' ? 'replace' : 'upsert';
    if (mode === 'replace' && req.body.confirmReplace !== 'yes') {
      return res.redirect(`/admin/penduduk?msg=${encodeURIComponent('Mode ganti semua memerlukan konfirmasi.')}`);
    }
    try {
      const result = await importKanigoroWorkbook({
        fileBuffer: req.file.buffer,
        filename: req.file.originalname,
        mode,
        importedBy: req.adminUser.id,
      });
      await audit(
        req,
        'import_population_excel',
        'population_import',
        result.importId,
        `Impor Excel ${mode}: ${result.inserted} ditambah, ${result.updated} diperbarui, ${result.duplicates} duplikat dilewati.`,
      );
      return res.redirect(`/admin/penduduk?msg=${encodeURIComponent(
        `Impor selesai: ${result.inserted} data ditambah, ${result.updated} diperbarui, ${result.duplicates} duplikat dilewati.`,
      )}`);
    } catch (error) {
      return res.redirect(`/admin/penduduk?msg=${encodeURIComponent(`Impor gagal: ${error.message}`)}`);
    }
  }),
);

router.post(
  '/admin/penduduk/:id/perbarui',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    await adminStore.updateResident(req.params.id, {
      name: String(req.body.name || '').trim(),
      hamlet: String(req.body.hamlet || '').trim(),
      rt: String(req.body.rt || '').trim(),
      rw: String(req.body.rw || '').trim(),
      genderCode: String(req.body.genderCode || '').trim(),
      birthDate: String(req.body.birthDate || '').trim(),
      age: req.body.age,
    });
    await audit(req, 'update_resident', 'resident', req.params.id, 'Memperbarui data penduduk dari dashboard.');
    return res.redirect(`/admin/penduduk?msg=${encodeURIComponent('Data penduduk diperbarui.')}`);
  }),
);

router.post(
  '/admin/rumah-tangga/:id/perbarui',
  requireLogin,
  requireRoles('super_admin', 'admin', 'carik'),
  requireCsrf,
  asyncRoute(async (req, res) => {
    await adminStore.updateHousehold(req.params.id, {
      headName: String(req.body.headName || '').trim(),
      hamlet: String(req.body.hamlet || '').trim(),
      rt: String(req.body.rt || '').trim(),
      rw: String(req.body.rw || '').trim(),
      reportedMemberCount: req.body.reportedMemberCount,
    });
    await audit(req, 'update_household', 'household', req.params.id, 'Memperbarui data rumah tangga dari dashboard.');
    return res.redirect(`/admin/penduduk?msg=${encodeURIComponent('Data rumah tangga diperbarui.')}`);
  }),
);

router.get('/admin/pengguna', requireLogin, requireRoles('super_admin'), asyncRoute(async (req, res) => {
  res.render('admin/users', { title: 'Pengguna Petugas', users: await adminStore.listUsers(), roleLabels });
}));

router.post('/admin/pengguna', requireLogin, requireRoles('super_admin'), requireCsrf, asyncRoute(async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 10) {
    return res.redirect(`/admin/pengguna?msg=${encodeURIComponent('Kata sandi minimal 10 karakter.')}`);
  }
  const user = await adminStore.createUser({
    name: String(req.body.name || '').trim(),
    email: String(req.body.email || '').trim().toLowerCase(),
    passwordHash: await hashPassword(password),
    role: String(req.body.role || 'petugas'),
  });
  await audit(req, 'create_user', 'user', user.id, `Menambah pengguna ${user.email} sebagai ${user.role}.`);
  return res.redirect(`/admin/pengguna?msg=${encodeURIComponent('Pengguna petugas ditambahkan.')}`);
}));

module.exports = router;
