const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const multer = require('multer');
const config = require('../../config/env');
const store = require('../../repositories/store');
const { generateDraftLetterPdf } = require('../../services/draftLetterPdf');
const { hasEncryptionKey } = require('../../services/dataCrypto');
const { validateUploadedFiles, removeUploadedFiles } = require('../../services/uploadValidation');
const { notifyApplicationSubmitted } = require('../../services/whatsappNotifications');
const {
  createRegistrationCode,
  createComplaintCode,
  createDownloadToken,
  hashToken,
  normalizeWhatsapp,
} = require('../../services/registration');

const router = express.Router();

const categoryCopy = {
  administrasi: {
    heading: 'Layanan Administrasi',
    description: 'Pengajuan surat dan layanan administrasi kelurahan.',
  },
  kependudukan: {
    heading: 'Layanan Kependudukan',
    description: 'Informasi KTP, KK, dan pengantar sesuai kewenangan kelurahan.',
  },
};

fs.mkdirSync(config.upload.dir, { recursive: true });
fs.mkdirSync(config.upload.draftDir, { recursive: true });
fs.mkdirSync(config.upload.complaintDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: config.upload.dir,
    filename(req, file, callback) {
      const extension = path.extname(file.originalname || '').toLowerCase();
      callback(null, `${crypto.randomUUID()}${extension}`);
    },
  }),
  limits: {
    fileSize: config.upload.maxFileMb * 1024 * 1024,
    files: config.upload.maxFiles,
  },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname || '').toLowerCase();
    const allowed = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
    };
    if (allowed[extension] !== file.mimetype) {
      const error = new Error('Dokumen harus berupa PDF, JPG, atau PNG.');
      error.code = 'INVALID_UPLOAD_TYPE';
      return callback(error);
    }
    return callback(null, true);
  },
});

