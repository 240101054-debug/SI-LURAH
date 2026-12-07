const config = require('../config/env');
const { services: dummyServices, findService: findDummyService } = require('../data/services');
const kanigoroProfile = require('../data/kanigoroProfile');
const { getTemplate } = require('../data/letterTemplates');
const { getPool, checkDatabase } = require('./db');
const { encryptNik, hashNik, decryptText, encryptText, hashText } = require('../services/dataCrypto');

const statusLabels = {
  menunggu_pemeriksaan: 'Menunggu pemeriksaan',
  sedang_diproses: 'Sedang diproses',
  perlu_perbaikan: 'Memerlukan perbaikan dokumen',
  menunggu_tanda_tangan: 'Menunggu tanda tangan',
  proses_tte: 'Proses tanda tangan elektronik',
  gagal_tte: 'Tanda tangan elektronik gagal',
  selesai_diterbitkan: 'Selesai diterbitkan',
  ditolak: 'Ditolak',
  dibatalkan: 'Dibatalkan',
};

function mapService(row, requirements = []) {
  return {
    id: row.id,
    slug: row.slug,
    category: row.category_slug,
    name: row.name,
    shortName: row.name,
    description: row.description || '',
    requirements,
    process: row.process_text ? row.process_text.split('\n').filter(Boolean) : [],
    estimate: row.estimate_text || 'Diatur admin setelah diverifikasi kelurahan',
    online: Boolean(row.is_online),
    verified: Boolean(row.is_verified),
    templateId: row.template_id || null,
    templateVersion: row.template_version || 1,
    templateBody: row.template_body || getTemplate(row.slug).body,
    templateFields: getTemplate(row.slug).fields,
    numberFormat: row.number_format || '[format nomor surat belum diverifikasi]',
  };
}

async function mysqlListServices(category) {
  const params = [];
  let where = 'WHERE s.is_active = TRUE';
  if (category) {
    where += ' AND c.slug = ?';
    params.push(category);
  }
  const [rows] = await getPool().query(
    `SELECT s.*, c.slug AS category_slug,
            t.id AS template_id, t.version AS template_version,
            t.body_template AS template_body, t.number_format
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
       LEFT JOIN letter_templates t ON t.service_id = s.id AND t.is_active = TRUE
       ${where}
      ORDER BY c.sort_order, s.id`,
    params,
  );
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const [requirements] = await getPool().query(
    `SELECT service_id, name FROM service_requirements
      WHERE service_id IN (${ids.map(() => '?').join(',')})
      ORDER BY sort_order, id`,
    ids,
  );
  return rows.map((row) => mapService(
    row,
    requirements.filter((item) => item.service_id === row.id).map((item) => item.name),
  ));
}

async function mysqlFindService(slug) {
  const [rows] = await getPool().query(
    `SELECT s.*, c.slug AS category_slug,
            t.id AS template_id, t.version AS template_version,
            t.body_template AS template_body, t.number_format
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
       LEFT JOIN letter_templates t ON t.service_id = s.id AND t.is_active = TRUE
      WHERE s.slug = ? AND s.is_active = TRUE
      LIMIT 1`,
    [slug],
  );
  if (!rows.length) return null;
  const [requirements] = await getPool().query(
    'SELECT name FROM service_requirements WHERE service_id = ? ORDER BY sort_order, id',
    [rows[0].id],
  );
  return mapService(rows[0], requirements.map((item) => item.name));
}

async function mysqlCreateApplication(input) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [applicationResult] = await connection.query(
      `INSERT INTO applications
        (registration_code, service_id, applicant_name, nik_encrypted, nik_hash,
         whatsapp, address, purpose, extra_data, status, notify_whatsapp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_pemeriksaan', ?)`,
      [
        input.registrationCode,
        input.service.id,
        input.applicant.name,
        encryptNik(input.applicant.nik),
        hashNik(input.applicant.nik),
        input.applicant.whatsapp,
        input.applicant.address,
        input.applicant.purpose,
        JSON.stringify(input.extraData || {}),
        Boolean(input.notifyWhatsapp),
      ],
    );
    const applicationId = applicationResult.insertId;

    for (const document of input.documents) {
      await connection.query(
        `INSERT INTO application_documents
          (application_id, original_name, stored_name, mime_type, size_bytes, sha256)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [applicationId, document.originalName, document.storedName, document.mimeType, document.sizeBytes, document.sha256],
      );
    }

    const [draftResult] = await connection.query(
      `INSERT INTO letter_documents
        (application_id, template_id, kind, version, stored_name, sha256, verification_token_hash)
       VALUES (?, ?, 'draft', 1, ?, ?, ?)`,
      [applicationId, input.service.templateId || null, input.draft.storedName, input.draft.sha256, input.draft.verificationTokenHash || null],
    );

    await connection.query(
      `INSERT INTO application_status_history
        (application_id, old_status, new_status, citizen_note)
       VALUES (?, NULL, 'menunggu_pemeriksaan', 'Pengajuan diterima dan PDF draft dibuat.')`,
      [applicationId],
    );

    await connection.query(
      `INSERT INTO download_tokens
        (token_hash, application_id, letter_document_id, purpose, expires_at)
       VALUES (?, ?, ?, 'draft', ?)`,
      [input.downloadTokenHash, applicationId, draftResult.insertId, input.downloadExpiresAt],
    );

    await connection.commit();
    return {
      id: applicationId,
      registrationCode: input.registrationCode,
      serviceName: input.service.name,
      status: 'menunggu_pemeriksaan',
      statusLabel: statusLabels.menunggu_pemeriksaan,
      documentCount: input.documents.length,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function mysqlFindStatus(registrationCode, whatsapp) {
  const [rows] = await getPool().query(
    `SELECT a.registration_code, a.status, s.name AS service_name,
            (SELECT COUNT(*) FROM application_documents d WHERE d.application_id = a.id) AS document_count
       FROM applications a
       JOIN services s ON s.id = a.service_id
      WHERE a.registration_code = ? AND a.whatsapp = ?
      LIMIT 1`,
    [registrationCode, whatsapp],
  );
  if (!rows.length) return null;
  return {
    registrationCode: rows[0].registration_code,
    serviceName: rows[0].service_name,
    status: rows[0].status,
    statusLabel: statusLabels[rows[0].status] || rows[0].status,
    documentCount: Number(rows[0].document_count),
  };
}

async function mysqlFindDownload(tokenHash) {
  const [rows] = await getPool().query(
    `SELECT a.registration_code, l.stored_name, l.kind, t.expires_at
       FROM download_tokens t
       JOIN applications a ON a.id = t.application_id
       JOIN letter_documents l ON l.id = t.letter_document_id
      WHERE t.token_hash = ? AND t.revoked_at IS NULL AND t.expires_at > NOW()
      LIMIT 1`,
    [tokenHash],
  );
  if (!rows.length) return null;
  return { registrationCode: rows[0].registration_code, storedName: rows[0].stored_name, kind: rows[0].kind };
}

async function mysqlFindResidentAutofill(nik, kk) {
  const [rows] = await getPool().query(
    `SELECT r.name_encrypted, r.rt, r.rw, h.name AS hamlet_name
       FROM residents r
       LEFT JOIN hamlets h ON h.id = r.hamlet_id
      WHERE r.nik_hash = ? AND r.kk_hash = ?
      ORDER BY r.id LIMIT 1`,
    [hashText(nik), hashText(kk)],
  );
  if (!rows.length) return null;
  let name = '';
  try { name = decryptText(rows[0].name_encrypted) || ''; } catch { return null; }
  return {
    name,
    hamlet: rows[0].hamlet_name,
    rt: rows[0].rt,
    rw: rows[0].rw,
    address: `Dusun ${rows[0].hamlet_name || ''} RT ${rows[0].rt || '-'} RW ${rows[0].rw || '-'}, Kalurahan Kanigoro, Kapanewon Saptosari, Kabupaten Gunungkidul`,
  };
}

async function mysqlGetProfile() {
  const [rows] = await getPool().query('SELECT * FROM village_profiles WHERE id = 1 LIMIT 1');
  const profile = { ...kanigoroProfile };
  if (rows.length) {
    profile.name = rows[0].name || profile.name;
    profile.address = rows[0].address || profile.address;
    profile.operatingHours = rows[0].operating_hours || profile.operatingHours;
    profile.officialPhone = rows[0].official_phone || profile.officialPhone;
    profile.officialEmail = rows[0].official_email || profile.officialEmail;
    profile.history = rows[0].history || '';
    profile.vision = rows[0].vision || '';
    profile.mission = rows[0].mission || '';
  }
  try {
    const [[counts]] = await getPool().query(
      `SELECT (SELECT COUNT(*) FROM households) AS households,
              (SELECT COUNT(*) FROM residents) AS residents`,
    );
    if (Number(counts.households) > 0) {
      profile.stats = {
        ...profile.stats,
        households: Number(counts.households),
        residents: Number(counts.residents),
      };
      const [hamlets] = await getPool().query(
        `SELECT h.name,
                COUNT(DISTINCT hh.id) AS households,
                COUNT(DISTINCT r.id) AS residents
           FROM hamlets h
           LEFT JOIN households hh ON hh.hamlet_id = h.id
           LEFT JOIN residents r ON r.hamlet_id = h.id
          GROUP BY h.id, h.name
          ORDER BY h.name`,
      );
      if (hamlets.length) {
        profile.hamlets = hamlets.map((row) => ({
          name: row.name,
          households: Number(row.households),
          residents: Number(row.residents),
        }));
      }
    }
  } catch (error) {
    if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
  }
  return profile;
}

async function mysqlRecordChatbotMessage({ messageId, phoneHash, eventType, menuChoice }) {
  const [result] = await getPool().query(
    `INSERT IGNORE INTO chatbot_logs (message_id, phone_hash, event_type, menu_choice)
     VALUES (?, ?, ?, ?)`,
    [messageId, phoneHash, eventType, menuChoice || null],
  );
  return result.affectedRows > 0;
}

async function mysqlUpdateDeliveryStatus(messageId, status) {
  await getPool().query(
    'UPDATE chatbot_logs SET delivery_status = ? WHERE message_id = ?',
    [status, messageId],
  );
  await getPool().query(
    `UPDATE notification_logs
        SET status = CASE WHEN ? = 'failed' THEN 'gagal' ELSE 'terkirim' END
      WHERE external_message_id = ?`,
    [status, messageId],
  );
}

async function mysqlCreateNotification({ applicationId, templateName, status, externalMessageId, errorCode }) {
  const [result] = await getPool().query(
    `INSERT INTO notification_logs
      (application_id, channel, template_name, status, external_message_id, error_code)
     VALUES (?, 'whatsapp', ?, ?, ?, ?)`,
    [applicationId || null, templateName || null, status, externalMessageId || null, errorCode || null],
  );
  return result.insertId;
}

async function mysqlSaveSandboxTester({ phoneHash, apiKey }) {
  await getPool().query(
    `INSERT INTO sandbox_testers (phone_hash, api_key_encrypted)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE api_key_encrypted = VALUES(api_key_encrypted)`,
    [phoneHash, encryptText(apiKey)],
  );
  return true;
}

async function mysqlFindSandboxTesterApiKey(phoneHash) {
  try {
    const [rows] = await getPool().query(
      'SELECT api_key_encrypted FROM sandbox_testers WHERE phone_hash = ? LIMIT 1',
      [phoneHash],
    );
    return rows.length ? decryptText(rows[0].api_key_encrypted) : null;
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') return null;
    throw error;
  }
}

const complaintStatusLabels = {
  baru: 'Baru diterima',
  ditangani: 'Sedang ditangani',
  selesai: 'Selesai',
  ditolak: 'Tidak dapat ditindaklanjuti',
};

async function mysqlCreateComplaint(input) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.query(
      `INSERT INTO complaints
        (tracking_code, reporter_name, whatsapp, category, body, photo_stored_name, status)
       VALUES (?, ?, ?, ?, ?, ?, 'baru')`,
      [input.trackingCode, input.reporterName || null, input.whatsapp, input.category, input.body, input.photoStoredName || null],
    );
    await connection.query(
      `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, note)
       VALUES (?, NULL, 'baru', 'Pengaduan diterima melalui website SIKELURAH.')`,
      [result.insertId],
    );
    await connection.commit();
    return { id: result.insertId, trackingCode: input.trackingCode, status: 'baru', statusLabel: complaintStatusLabels.baru };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function mysqlFindComplaintStatus(trackingCode, whatsapp) {
  const [rows] = await getPool().query(
    `SELECT tracking_code, category, status, citizen_response, created_at, updated_at
       FROM complaints WHERE tracking_code = ? AND whatsapp = ? LIMIT 1`,
    [trackingCode, whatsapp],
  );
  if (!rows.length) return null;
  return {
    trackingCode: rows[0].tracking_code,
    category: rows[0].category,
    status: rows[0].status,
    statusLabel: complaintStatusLabels[rows[0].status] || rows[0].status,
    citizenResponse: rows[0].citizen_response,
    createdAt: rows[0].created_at,
    updatedAt: rows[0].updated_at,
  };
}

async function mysqlFindVerification(tokenHash) {
  const [rows] = await getPool().query(
    `SELECT l.kind, l.version,
            COALESCE(l.letter_number, r.letter_number) AS letter_number,
            l.issued_at, l.revoked_at, l.created_at,
            s.name AS service_name, a.status AS application_status,
            o.name AS official_name, o.position AS official_position
       FROM letter_documents l
       JOIN applications a ON a.id = l.application_id
       JOIN services s ON s.id = a.service_id
       LEFT JOIN officials o ON o.id = a.assigned_official_id
       LEFT JOIN letter_number_reservations r
         ON r.application_id = a.id AND r.status IN ('dicadangkan','diterbitkan')
      WHERE l.verification_token_hash = ?
      LIMIT 1`,
    [tokenHash],
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    kind: row.kind,
    version: row.version,
    letterNumber: row.letter_number,
    issuedAt: row.issued_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    serviceName: row.service_name,
    applicationStatus: row.application_status,
    applicationStatusLabel: statusLabels[row.application_status] || row.application_status,
    officialName: row.official_name,
    officialPosition: row.official_position,
  };
}

// Mode memory hanya untuk demo/pengujian lokal tanpa MySQL.
const memoryApplications = new Map();
const memoryTokens = new Map();
const memoryChatbotMessages = new Set();
const memoryNotifications = [];
const memoryComplaints = [];
const memorySandboxTesters = new Map();
let memoryApplicationSequence = 0;

const memoryStore = {
  async listServices(category) {
    return dummyServices
      .filter((service) => !category || service.category === category)
      .map((service) => ({
        ...service,
        templateBody: service.templateBody || getTemplate(service.slug).body,
        templateFields: getTemplate(service.slug).fields,
        templateVersion: service.templateVersion || 1,
      }));
  },
  async findService(slug) {
    const service = findDummyService(slug);
    if (!service) return null;
    return {
      ...service,
      templateBody: service.templateBody || getTemplate(service.slug).body,
      templateFields: getTemplate(service.slug).fields,
      templateVersion: service.templateVersion || 1,
    };
  },
  async createApplication(input) {
    memoryApplicationSequence += 1;
    const application = {
      id: memoryApplicationSequence,
      registrationCode: input.registrationCode,
      serviceId: input.service.id,
      serviceSlug: input.service.slug,
      serviceName: input.service.name,
      applicantName: input.applicant.name,
      nik: input.applicant.nik || '',
      whatsapp: input.applicant.whatsapp,
      address: input.applicant.address,
      purpose: input.applicant.purpose,
      extraData: input.extraData || {},
      status: 'menunggu_pemeriksaan',
      statusLabel: statusLabels.menunggu_pemeriksaan,
      documentCount: input.documents.length,
      documents: input.documents.map((document, index) => ({ id: index + 1, ...document })),
      drafts: [{ id: 1, version: 1, storedName: input.draft.storedName, sha256: input.draft.sha256, verificationTokenHash: input.draft.verificationTokenHash, createdAt: new Date() }],
      history: [{ oldStatus: null, newStatus: 'menunggu_pemeriksaan', citizenNote: 'Pengajuan diterima dan PDF draft dibuat.', createdAt: new Date() }],
      corrections: [],
      assignedOfficialId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      draftStoredName: input.draft.storedName,
    };
    memoryApplications.set(input.registrationCode, application);
    memoryTokens.set(input.downloadTokenHash, {
      registrationCode: input.registrationCode,
      storedName: input.draft.storedName,
      kind: 'draft',
      expiresAt: input.downloadExpiresAt.getTime(),
    });
    return application;
  },
  async findStatus(registrationCode, whatsapp) {
    const application = memoryApplications.get(registrationCode);
    if (!application || application.whatsapp !== whatsapp) return null;
    return application;
  },
  async createDownloadToken({ tokenHash, registrationCode, storedName, kind, expiresAt }) {
    memoryTokens.set(tokenHash, {
      registrationCode, storedName, kind, expiresAt: expiresAt.getTime(),
    });
    return true;
  },
  async findResidentAutofill() { return null; },
  async findDownload(tokenHash) {
    const record = memoryTokens.get(tokenHash);
    if (!record || record.expiresAt < Date.now()) {
      memoryTokens.delete(tokenHash);
      return null;
    }
    return record;
  },
  async getProfile() {
    return kanigoroProfile;
  },
  async createComplaint(input) {
    const complaint = {
      id: memoryComplaints.length + 1,
      trackingCode: input.trackingCode,
      reporterName: input.reporterName,
      whatsapp: input.whatsapp,
      category: input.category,
      body: input.body,
      photoStoredName: input.photoStoredName,
      status: 'baru',
      statusLabel: complaintStatusLabels.baru,
      citizenResponse: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    memoryComplaints.unshift(complaint);
    return complaint;
  },
  async findComplaintStatus(trackingCode, whatsapp) {
    return memoryComplaints.find((item) => item.trackingCode === trackingCode && item.whatsapp === whatsapp) || null;
  },
  async findVerification(tokenHash) {
    for (const application of memoryApplications.values()) {
      const draft = application.drafts.find((item) => item.verificationTokenHash === tokenHash);
      if (draft) {
        return {
          kind: draft.kind || 'draft',
          version: draft.version,
          letterNumber: draft.letterNumber || null,
          issuedAt: draft.issuedAt || null,
          revokedAt: draft.revokedAt || null,
          createdAt: draft.createdAt,
          serviceName: application.serviceName,
          applicationStatus: application.status,
          applicationStatusLabel: application.statusLabel,
          officialName: application.assignedOfficialName || null,
          officialPosition: application.assignedOfficialPosition || null,
        };
      }
    }
    return null;
  },
  async recordChatbotMessage({ messageId }) {
    if (memoryChatbotMessages.has(messageId)) return false;
    memoryChatbotMessages.add(messageId);
    return true;
  },
  async updateDeliveryStatus() {},
  async saveSandboxTester({ phoneHash, apiKey }) {
    memorySandboxTesters.set(phoneHash, encryptText(apiKey));
    return true;
  },
  async findSandboxTesterApiKey(phoneHash) {
    const encrypted = memorySandboxTesters.get(phoneHash);
    return encrypted ? decryptText(encrypted) : null;
  },
  async createNotification(input) {
    memoryNotifications.push(input);
    return memoryNotifications.length;
  },
  async health() {
    return { store: 'memory', database: null };
  },
};

async function mysqlCreateDownloadToken({ tokenHash, applicationId, letterDocumentId, expiresAt }) {
  const [result] = await getPool().query(
    `INSERT INTO download_tokens
      (token_hash, application_id, letter_document_id, purpose, expires_at)
     VALUES (?, ?, ?, 'final', ?)`,
    [tokenHash, applicationId, letterDocumentId, expiresAt],
  );
  return result.insertId;
}

const mysqlStore = {
  listServices: mysqlListServices,
  findService: mysqlFindService,
  createApplication: mysqlCreateApplication,
  findStatus: mysqlFindStatus,
  findDownload: mysqlFindDownload,
  findResidentAutofill: mysqlFindResidentAutofill,
  createDownloadToken: mysqlCreateDownloadToken,
  getProfile: mysqlGetProfile,
  recordChatbotMessage: mysqlRecordChatbotMessage,
  updateDeliveryStatus: mysqlUpdateDeliveryStatus,
  createNotification: mysqlCreateNotification,
  saveSandboxTester: mysqlSaveSandboxTester,
  findSandboxTesterApiKey: mysqlFindSandboxTesterApiKey,
  createComplaint: mysqlCreateComplaint,
  findComplaintStatus: mysqlFindComplaintStatus,
  findVerification: mysqlFindVerification,
  async health() {
    return { store: 'mysql', database: await checkDatabase() };
  },
};

module.exports = config.dataStore === 'memory' ? memoryStore : mysqlStore;
module.exports.statusLabels = statusLabels;
module.exports._memory = { applications: memoryApplications, tokens: memoryTokens, notifications: memoryNotifications, complaints: memoryComplaints };
module.exports.complaintStatusLabels = complaintStatusLabels;