const complaintUpload = multer({
  storage: multer.diskStorage({
    destination: config.upload.complaintDir,
    filename(req, file, callback) {
      const extension = path.extname(file.originalname || '').toLowerCase();
      callback(null, `${crypto.randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: config.upload.maxFileMb * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname || '').toLowerCase();
    const allowed = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
    if (allowed[extension] !== file.mimetype) {
      const error = new Error('Foto pengaduan harus berupa JPG atau PNG.');
      error.code = 'INVALID_UPLOAD_TYPE';
      return callback(error);
    }
    return callback(null, true);
  },
});

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

router.get('/', asyncRoute(async (req, res) => {
  const [services, profile] = await Promise.all([store.listServices(), store.getProfile()]);
  res.render('pages/home', { title: 'Beranda', services, profile });
}));

router.get('/layanan/:categoryOrSlug', asyncRoute(async (req, res, next) => {
  const { categoryOrSlug } = req.params;
  if (categoryCopy[categoryOrSlug]) {
    const services = await store.listServices(categoryOrSlug);
    return res.render('pages/service-category', {
      title: categoryCopy[categoryOrSlug].heading,
      ...categoryCopy[categoryOrSlug],
      services,
    });
  }

  const service = await store.findService(categoryOrSlug);
  if (!service) return next();
  return res.render('pages/service-detail', { title: service.name, service });
}));

router.get('/pengajuan/:slug', asyncRoute(async (req, res, next) => {
  const service = await store.findService(req.params.slug);
  if (!service || !service.online) return next();
  return res.render('pages/application-form', {
    title: `Pengajuan ${service.name}`,
    service,
    errors: [],
    values: {},
    maxUploadMb: config.upload.maxFileMb,
    maxUploadFiles: config.upload.maxFiles,
  });
}));

router.post('/pengajuan/:slug', asyncRoute(async (req, res, next) => {
  const service = await store.findService(req.params.slug);
  if (!service || !service.online) return next();

  return upload.array('documents', config.upload.maxFiles)(req, res, async (uploadError) => {
    const files = req.files || [];
    const renderError = async (errors, values = {}) => {
      await removeUploadedFiles(files);
      return res.status(422).render('pages/application-form', {
        title: `Pengajuan ${service.name}`,
        service,
        errors,
        values,
        maxUploadMb: config.upload.maxFileMb,
        maxUploadFiles: config.upload.maxFiles,
      });
    };

    if (uploadError) {
      const message = uploadError.code === 'LIMIT_FILE_SIZE'
        ? `Ukuran setiap dokumen maksimal ${config.upload.maxFileMb} MB.`
        : uploadError.code === 'LIMIT_FILE_COUNT'
          ? `Dokumen yang diunggah maksimal ${config.upload.maxFiles} file.`
          : uploadError.message;
      return renderError([message], req.body || {});
    }

    const values = {
      name: String(req.body.name || '').trim(),
      nik: String(req.body.nik || '').replace(/\D/g, ''),
      whatsapp: normalizeWhatsapp(req.body.whatsapp),
      address: String(req.body.address || '').trim(),
      purpose: String(req.body.purpose || '').trim(),
    };
    const extraData = {};
    for (const field of service.templateFields || []) {
      extraData[field.name] = String(req.body[`extra_${field.name}`] || '').trim();
    }
    const errors = [];
    for (const field of service.templateFields || []) {
      if (field.required && !extraData[field.name]) errors.push(`${field.label} wajib diisi.`);
      if (field.type === 'select' && extraData[field.name] && !field.options.includes(extraData[field.name])) {
        errors.push(`${field.label} tidak valid.`);
      }
      if (field.type === 'number' && extraData[field.name] && !/^\d+$/.test(extraData[field.name])) {
        errors.push(`${field.label} harus berupa angka.`);
      }
    }
    if (values.name.length < 3) errors.push('Nama lengkap wajib diisi.');
    if (values.nik && values.nik.length !== 16) errors.push('NIK harus 16 digit bila diisi.');
    if (values.nik && config.dataStore === 'mysql' && !hasEncryptionKey()) {
      errors.push('NIK belum dapat diterima karena ENCRYPTION_KEY server belum diatur. Kosongkan NIK atau hubungi petugas.');
    }
    if (!/^62\d{8,13}$/.test(values.whatsapp)) errors.push('Nomor WhatsApp tidak valid.');
    if (values.address.length < 10) errors.push('Alamat wajib diisi lebih lengkap.');
    if (values.purpose.length < 5) errors.push('Keperluan pengajuan wajib diisi.');
    if (!files.length) errors.push('Unggah minimal satu dokumen persyaratan.');
    if (req.body.consent !== 'yes') errors.push('Persetujuan pemrosesan data wajib dipilih.');

    if (errors.length) {
      return renderError(errors, { ...values, ...Object.fromEntries(Object.entries(extraData).map(([key, value]) => [`extra_${key}`, value])), whatsapp: req.body.whatsapp });
    }

    let draftPath;
    try {
      const documents = await validateUploadedFiles(files);
      const registrationCode = createRegistrationCode();
      const verificationToken = createDownloadToken();
      const verificationUrl = `${config.appUrl}/verifikasi/${verificationToken}`;
      const pdf = await generateDraftLetterPdf({
        service,
        applicant: values,
        extraData,
        registrationCode,
        verificationUrl,
      });
      const draftStoredName = `draft-${crypto.randomUUID()}.pdf`;
      draftPath = path.join(config.upload.draftDir, draftStoredName);
      await fsp.writeFile(draftPath, pdf, { mode: 0o600 });

      const downloadToken = createDownloadToken();
      const application = await store.createApplication({
        service,
        applicant: values,
        extraData,
        registrationCode,
        documents,
        draft: {
          storedName: draftStoredName,
          sha256: crypto.createHash('sha256').update(pdf).digest('hex'),
          verificationTokenHash: hashToken(verificationToken),
        },
        downloadTokenHash: hashToken(downloadToken),
        downloadExpiresAt: new Date(Date.now() + config.downloadTokenTtlMinutes * 60 * 1000),
        notifyWhatsapp: req.body.notifyWhatsapp === 'yes',
      });

      if (req.body.notifyWhatsapp === 'yes') {
        await notifyApplicationSubmitted({ application, applicant: values, downloadToken });
      }

      return res.status(201).render('pages/application-success', {
        title: 'Pengajuan diterima',
        application,
        downloadToken,
        downloadTokenTtlMinutes: config.downloadTokenTtlMinutes,
      });
    } catch (error) {
      await removeUploadedFiles(files);
      if (draftPath) await fsp.rm(draftPath, { force: true }).catch(() => {});
      if (error.code === 'INVALID_UPLOAD_TYPE') {
        return renderError([error.message], { ...values, whatsapp: req.body.whatsapp });
      }
      return next(error);
    }
  });
}));

router.post('/api/penduduk/autofill', asyncRoute(async (req, res) => {
  const nik = String(req.body.nik || '').replace(/\D/g, '');
  const kk = String(req.body.kk || '').replace(/\D/g, '');
  if (nik.length !== 16 || kk.length !== 16) {
    return res.status(400).json({ ok: false, message: 'NIK dan nomor KK harus 16 digit.' });
  }
  const result = await store.findResidentAutofill(nik, kk);
  if (!result) {
    return res.status(404).json({ ok: false, message: 'Data tidak ditemukan. Periksa NIK dan nomor KK atau isi formulir manual.' });
  }
  return res.json({ ok: true, data: result });
}));

router.get('/unduh/:token', asyncRoute(async (req, res, next) => {
  const record = await store.findDownload(hashToken(req.params.token));
  if (!record) {
    return res.status(404).render('pages/not-found', { title: 'Tautan tidak berlaku' });
  }
  const baseDir = record.kind === 'final' ? config.upload.finalDir : config.upload.draftDir;
  const filePath = path.join(baseDir, path.basename(record.storedName));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${record.kind === 'final' ? 'FINAL' : 'DRAFT'}-${record.registrationCode}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) next(error);
  });
}));

router.get('/cek-status', (req, res) => {
  res.render('pages/check-status', { title: 'Cek Status', error: null, result: null });
});

router.post('/cek-status', asyncRoute(async (req, res) => {
  const registrationCode = String(req.body.registrationCode || '').trim().toUpperCase();
  const whatsapp = normalizeWhatsapp(req.body.whatsapp);
  const result = registrationCode.startsWith('PGD-')
    ? await store.findComplaintStatus(registrationCode, whatsapp)
    : await store.findStatus(registrationCode, whatsapp);
  if (result && registrationCode.startsWith('PGD-')) {
    return res.render('pages/complaint-status', { title: 'Status Pengaduan', error: null, result });
  }
  if (!result) {
    return res.status(404).render('pages/check-status', {
      title: 'Cek Status',
      error: 'Data tidak ditemukan. Periksa kembali kode registrasi dan nomor WhatsApp.',
      result: null,
    });
  }
  return res.render('pages/check-status', { title: 'Cek Status', error: null, result });
}));

const complaintCategories = [
  'Pelayanan administrasi',
  'Infrastruktur',
  'Kebersihan dan lingkungan',
  'Keamanan dan ketertiban',
  'Bantuan sosial',
  'Lainnya',
];

router.get('/pengaduan', (req, res) => {
  res.render('pages/complaint-form', {
    title: 'Pengaduan Masyarakat',
    categories: complaintCategories,
    errors: [],
    values: {},
  });
});

router.post('/pengaduan', (req, res, next) => {
  complaintUpload.single('photo')(req, res, async (uploadError) => {
    const values = {
      reporterName: String(req.body?.reporterName || '').trim(),
      whatsapp: String(req.body?.whatsapp || '').trim(),
      category: String(req.body?.category || '').trim(),
      body: String(req.body?.body || '').trim(),
    };
    const renderError = async (errors) => {
      if (req.file) await fsp.rm(req.file.path, { force: true }).catch(() => {});
      return res.status(422).render('pages/complaint-form', {
        title: 'Pengaduan Masyarakat',
        categories: complaintCategories,
        errors,
        values,
      });
    };
    try {
      if (uploadError) return renderError([uploadError.message]);
      const whatsapp = normalizeWhatsapp(values.whatsapp);
      const errors = [];
      if (!/^62\d{8,13}$/.test(whatsapp)) errors.push('Nomor WhatsApp tidak valid.');
      if (!complaintCategories.includes(values.category)) errors.push('Kategori pengaduan wajib dipilih.');
      if (values.body.length < 20) errors.push('Isi pengaduan minimal 20 karakter agar petugas memahami masalahnya.');
      if (values.body.length > 3000) errors.push('Isi pengaduan maksimal 3.000 karakter.');
      if (req.body.consent !== 'yes') errors.push('Persetujuan pemrosesan pengaduan wajib dipilih.');
      if (errors.length) return renderError(errors);

      let photoStoredName = null;
      if (req.file) {
        const [photo] = await validateUploadedFiles([req.file]);
        photoStoredName = photo.storedName;
      }
      const complaint = await store.createComplaint({
        trackingCode: createComplaintCode(),
        reporterName: values.reporterName,
        whatsapp,
        category: values.category,
        body: values.body,
        photoStoredName,
      });
      return res.status(201).render('pages/complaint-success', {
        title: 'Pengaduan diterima',
        complaint,
      });
    } catch (error) {
      if (error.code === 'INVALID_UPLOAD_TYPE') return renderError([error.message]);
      if (req.file) await fsp.rm(req.file.path, { force: true }).catch(() => {});
      return next(error);
    }
  });
});

router.get('/verifikasi/:token', asyncRoute(async (req, res) => {
  const token = String(req.params.token || '');
  const document = token.length >= 32
    ? await store.findVerification(hashToken(token))
    : null;
  if (!document) {
    return res.status(404).render('pages/verification', {
      title: 'Verifikasi Dokumen',
      document: null,
    });
  }
  const isFinal = document.kind === 'final' && document.issuedAt && !document.revokedAt;
  return res.render('pages/verification', {
    title: 'Verifikasi Dokumen',
    document: {
      ...document,
      isFinal,
      validityLabel: document.revokedAt
        ? 'Dokumen dicabut'
        : isFinal
          ? 'Dokumen final terverifikasi'
          : 'Draft — belum disahkan',
    },
  });
}));

router.get('/informasi', asyncRoute(async (req, res) => {
  const profile = await store.getProfile();
  res.render('pages/profile', { title: 'Profil Kalurahan Kanigoro', profile });
}));

router.get('/kontak', (req, res) => {
  res.render('pages/simple', {
    title: 'Hubungi Petugas',
    heading: 'Hubungi Petugas',
    body: 'Nomor kontak resmi Kalurahan Kanigoro belum diverifikasi. Hubungi kantor kalurahan melalui kanal resmi yang diumumkan perangkat kalurahan.',
  });
});

module.exports = router;
