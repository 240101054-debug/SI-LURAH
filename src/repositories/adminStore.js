const crypto = require('node:crypto');
const config = require('../config/env');
const { getPool } = require('./db');
const store = require('./store');
const { services: dummyServices } = require('../data/services');
const kanigoroProfile = require('../data/kanigoroProfile');
const { getTemplate } = require('../data/letterTemplates');
const { hashPasswordSync } = require('../services/passwords');
const { decryptText, encryptText, hashText } = require('../services/dataCrypto');
const { defaultLetterCodes, defaultNumberFormat, formatLetterNumber, numberingScope } = require('../services/letterNumbering');

const { statusLabels } = store;
const isMemory = config.dataStore === 'memory';

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  };
}

function mapApplication(row) {
  return {
    id: row.id,
    registrationCode: row.registration_code,
    serviceId: row.service_id,
    serviceSlug: row.service_slug,
    serviceName: row.service_name,
    applicantName: row.applicant_name,
    whatsapp: row.whatsapp,
    address: row.address,
    purpose: row.purpose,
    extraData: typeof row.extra_data === 'string' ? JSON.parse(row.extra_data) : (row.extra_data || {}),
    status: row.status,
    statusLabel: statusLabels[row.status] || row.status,
    assignedOfficialId: row.assigned_official_id,
    assignedOfficialName: row.assigned_official_name,
    assignedOfficialPosition: row.assigned_official_position,
    assignedSignatureId: row.assigned_signature_id || null,
    assignedSignatureLabel: row.assigned_signature_label || null,
    assignedSignatureType: row.assigned_signature_type || null,
    assignedSignatureImage: row.assigned_signature_image || null,
    documentCount: Number(row.document_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Memory demo ----------
const memoryUsers = [{
  id: 1,
  name: 'Admin Demo SIKELURAH',
  email: config.admin.demoEmail,
  password_hash: hashPasswordSync(config.admin.demoPassword),
  role: 'super_admin',
  is_active: 1,
  created_at: new Date(),
}];
const memorySessions = new Map();
const memoryOfficials = [];
const memoryServices = dummyServices.map((service, index) => ({ id: index + 1, ...service, requirements: [...service.requirements] }));
let memoryProfile = { ...kanigoroProfile };
const memoryComplaints = store._memory.complaints;
const memoryAudit = [];
const memorySequences = new Map();
const memoryReservations = [];
const memorySigningRequests = [];
const memoryApprovalRequests = [];
const memorySignatures = [];

function memoryApplicationList() {
  return [...store._memory.applications.values()].sort((a, b) => b.id - a.id);
}

function findMemoryApplication(id) {
  return memoryApplicationList().find((item) => item.id === Number(id)) || null;
}

// ---------- Auth & users ----------
async function findUserByEmail(email) {
  if (isMemory) return mapUser(memoryUsers.find((user) => user.email === email && user.is_active));
  const [rows] = await getPool().query(
    'SELECT * FROM users WHERE email = ? AND is_active = TRUE LIMIT 1',
    [email],
  );
  return mapUser(rows[0]);
}

async function createSession({ userId, token, csrfToken, ipAddress, userAgent, expiresAt }) {
  if (isMemory) {
    memorySessions.set(hashToken(token), { userId, csrfToken, expiresAt });
    return;
  }
  await getPool().query(
    `INSERT INTO staff_sessions (user_id, token_hash, csrf_token, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, hashToken(token), csrfToken, ipAddress, userAgent?.slice(0, 500), expiresAt],
  );
  await getPool().query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userId]);
}

async function findSession(token) {
  if (!token) return null;
  if (isMemory) {
    const session = memorySessions.get(hashToken(token));
    if (!session || session.expiresAt < new Date()) return null;
    const user = mapUser(memoryUsers.find((item) => item.id === session.userId && item.is_active));
    return user ? { user, csrfToken: session.csrfToken } : null;
  }
  const [rows] = await getPool().query(
    `SELECT s.csrf_token, u.*
       FROM staff_sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.is_active = TRUE
      LIMIT 1`,
    [hashToken(token)],
  );
  if (!rows.length) return null;
  return { user: mapUser(rows[0]), csrfToken: rows[0].csrf_token };
}

async function deleteSession(token) {
  if (!token) return;
  if (isMemory) {
    memorySessions.delete(hashToken(token));
    return;
  }
  await getPool().query('DELETE FROM staff_sessions WHERE token_hash = ?', [hashToken(token)]);
}

async function listUsers() {
  if (isMemory) return memoryUsers.map(mapUser);
  const [rows] = await getPool().query('SELECT * FROM users ORDER BY role, name');
  return rows.map(mapUser);
}

async function createUser({ name, email, passwordHash, role }) {
  if (isMemory) {
    const user = {
      id: memoryUsers.length + 1, name, email, password_hash: passwordHash, role, is_active: 1, created_at: new Date(),
    };
    memoryUsers.push(user);
    return mapUser(user);
  }
  const [result] = await getPool().query(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [name, email, passwordHash, role],
  );
  return { id: result.insertId, name, email, role, isActive: true };
}

async function audit({ userId, action, objectType, objectId, summary, ipAddress }) {
  if (isMemory) {
    memoryAudit.push({ userId, action, objectType, objectId, summary, ipAddress, createdAt: new Date() });
    return;
  }
  await getPool().query(
    `INSERT INTO audit_logs (user_id, action, object_type, object_id, summary, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId || null, action, objectType, objectId ? String(objectId) : null, summary?.slice(0, 500), ipAddress],
  );
}

// ---------- Dashboard & applications ----------
async function dashboardStats() {
  if (isMemory) {
    const applications = memoryApplicationList();
    return {
      totalApplications: applications.length,
      waiting: applications.filter((item) => item.status === 'menunggu_pemeriksaan').length,
      processing: applications.filter((item) => item.status === 'sedang_diproses').length,
      waitingSignature: applications.filter((item) => item.status === 'menunggu_tanda_tangan').length,
      completed: applications.filter((item) => item.status === 'selesai_diterbitkan').length,
      complaints: memoryComplaints.filter((item) => item.status === 'baru').length,
      households: kanigoroProfile.stats.households,
      residents: kanigoroProfile.stats.residents,
      recentApplications: applications.slice(0, 8),
    };
  }
  const [[counts]] = await getPool().query(
    `SELECT
       (SELECT COUNT(*) FROM applications) AS total_applications,
       (SELECT COUNT(*) FROM applications WHERE status = 'menunggu_pemeriksaan') AS waiting,
       (SELECT COUNT(*) FROM applications WHERE status = 'sedang_diproses') AS processing,
       (SELECT COUNT(*) FROM applications WHERE status = 'menunggu_tanda_tangan') AS waiting_signature,
       (SELECT COUNT(*) FROM applications WHERE status = 'selesai_diterbitkan') AS completed,
       (SELECT COUNT(*) FROM complaints WHERE status = 'baru') AS complaints`,
  );
  let households = kanigoroProfile.stats.households;
  let residents = kanigoroProfile.stats.residents;
  try {
    const [[population]] = await getPool().query(
      'SELECT (SELECT COUNT(*) FROM households) AS households, (SELECT COUNT(*) FROM residents) AS residents',
    );
    if (Number(population.households) > 0) {
      households = Number(population.households);
      residents = Number(population.residents);
    }
  } catch (error) {
    if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
  }
  return {
    totalApplications: Number(counts.total_applications),
    waiting: Number(counts.waiting),
    processing: Number(counts.processing),
    waitingSignature: Number(counts.waiting_signature),
    completed: Number(counts.completed),
    complaints: Number(counts.complaints),
    households,
    residents,
    recentApplications: await listApplications({ limit: 8 }),
  };
}

async function listApplications({ status, query, limit = 100 } = {}) {
  if (isMemory) {
    return memoryApplicationList().filter((item) => {
      if (status && item.status !== status) return false;
      if (query) {
        const haystack = `${item.registrationCode} ${item.applicantName} ${item.whatsapp} ${item.serviceName}`.toLowerCase();
        if (!haystack.includes(query.toLowerCase())) return false;
      }
      return true;
    }).slice(0, limit);
  }
  const where = [];
  const params = [];
  if (status) {
    where.push('a.status = ?');
    params.push(status);
  }
  if (query) {
    where.push('(a.registration_code LIKE ? OR a.applicant_name LIKE ? OR a.whatsapp LIKE ? OR s.name LIKE ?)');
    const like = `%${query}%`;
    params.push(like, like, like, like);
  }
  params.push(Number(limit));
  const [rows] = await getPool().query(
    `SELECT a.*, s.name AS service_name, s.slug AS service_slug,
            o.name AS assigned_official_name, o.position AS assigned_official_position,
            sig.label AS assigned_signature_label, sig.signature_type AS assigned_signature_type,
            sig.image_stored_name AS assigned_signature_image,
            (SELECT COUNT(*) FROM application_documents d WHERE d.application_id = a.id) AS document_count
       FROM applications a
       JOIN services s ON s.id = a.service_id
       LEFT JOIN officials o ON o.id = a.assigned_official_id
       LEFT JOIN official_signatures sig ON sig.id = a.assigned_signature_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ?`,
    params,
  );
  return rows.map(mapApplication);
}

async function getApplication(id) {
  if (isMemory) {
    const application = findMemoryApplication(id);
    if (!application) return null;
    return {
      ...application,
      templateFields: getTemplate(application.serviceSlug).fields,
      templateBody: memoryServices.find((item) => item.slug === application.serviceSlug)?.templateBody
        || getTemplate(application.serviceSlug).body,
      officials: memoryOfficials.filter((item) => item.isActive),
      signatures: memorySignatures.filter((item) => item.isActive).map(mapSignature),
      letterNumber: memoryReservations.find((item) => item.applicationId === application.id && item.status !== 'dibatalkan') || null,
      letterNumberHistory: memoryReservations.filter((item) => item.applicationId === application.id),
    };
  }
  const [rows] = await getPool().query(
    `SELECT a.*, s.name AS service_name, s.slug AS service_slug,
            o.name AS assigned_official_name, o.position AS assigned_official_position,
            sig.label AS assigned_signature_label, sig.signature_type AS assigned_signature_type,
            sig.image_stored_name AS assigned_signature_image,
            (SELECT COUNT(*) FROM application_documents d WHERE d.application_id = a.id) AS document_count
       FROM applications a
       JOIN services s ON s.id = a.service_id
       LEFT JOIN officials o ON o.id = a.assigned_official_id
       LEFT JOIN official_signatures sig ON sig.id = a.assigned_signature_id
      WHERE a.id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) return null;
  const application = mapApplication(rows[0]);
  const [[documents], [drafts], [history], [corrections], [officials], [signatures]] = await Promise.all([
    getPool().query('SELECT * FROM application_documents WHERE application_id = ? ORDER BY id', [id]),
    getPool().query("SELECT * FROM letter_documents WHERE application_id = ? ORDER BY kind, version DESC", [id]),
    getPool().query(
      `SELECT h.*, u.name AS changed_by_name
         FROM application_status_history h
         LEFT JOIN users u ON u.id = h.changed_by
        WHERE h.application_id = ? ORDER BY h.created_at DESC, h.id DESC`,
      [id],
    ),
    getPool().query(
      `SELECT c.*, u.name AS corrected_by_name
         FROM application_corrections c
         LEFT JOIN users u ON u.id = c.corrected_by
        WHERE c.application_id = ? ORDER BY c.created_at DESC, c.id DESC`,
      [id],
    ),
    getPool().query(
      `SELECT o.*
         FROM officials o
        WHERE o.is_active = TRUE
          AND (
            NOT EXISTS (SELECT 1 FROM service_signer_roles r WHERE r.service_id = ?)
            OR o.position IN (SELECT position FROM service_signer_roles WHERE service_id = ?)
          )
        ORDER BY o.sort_order, o.position, o.name`,
      [application.serviceId, application.serviceId],
    ),
    getPool().query(
      `SELECT sig.*, o.name AS official_name, o.position AS official_position
         FROM official_signatures sig
         JOIN officials o ON o.id = sig.official_id
        WHERE sig.is_active = TRUE AND o.is_active = TRUE
        ORDER BY o.sort_order, o.name, sig.is_default DESC, sig.label`,
    ).catch(() => [[]]),
  ]);
  return {
    ...application,
    templateFields: getTemplate(application.serviceSlug).fields,
    templateBody: getTemplate(application.serviceSlug).body,
    documents: documents.map((row) => ({
      id: row.id, originalName: row.original_name, storedName: row.stored_name,
      mimeType: row.mime_type, sizeBytes: Number(row.size_bytes), sha256: row.sha256, createdAt: row.created_at,
    })),
    drafts: drafts.map((row) => ({
      id: row.id, kind: row.kind, version: row.version, storedName: row.stored_name,
      sha256: row.sha256, letterNumber: row.letter_number, createdAt: row.created_at,
    })),
    history: history.map((row) => ({
      oldStatus: row.old_status, newStatus: row.new_status, citizenNote: row.citizen_note,
      internalNote: row.internal_note, changedByName: row.changed_by_name, createdAt: row.created_at,
    })),
    corrections: corrections.map((row) => ({
      fieldName: row.field_name, oldValue: row.old_value, newValue: row.new_value,
      reason: row.reason, draftVersion: row.draft_version,
      correctedByName: row.corrected_by_name, createdAt: row.created_at,
    })),
    officials: officials.map(mapOfficial),
    signatures: signatures.map(mapSignature),
    letterNumber: await getActiveLetterNumber(id),
    letterNumberHistory: await listLetterNumberHistory(id),
  };
}

async function updateApplicationStatus({ id, status, citizenNote, internalNote, userId }) {
  if (isMemory) {
    const application = findMemoryApplication(id);
    if (!application) return false;
    const oldStatus = application.status;
    application.status = status;
    application.statusLabel = statusLabels[status] || status;
    application.updatedAt = new Date();
    application.history.unshift({ oldStatus, newStatus: status, citizenNote, internalNote, createdAt: new Date() });
    return true;
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.query('SELECT status FROM applications WHERE id = ? FOR UPDATE', [id]);
    if (!current) {
      await connection.rollback();
      return false;
    }
    await connection.query('UPDATE applications SET status = ? WHERE id = ?', [status, id]);
    await connection.query(
      `INSERT INTO application_status_history
        (application_id, old_status, new_status, citizen_note, internal_note, changed_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, current.status, status, citizenNote || null, internalNote || null, userId],
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function correctApplication({ id, fields, extraData, reason, userId, draft }) {
  const labels = {
    applicantName: 'Nama pemohon',
    whatsapp: 'Nomor WhatsApp',
    address: 'Alamat',
    purpose: 'Keperluan',
  };
  if (isMemory) {
    const application = findMemoryApplication(id);
    if (!application) return null;
    const changes = Object.entries(fields).filter(([key, value]) => application[key] !== value);
    const extraChanged = extraData && JSON.stringify(application.extraData || {}) !== JSON.stringify(extraData);
    if (!changes.length && !extraChanged) return { changed: false };
    const version = Math.max(...application.drafts.map((item) => item.version), 0) + 1;
    for (const [key, value] of changes) {
      application.corrections.unshift({
        fieldName: labels[key], oldValue: application[key], newValue: value,
        reason, draftVersion: version, createdAt: new Date(),
      });
      application[key] = value;
    }
    if (extraChanged) {
      application.corrections.unshift({
        fieldName: 'Data khusus layanan', oldValue: JSON.stringify(application.extraData || {}),
        newValue: JSON.stringify(extraData), reason, draftVersion: version, createdAt: new Date(),
      });
      application.extraData = extraData;
    }
    application.drafts.unshift({ id: version, kind: 'draft', version, ...draft, createdAt: new Date() });
    application.updatedAt = new Date();
    return { changed: true, version };
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.query('SELECT * FROM applications WHERE id = ? FOR UPDATE', [id]);
    if (!current) {
      await connection.rollback();
      return null;
    }
    const currentValues = {
      applicantName: current.applicant_name,
      whatsapp: current.whatsapp,
      address: current.address,
      purpose: current.purpose,
    };
    const changes = Object.entries(fields).filter(([key, value]) => currentValues[key] !== value);
    const currentExtra = typeof current.extra_data === 'string'
      ? JSON.parse(current.extra_data)
      : (current.extra_data || {});
    const extraChanged = extraData && JSON.stringify(currentExtra) !== JSON.stringify(extraData);
    if (!changes.length && !extraChanged) {
      await connection.rollback();
      return { changed: false };
    }
    const [[versionRow]] = await connection.query(
      "SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM letter_documents WHERE application_id = ? AND kind = 'draft'",
      [id],
    );
    const version = Number(versionRow.next_version);
    await connection.query(
      `UPDATE applications
          SET applicant_name = ?, whatsapp = ?, address = ?, purpose = ?, extra_data = ?
        WHERE id = ?`,
      [fields.applicantName, fields.whatsapp, fields.address, fields.purpose, JSON.stringify(extraData || currentExtra), id],
    );
    for (const [key, value] of changes) {
      await connection.query(
        `INSERT INTO application_corrections
          (application_id, corrected_by, field_name, old_value, new_value, reason, draft_version)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, userId, labels[key], currentValues[key], value, reason || null, version],
      );
    }
    if (extraChanged) {
      await connection.query(
        `INSERT INTO application_corrections
          (application_id, corrected_by, field_name, old_value, new_value, reason, draft_version)
         VALUES (?, ?, 'Data khusus layanan', ?, ?, ?, ?)`,
        [id, userId, JSON.stringify(currentExtra), JSON.stringify(extraData), reason || null, version],
      );
    }
    const [[activeTemplate]] = await connection.query(
      'SELECT id FROM letter_templates WHERE service_id = ? AND is_active = TRUE LIMIT 1',
      [current.service_id],
    );
    await connection.query(
      `INSERT INTO letter_documents
        (application_id, template_id, kind, version, stored_name, sha256, verification_token_hash)
       VALUES (?, ?, 'draft', ?, ?, ?, ?)`,
      [id, activeTemplate?.id || null, version, draft.storedName, draft.sha256, draft.verificationTokenHash || null],
    );
    await connection.commit();
    return { changed: true, version };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function assignOfficial({ applicationId, officialId, signatureId, userId }) {
  if (isMemory) {
    const application = findMemoryApplication(applicationId);
    const official = memoryOfficials.find((item) => item.id === Number(officialId) && item.isActive);
    if (!application || !official) return false;
    let signature = signatureId
      ? memorySignatures.find((item) => item.id === Number(signatureId) && item.officialId === official.id && item.isActive)
      : memorySignatures.find((item) => item.officialId === official.id && item.isActive && item.isDefault)
        || memorySignatures.find((item) => item.officialId === official.id && item.isActive);
    if (signatureId && !signature) return false;
    application.assignedSignatureId = signature?.id || null;
    application.assignedSignatureLabel = signature?.label || null;
    application.assignedSignatureType = signature?.signatureType || null;
    application.assignedSignatureImage = signature?.imageStoredName || null;
    application.assignedOfficialId = official.id;
    application.assignedOfficialName = official.name;
    application.assignedOfficialPosition = official.position;
    await updateApplicationStatus({
      id: applicationId,
      status: 'menunggu_tanda_tangan',
      citizenNote: 'Permohonan diteruskan untuk tanda tangan pejabat berwenang.',
      internalNote: `Pejabat dipilih: ${official.name} (${official.position}). TTE belum dilakukan.`,
      userId,
    });
    return true;
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[application]] = await connection.query('SELECT status FROM applications WHERE id = ? FOR UPDATE', [applicationId]);
    const [[official]] = await connection.query('SELECT * FROM officials WHERE id = ? AND is_active = TRUE', [officialId]);
    if (!application || !official) {
      await connection.rollback();
      return false;
    }
    let signature = null;
    if (signatureId) {
      const [[row]] = await connection.query(
        'SELECT * FROM official_signatures WHERE id = ? AND official_id = ? AND is_active = TRUE',
        [signatureId, officialId],
      );
      signature = row;
      if (!signature) {
        await connection.rollback();
        return false;
      }
    } else {
      const [[row]] = await connection.query(
        `SELECT * FROM official_signatures
          WHERE official_id = ? AND is_active = TRUE
          ORDER BY is_default DESC, id LIMIT 1`,
        [officialId],
      ).catch(() => [[null]]);
      signature = row;
    }
    const [[draft]] = await connection.query(
      "SELECT id FROM letter_documents WHERE application_id = ? AND kind = 'draft' ORDER BY version DESC LIMIT 1",
      [applicationId],
    );
    await connection.query(
      "UPDATE applications SET assigned_official_id = ?, assigned_signature_id = ?, status = 'menunggu_tanda_tangan' WHERE id = ?",
      [officialId, signature?.id || null, applicationId],
    );
    await connection.query(
      `INSERT INTO signing_requests
        (application_id, letter_document_id, official_id, provider, status, error_code)
       VALUES (?, ?, ?, ?, 'menunggu', ?)`,
      [
        applicationId,
        draft?.id || null,
        officialId,
        config.signing?.mode === 'production' ? 'psre' : 'belum_terintegrasi',
        config.signing?.mode === 'production' ? null : 'PSRE_NOT_CONFIGURED',
      ],
    );
    await connection.query(
      `INSERT INTO application_status_history
        (application_id, old_status, new_status, citizen_note, internal_note, changed_by)
       VALUES (?, ?, 'menunggu_tanda_tangan', ?, ?, ?)`,
      [
        applicationId,
        application.status,
        'Permohonan diteruskan untuk tanda tangan pejabat berwenang.',
        `Pejabat dipilih: ${official.name} (${official.position}). Admin tidak menandatangani atas nama pejabat.`,
        userId,
      ],
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function getApplicationFile(applicationId, kind, fileId) {
  const application = await getApplication(applicationId);
  if (!application) return null;
  if (kind === 'document') return application.documents.find((item) => item.id === Number(fileId)) || null;
  return application.drafts.find((item) => item.id === Number(fileId)) || null;
}

// ---------- Officials ----------
function mapOfficial(row) {
  return {
    id: row.id,
    name: row.name,
    position: row.position,
    nip: row.nip,
    delegationType: row.delegation_type || row.delegationType || 'definitif',
    userId: row.user_id || row.userId || null,
    certificateEmail: row.certificate_email || row.certificateEmail || '',
    certificateStatus: row.certificate_status || row.certificateStatus || 'belum',
    isActive: row.is_active === undefined ? Boolean(row.isActive) : Boolean(row.is_active),
    sortOrder: row.sort_order || row.sortOrder || 0,
  };
}

function mapSignature(row) {
  if (!row) return null;
  const official = row.official_name
    ? null
    : memoryOfficials.find((item) => item.id === Number(row.official_id || row.officialId));
  return {
    id: row.id,
    officialId: row.official_id || row.officialId,
    officialName: row.official_name || official?.name || '',
    officialPosition: row.official_position || official?.position || '',
    label: row.label,
    signatureType: row.signature_type || row.signatureType || 'qr',
    qrText: row.qr_text || row.qrText || '',
    imageStoredName: row.image_stored_name || row.imageStoredName || null,
    isDefault: row.is_default === undefined ? Boolean(row.isDefault) : Boolean(row.is_default),
    isActive: row.is_active === undefined ? row.isActive !== false : Boolean(row.is_active),
    createdAt: row.created_at || row.createdAt,
    updatedAt: row.updated_at || row.updatedAt,
  };
}

async function listSignatures() {
  if (isMemory) return memorySignatures.map(mapSignature);
  const [rows] = await getPool().query(
    `SELECT sig.*, o.name AS official_name, o.position AS official_position
       FROM official_signatures sig
       JOIN officials o ON o.id = sig.official_id
      ORDER BY o.sort_order, o.name, sig.is_default DESC, sig.label`,
  );
  return rows.map(mapSignature);
}

async function createSignature(fields) {
  if (isMemory) {
    if (fields.isDefault) {
      memorySignatures.forEach((item) => {
        if (item.officialId === Number(fields.officialId)) item.isDefault = false;
      });
    }
    const signature = {
      id: memorySignatures.length ? Math.max(...memorySignatures.map((item) => item.id)) + 1 : 1,
      officialId: Number(fields.officialId),
      label: fields.label,
      signatureType: fields.signatureType,
      qrText: fields.qrText || '',
      imageStoredName: fields.imageStoredName || null,
      isDefault: Boolean(fields.isDefault),
      isActive: fields.isActive !== false,
      createdAt: new Date(),
    };
    memorySignatures.push(signature);
    return mapSignature(signature);
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    if (fields.isDefault) {
      await connection.query('UPDATE official_signatures SET is_default = FALSE WHERE official_id = ?', [fields.officialId]);
    }
    const [result] = await connection.query(
      `INSERT INTO official_signatures
        (official_id, label, signature_type, qr_text, image_stored_name, is_default, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fields.officialId, fields.label, fields.signatureType, fields.qrText || null,
        fields.imageStoredName || null, Boolean(fields.isDefault), fields.isActive !== false,
        fields.createdBy || null,
      ],
    );
    await connection.commit();
    return { id: result.insertId, ...fields };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function updateSignature(id, fields) {
  if (isMemory) {
    const signature = memorySignatures.find((item) => item.id === Number(id));
    if (!signature) return null;
    if (fields.isDefault) {
      memorySignatures.forEach((item) => {
        if (item.officialId === Number(fields.officialId) && item.id !== Number(id)) item.isDefault = false;
      });
    }
    Object.assign(signature, {
      officialId: Number(fields.officialId),
      label: fields.label,
      signatureType: fields.signatureType,
      qrText: fields.qrText || '',
      imageStoredName: fields.imageStoredName || signature.imageStoredName,
      isDefault: Boolean(fields.isDefault),
      isActive: fields.isActive !== false,
      updatedAt: new Date(),
    });
    return mapSignature(signature);
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    if (fields.isDefault) {
      await connection.query(
        'UPDATE official_signatures SET is_default = FALSE WHERE official_id = ? AND id <> ?',
        [fields.officialId, id],
      );
    }
    const [result] = await connection.query(
      `UPDATE official_signatures
          SET official_id=?, label=?, signature_type=?, qr_text=?,
              image_stored_name=COALESCE(?, image_stored_name),
              is_default=?, is_active=?
        WHERE id=?`,
      [
        fields.officialId, fields.label, fields.signatureType, fields.qrText || null,
        fields.imageStoredName || null, Boolean(fields.isDefault), fields.isActive !== false, id,
      ],
    );
    await connection.commit();
    return result.affectedRows ? { id: Number(id), ...fields } : null;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function deleteSignature(id) {
  if (isMemory) {
    const index = memorySignatures.findIndex((item) => item.id === Number(id));
    if (index < 0) return null;
    const [removed] = memorySignatures.splice(index, 1);
    return mapSignature(removed);
  }
  const [[signature]] = await getPool().query('SELECT * FROM official_signatures WHERE id = ?', [id]);
  if (!signature) return null;
  await getPool().query('DELETE FROM official_signatures WHERE id = ?', [id]);
  return mapSignature(signature);
}

async function getSignature(id) {
  if (isMemory) return mapSignature(memorySignatures.find((item) => item.id === Number(id)));
  const [rows] = await getPool().query(
    `SELECT sig.*, o.name AS official_name, o.position AS official_position
       FROM official_signatures sig
       JOIN officials o ON o.id = sig.official_id
      WHERE sig.id = ? LIMIT 1`,
    [id],
  );
  return mapSignature(rows[0]);
}

async function listOfficials() {
  if (isMemory) return memoryOfficials.map(mapOfficial);
  const [rows] = await getPool().query('SELECT * FROM officials ORDER BY sort_order, position, name');
  return rows.map(mapOfficial);
}

async function createOfficial({ name, position, nip, delegationType, userId, certificateEmail, certificateStatus }) {
  if (isMemory) {
    const official = {
      id: memoryOfficials.length + 1, name, position, nip, delegationType,
      userId: userId ? Number(userId) : null,
      certificateEmail: certificateEmail || '',
      certificateStatus: certificateStatus || 'belum',
      isActive: true, sortOrder: memoryOfficials.length,
    };
    memoryOfficials.push(official);
    return mapOfficial(official);
  }
  const [result] = await getPool().query(
    `INSERT INTO officials
      (user_id, name, position, nip, delegation_type, certificate_email, certificate_status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      userId || null, name, position, nip || null, delegationType || 'definitif',
      certificateEmail || null, certificateStatus || 'belum',
    ],
  );
  return {
    id: result.insertId, name, position, nip, delegationType,
    userId: userId ? Number(userId) : null,
    certificateEmail: certificateEmail || '',
    certificateStatus: certificateStatus || 'belum',
    isActive: true,
  };
}

async function toggleOfficial(id) {
  if (isMemory) {
    const official = memoryOfficials.find((item) => item.id === Number(id));
    if (!official) return false;
    official.isActive = !official.isActive;
    return true;
  }
  const [result] = await getPool().query('UPDATE officials SET is_active = NOT is_active WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

// ---------- Services, profile, complaints ----------
async function listServicesAdmin() {
  if (isMemory) return memoryServices;
  const [rows] = await getPool().query(
    `SELECT s.*, c.name AS category_name
       FROM services s JOIN service_categories c ON c.id = s.category_id
      ORDER BY c.sort_order, s.id`,
  );
  return rows.map((row) => ({
    id: row.id, slug: row.slug, categoryName: row.category_name, name: row.name,
    description: row.description || '', processText: row.process_text || '',
    estimate: row.estimate_text || '', online: Boolean(row.is_online),
    active: Boolean(row.is_active), verified: Boolean(row.is_verified),
  }));
}

async function updateService(id, fields, userId) {
  if (isMemory) {
    const service = memoryServices.find((item) => item.id === Number(id));
    if (!service) return false;
    Object.assign(service, {
      name: fields.name,
      description: fields.description,
      process: fields.processText.split('\n').filter(Boolean),
      estimate: fields.estimate,
      online: fields.online,
      verified: fields.verified,
    });
    return true;
  }
  const [result] = await getPool().query(
    `UPDATE services
        SET name = ?, description = ?, process_text = ?, estimate_text = ?,
            is_online = ?, is_active = ?, is_verified = ?,
            verified_at = CASE WHEN ? THEN NOW() ELSE NULL END,
            updated_by = ?
      WHERE id = ?`,
    [
      fields.name, fields.description, fields.processText, fields.estimate,
      fields.online, fields.active, fields.verified, fields.verified, userId, id,
    ],
  );
  return result.affectedRows > 0;
}

async function updateProfile(fields) {
  if (isMemory) {
    memoryProfile = { ...memoryProfile, ...fields };
    return memoryProfile;
  }
  await getPool().query(
    `INSERT INTO village_profiles
      (id, name, history, vision, mission, organization_text, address, operating_hours, official_phone, official_email)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      name = VALUES(name), history = VALUES(history), vision = VALUES(vision),
      mission = VALUES(mission), organization_text = VALUES(organization_text),
      address = VALUES(address), operating_hours = VALUES(operating_hours),
      official_phone = VALUES(official_phone), official_email = VALUES(official_email)`,
    [
      fields.name, fields.history, fields.vision, fields.mission, fields.organizationText,
      fields.address, fields.operatingHours, fields.officialPhone, fields.officialEmail,
    ],
  );
  return fields;
}

async function getProfileAdmin() {
  if (isMemory) return memoryProfile;
  const profile = await store.getProfile();
  const [rows] = await getPool().query('SELECT * FROM village_profiles WHERE id = 1 LIMIT 1');
  return {
    ...profile,
    history: rows[0]?.history || '',
    vision: rows[0]?.vision || '',
    mission: rows[0]?.mission || '',
    organizationText: rows[0]?.organization_text || '',
  };
}

async function listComplaints() {
  if (isMemory) return memoryComplaints;
  const [rows] = await getPool().query('SELECT * FROM complaints ORDER BY created_at DESC LIMIT 100');
  return rows.map((row) => ({
    id: row.id, trackingCode: row.tracking_code, reporterName: row.reporter_name,
    whatsapp: row.whatsapp, category: row.category, body: row.body, status: row.status,
    citizenResponse: row.citizen_response, photoStoredName: row.photo_stored_name, createdAt: row.created_at,
  }));
}

async function updateComplaint(id, status, citizenResponse, userId) {
  if (isMemory) {
    const complaint = memoryComplaints.find((item) => item.id === Number(id));
    if (!complaint) return false;
    complaint.status = status;
    complaint.citizenResponse = citizenResponse;
    return true;
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.query('SELECT status FROM complaints WHERE id = ? FOR UPDATE', [id]);
    if (!current) {
      await connection.rollback();
      return false;
    }
    await connection.query(
      'UPDATE complaints SET status = ?, citizen_response = ?, assigned_to = ? WHERE id = ?',
      [status, citizenResponse || null, userId, id],
    );
    await connection.query(
      `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, note, changed_by)
       VALUES (?, ?, ?, ?, ?)`,
      [id, current.status, status, citizenResponse || null, userId],
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// ---------- Letter templates ----------
async function listLetterTemplates() {
  if (isMemory) {
    return memoryServices.map((service) => ({
      serviceId: service.id,
      serviceSlug: service.slug,
      serviceName: service.name,
      version: service.templateVersion || 1,
      body: service.templateBody || getTemplate(service.slug).body,
      numberFormat: service.numberFormat || defaultNumberFormat,
      letterCode: service.letterCode || defaultLetterCodes[service.slug] || 'SURAT',
      nextNumber: (memorySequences.get(numberingScope(service.slug)) || 0) + 1,
      fields: getTemplate(service.slug).fields,
    }));
  }
  const [rows] = await getPool().query(
    `SELECT s.id AS service_id, s.slug, s.name AS service_name, s.letter_code,
            t.version, t.body_template, t.number_format, t.is_active,
            seq.last_number
       FROM services s
       LEFT JOIN letter_templates t ON t.service_id = s.id AND t.is_active = TRUE
       LEFT JOIN letter_number_sequences seq
         ON seq.scope_key = CONCAT(s.slug, ':', YEAR(CURDATE()))
      WHERE s.is_active = TRUE
      ORDER BY s.category_id, s.id`,
  );
  return rows.map((row) => ({
    serviceId: row.service_id,
    serviceSlug: row.slug,
    serviceName: row.service_name,
    version: row.version || 0,
    body: row.body_template || getTemplate(row.slug).body,
    numberFormat: row.number_format || defaultNumberFormat,
    letterCode: row.letter_code || defaultLetterCodes[row.slug] || 'SURAT',
    nextNumber: Number(row.last_number || 0) + 1,
    fields: getTemplate(row.slug).fields,
  }));
}

async function updateLetterTemplate(serviceId, { body, numberFormat, letterCode, nextNumber }, userId) {
  if (isMemory) {
    const service = memoryServices.find((item) => item.id === Number(serviceId));
    if (!service) return null;
    service.templateBody = body;
    service.numberFormat = numberFormat;
    service.letterCode = letterCode || service.letterCode;
    if (nextNumber) memorySequences.set(numberingScope(service.slug), Math.max(0, Number(nextNumber) - 1));
    service.templateVersion = (service.templateVersion || 1) + 1;
    return service.templateVersion;
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[service]] = await connection.query('SELECT id, slug FROM services WHERE id = ? FOR UPDATE', [serviceId]);
    if (!service) {
      await connection.rollback();
      return null;
    }
    const [[versionRow]] = await connection.query(
      'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM letter_templates WHERE service_id = ?',
      [serviceId],
    );
    const version = Number(versionRow.next_version);
    await connection.query('UPDATE letter_templates SET is_active = FALSE WHERE service_id = ?', [serviceId]);
    await connection.query(
      `INSERT INTO letter_templates
        (service_id, version, body_template, number_format, is_active, approved_by, approved_at)
       VALUES (?, ?, ?, ?, TRUE, ?, NOW())`,
      [serviceId, version, body, numberFormat || null, userId],
    );
    if (letterCode) {
      await connection.query('UPDATE services SET letter_code = ? WHERE id = ?', [letterCode, serviceId]);
    }
    if (nextNumber) {
      const scope = numberingScope(service.slug);
      await connection.query(
        `INSERT INTO letter_number_sequences (scope_key, service_id, year, last_number, updated_by)
         VALUES (?, ?, YEAR(CURDATE()), ?, ?)
         ON DUPLICATE KEY UPDATE last_number = VALUES(last_number), updated_by = VALUES(updated_by)`,
        [scope, serviceId, Math.max(0, Number(nextNumber) - 1), userId],
      );
    }
    await connection.commit();
    return version;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function addDraftVersion(applicationId, draft) {
  if (isMemory) {
    const application = findMemoryApplication(applicationId);
    if (!application) return null;
    const version = Math.max(...application.drafts.map((item) => item.version), 0) + 1;
    application.drafts.unshift({ id: version, kind: 'draft', version, ...draft, createdAt: new Date() });
    return version;
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[application]] = await connection.query('SELECT service_id FROM applications WHERE id = ? FOR UPDATE', [applicationId]);
    if (!application) {
      await connection.rollback();
      return null;
    }
    const [[versionRow]] = await connection.query(
      "SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM letter_documents WHERE application_id = ? AND kind = 'draft'",
      [applicationId],
    );
    const version = Number(versionRow.next_version);
    const [[template]] = await connection.query(
      'SELECT id FROM letter_templates WHERE service_id = ? AND is_active = TRUE LIMIT 1',
      [application.service_id],
    );
    await connection.query(
      `INSERT INTO letter_documents
        (application_id, template_id, kind, version, stored_name, sha256, verification_token_hash)
       VALUES (?, ?, 'draft', ?, ?, ?, ?)`,
      [applicationId, template?.id || null, version, draft.storedName, draft.sha256, draft.verificationTokenHash || null],
    );
    await connection.commit();
    return version;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// ---------- Letter numbering ----------
function mapReservation(row) {
  if (!row) return null;
  return {
    id: row.id,
    applicationId: row.application_id,
    serviceId: row.service_id,
    scopeKey: row.scope_key,
    sequenceNumber: row.sequence_number,
    letterNumber: row.letter_number,
    status: row.status,
    isManual: Boolean(row.is_manual),
    reason: row.reason,
    reservedAt: row.reserved_at,
    issuedAt: row.issued_at,
    cancelledAt: row.cancelled_at,
  };
}

async function getActiveLetterNumber(applicationId) {
  if (isMemory) {
    return memoryReservations.find((item) => item.applicationId === Number(applicationId) && item.status !== 'dibatalkan') || null;
  }
  const [rows] = await getPool().query(
    `SELECT * FROM letter_number_reservations
      WHERE application_id = ? AND status IN ('dicadangkan','diterbitkan')
      ORDER BY id DESC LIMIT 1`,
    [applicationId],
  );
  return mapReservation(rows[0]);
}

async function listLetterNumberHistory(applicationId) {
  if (isMemory) return memoryReservations.filter((item) => item.applicationId === Number(applicationId));
  const [rows] = await getPool().query(
    'SELECT * FROM letter_number_reservations WHERE application_id = ? ORDER BY id DESC',
    [applicationId],
  );
  return rows.map(mapReservation);
}

async function reserveLetterNumber({ applicationId, userId, manualNumber, reason }) {
  const existing = await getActiveLetterNumber(applicationId);
  if (existing) return { reservation: existing, alreadyReserved: true };

  if (isMemory) {
    const application = findMemoryApplication(applicationId);
    if (!application) return null;
    const service = memoryServices.find((item) => item.slug === application.serviceSlug);
    const scope = numberingScope(application.serviceSlug);
    let sequence = null;
    let letterNumber = String(manualNumber || '').trim();
    if (letterNumber) {
      if (memoryReservations.some((item) => item.letterNumber === letterNumber)) {
        const error = new Error('Nomor surat manual sudah pernah digunakan.');
        error.code = 'LETTER_NUMBER_DUPLICATE';
        throw error;
      }
    } else {
      do {
        sequence = (memorySequences.get(scope) || 0) + 1;
        memorySequences.set(scope, sequence);
        letterNumber = formatLetterNumber(service?.numberFormat || defaultNumberFormat, {
          sequence,
          code: service?.letterCode || defaultLetterCodes[application.serviceSlug],
        });
      } while (memoryReservations.some((item) => item.letterNumber === letterNumber));
    }
    const reservation = {
      id: memoryReservations.length + 1,
      applicationId: application.id,
      serviceId: service?.id,
      scopeKey: scope,
      sequenceNumber: sequence,
      letterNumber,
      status: 'dicadangkan',
      isManual: Boolean(manualNumber),
      reason: reason || null,
      reservedAt: new Date(),
    };
    memoryReservations.unshift(reservation);
    return { reservation, alreadyReserved: false };
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[application]] = await connection.query(
      `SELECT a.id, a.service_id, s.slug, s.letter_code, t.number_format
         FROM applications a
         JOIN services s ON s.id = a.service_id
         LEFT JOIN letter_templates t ON t.service_id = s.id AND t.is_active = TRUE
        WHERE a.id = ? FOR UPDATE`,
      [applicationId],
    );
    if (!application) {
      await connection.rollback();
      return null;
    }
    const [[active]] = await connection.query(
      `SELECT * FROM letter_number_reservations
        WHERE application_id = ? AND status IN ('dicadangkan','diterbitkan')
        ORDER BY id DESC LIMIT 1`,
      [applicationId],
    );
    if (active) {
      await connection.commit();
      return { reservation: mapReservation(active), alreadyReserved: true };
    }

    const scope = numberingScope(application.slug);
    let sequence = null;
    let letterNumber = String(manualNumber || '').trim();
    if (!letterNumber) {
      await connection.query(
        `INSERT IGNORE INTO letter_number_sequences (scope_key, service_id, year, last_number, updated_by)
         VALUES (?, ?, YEAR(CURDATE()), 0, ?)`,
        [scope, application.service_id, userId],
      );
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const [[sequenceRow]] = await connection.query(
          'SELECT last_number FROM letter_number_sequences WHERE scope_key = ? FOR UPDATE',
          [scope],
        );
        sequence = Number(sequenceRow.last_number) + 1;
        await connection.query(
          'UPDATE letter_number_sequences SET last_number = ?, updated_by = ? WHERE scope_key = ?',
          [sequence, userId, scope],
        );
        letterNumber = formatLetterNumber(application.number_format || defaultNumberFormat, {
          sequence,
          code: application.letter_code || defaultLetterCodes[application.slug],
        });
        const [[duplicate]] = await connection.query(
          'SELECT id FROM letter_number_reservations WHERE letter_number = ? LIMIT 1',
          [letterNumber],
        );
        if (!duplicate) break;
        letterNumber = '';
      }
      if (!letterNumber) throw new Error('Tidak dapat membuat nomor surat unik.');
    }

    const [result] = await connection.query(
      `INSERT INTO letter_number_reservations
        (application_id, service_id, scope_key, sequence_number, letter_number, is_manual, reason, reserved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [applicationId, application.service_id, scope, sequence, letterNumber, Boolean(manualNumber), reason || null, userId],
    );
    await connection.commit();
    return {
      reservation: {
        id: result.insertId,
        applicationId: Number(applicationId),
        serviceId: application.service_id,
        scopeKey: scope,
        sequenceNumber: sequence,
        letterNumber,
        status: 'dicadangkan',
        isManual: Boolean(manualNumber),
        reason: reason || null,
        reservedAt: new Date(),
      },
      alreadyReserved: false,
    };
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      const duplicate = new Error('Nomor surat sudah pernah digunakan.');
      duplicate.code = 'LETTER_NUMBER_DUPLICATE';
      throw duplicate;
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function cancelLetterNumber({ applicationId, userId, reason }) {
  if (isMemory) {
    const reservation = memoryReservations.find(
      (item) => item.applicationId === Number(applicationId) && item.status === 'dicadangkan',
    );
    if (!reservation) return false;
    reservation.status = 'dibatalkan';
    reservation.reason = reason || reservation.reason;
    reservation.cancelledAt = new Date();
    return true;
  }
  const [result] = await getPool().query(
    `UPDATE letter_number_reservations
        SET status = 'dibatalkan', reason = ?, cancelled_by = ?, cancelled_at = NOW()
      WHERE application_id = ? AND status = 'dicadangkan'`,
    [reason || null, userId, applicationId],
  );
  return result.affectedRows > 0;
}

async function markLetterNumberIssued(applicationId) {
  if (isMemory) {
    const reservation = memoryReservations.find(
      (item) => item.applicationId === Number(applicationId) && item.status === 'dicadangkan',
    );
    if (!reservation) return false;
    reservation.status = 'diterbitkan';
    reservation.issuedAt = new Date();
    return true;
  }
  const [result] = await getPool().query(
    `UPDATE letter_number_reservations
        SET status = 'diterbitkan', issued_at = NOW()
      WHERE application_id = ? AND status = 'dicadangkan'`,
    [applicationId],
  );
  return result.affectedRows > 0;
}

// ---------- PSrE signing ----------
function mapSigningRequest(row) {
  if (!row) return null;
  return {
    id: row.id,
    applicationId: row.application_id,
    officialId: row.official_id,
    provider: row.provider,
    mode: row.mode,
    transactionId: row.external_transaction_id,
    status: row.status,
    unsignedStoredName: row.unsigned_stored_name,
    unsignedSha256: row.unsigned_sha256,
    signedStoredName: row.signed_stored_name,
    signedSha256: row.signed_sha256,
    signingUrl: row.signing_url,
    expiresAt: row.expires_at,
    certificateSubject: row.certificate_subject,
    certificateSerial: row.certificate_serial,
    signedAt: row.signed_at,
    failureReason: row.failure_reason,
    requestedAt: row.requested_at,
    completedAt: row.completed_at,
    registrationCode: row.registration_code,
    serviceName: row.service_name,
    applicantName: row.applicant_name,
    officialName: row.official_name,
    officialPosition: row.official_position,
    officialUserId: row.official_user_id,
  };
}

async function listSigningQueue(user) {
  if (isMemory) {
    return memorySigningRequests
      .filter((item) => user.role !== 'pejabat' || item.officialUserId === user.id)
      .map((item) => ({ ...item }));
  }
  const params = [];
  let filter = '';
  if (user.role === 'pejabat') {
    filter = 'WHERE o.user_id = ?';
    params.push(user.id);
  }
  const [rows] = await getPool().query(
    `SELECT sr.*, a.registration_code, a.applicant_name, s.name AS service_name,
            o.name AS official_name, o.position AS official_position, o.user_id AS official_user_id
       FROM signing_requests sr
       JOIN applications a ON a.id = sr.application_id
       JOIN services s ON s.id = a.service_id
       JOIN officials o ON o.id = sr.official_id
       ${filter}
      ORDER BY sr.id DESC LIMIT 100`,
    params,
  );
  return rows.map(mapSigningRequest);
}

async function createSigningSession({ applicationId, transactionId, unsignedStoredName, unsignedSha256 }) {
  const application = await getApplication(applicationId);
  if (!application?.assignedOfficialId) return null;
  const officials = await listOfficials();
  const official = officials.find((item) => item.id === application.assignedOfficialId);
  if (!official) return null;
  const expiresAt = new Date(Date.now() + config.signing.sessionTtlMinutes * 60000);

  if (isMemory) {
    const request = {
      id: memorySigningRequests.length + 1,
      applicationId: application.id,
      officialId: official.id,
      provider: config.signing.provider,
      mode: config.signing.mode,
      transactionId,
      status: 'proses',
      unsignedStoredName,
      unsignedSha256,
      expiresAt,
      requestedAt: new Date(),
      registrationCode: application.registrationCode,
      serviceName: application.serviceName,
      applicantName: application.applicantName,
      officialName: official.name,
      officialPosition: official.position,
      officialUserId: official.userId,
    };
    memorySigningRequests.unshift(request);
    return { request: { ...request }, application, official };
  }

  const [result] = await getPool().query(
    `INSERT INTO signing_requests
      (application_id, official_id, provider, mode, external_transaction_id, status,
       unsigned_stored_name, unsigned_sha256, expires_at)
     VALUES (?, ?, ?, ?, ?, 'proses', ?, ?, ?)`,
    [
      application.id, official.id, config.signing.provider, config.signing.mode,
      transactionId, unsignedStoredName, unsignedSha256, expiresAt,
    ],
  );
  return {
    request: {
      id: result.insertId,
      applicationId: application.id,
      officialId: official.id,
      provider: config.signing.provider,
      mode: config.signing.mode,
      transactionId,
      status: 'proses',
      unsignedStoredName,
      unsignedSha256,
      expiresAt,
      officialUserId: official.userId,
    },
    application,
    official,
  };
}

async function updateSigningSession(transactionId, fields) {
  if (isMemory) {
    const request = memorySigningRequests.find((item) => item.transactionId === transactionId);
    if (!request) return false;
    Object.assign(request, fields);
    return true;
  }
  const [result] = await getPool().query(
    `UPDATE signing_requests
        SET external_transaction_id = COALESCE(?, external_transaction_id),
            signing_url = ?, status = ?, provider_payload = ?, failure_reason = ?
      WHERE external_transaction_id = ?`,
    [
      fields.providerTransactionId || null,
      fields.signingUrl || null,
      fields.status || 'proses',
      fields.providerPayload ? JSON.stringify(fields.providerPayload) : null,
      fields.failureReason || null,
      transactionId,
    ],
  );
  return result.affectedRows > 0;
}

async function findSigningRequest(transactionId) {
  if (isMemory) {
    const request = memorySigningRequests.find(
      (item) => item.transactionId === transactionId || item.providerTransactionId === transactionId,
    );
    return request ? { ...request } : null;
  }
  const [rows] = await getPool().query(
    `SELECT sr.*, a.registration_code, a.applicant_name, s.name AS service_name,
            o.name AS official_name, o.position AS official_position, o.user_id AS official_user_id
       FROM signing_requests sr
       JOIN applications a ON a.id = sr.application_id
       JOIN services s ON s.id = a.service_id
       JOIN officials o ON o.id = sr.official_id
      WHERE sr.external_transaction_id = ? LIMIT 1`,
    [transactionId],
  );
  return mapSigningRequest(rows[0]);
}

async function completeMockSigning(transactionId, signedStoredName, signedSha256) {
  if (isMemory) {
    const request = memorySigningRequests.find((item) => item.transactionId === transactionId);
    if (!request) return false;
    Object.assign(request, {
      status: 'berhasil',
      signedStoredName,
      signedSha256,
      signedAt: new Date(),
      completedAt: new Date(),
      certificateSubject: 'SIMULASI - BUKAN SERTIFIKAT PSrE',
    });
    return true;
  }
  const [result] = await getPool().query(
    `UPDATE signing_requests
        SET status = 'berhasil', signed_stored_name = ?, signed_sha256 = ?,
            certificate_subject = 'SIMULASI - BUKAN SERTIFIKAT PSrE',
            signed_at = NOW(), completed_at = NOW()
      WHERE external_transaction_id = ? AND mode = 'mock'`,
    [signedStoredName, signedSha256, transactionId],
  );
  return result.affectedRows > 0;
}

async function completeProductionSigning({
  transactionId, signedStoredName, signedSha256, verificationTokenHash,
  certificateSubject, certificateSerial, signedAt, providerPayload,
}) {
  if (isMemory) {
    const request = memorySigningRequests.find(
      (item) => item.transactionId === transactionId || item.providerTransactionId === transactionId,
    );
    if (!request || request.mode !== 'production') return null;
    const application = findMemoryApplication(request.applicationId);
    if (!application) return null;
    Object.assign(request, {
      status: 'berhasil', signedStoredName, signedSha256, certificateSubject,
      certificateSerial, signedAt: signedAt || new Date(), completedAt: new Date(),
    });
    application.status = 'selesai_diterbitkan';
    application.drafts.unshift({
      id: Date.now(), kind: 'final', version: 1, storedName: signedStoredName,
      sha256: signedSha256, letterNumber: application.letterNumber?.letterNumber,
      issuedAt: signedAt || new Date(), createdAt: new Date(),
    });
    await markLetterNumberIssued(application.id);
    return { applicationId: application.id, registrationCode: application.registrationCode };
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[request]] = await connection.query(
      'SELECT * FROM signing_requests WHERE external_transaction_id = ? FOR UPDATE',
      [transactionId],
    );
    if (!request || request.mode !== 'production') {
      await connection.rollback();
      return null;
    }
    if (request.status === 'berhasil') {
      const [[application]] = await connection.query(
        'SELECT registration_code FROM applications WHERE id = ?',
        [request.application_id],
      );
      await connection.commit();
      return { applicationId: request.application_id, registrationCode: application.registration_code, alreadyCompleted: true };
    }
    const [[reservation]] = await connection.query(
      `SELECT letter_number FROM letter_number_reservations
        WHERE application_id = ? AND status IN ('dicadangkan','diterbitkan')
        ORDER BY id DESC LIMIT 1`,
      [request.application_id],
    );
    const [documentResult] = await connection.query(
      `INSERT INTO letter_documents
        (application_id, kind, version, stored_name, sha256, letter_number,
         verification_token_hash, issued_at)
       VALUES (?, 'final', 1, ?, ?, ?, ?, ?)`,
      [
        request.application_id, signedStoredName, signedSha256,
        reservation?.letter_number || null, verificationTokenHash,
        signedAt || new Date(),
      ],
    );
    await connection.query(
      `UPDATE signing_requests
          SET status = 'berhasil', signed_stored_name = ?, signed_sha256 = ?,
              certificate_subject = ?, certificate_serial = ?, signed_at = ?,
              completed_at = NOW(), provider_payload = ?
        WHERE id = ?`,
      [
        signedStoredName, signedSha256, certificateSubject || null,
        certificateSerial || null, signedAt || new Date(),
        providerPayload ? JSON.stringify(providerPayload) : null, request.id,
      ],
    );
    const [[application]] = await connection.query(
      'SELECT registration_code, status FROM applications WHERE id = ? FOR UPDATE',
      [request.application_id],
    );
    await connection.query(
      "UPDATE applications SET status = 'selesai_diterbitkan' WHERE id = ?",
      [request.application_id],
    );
    await connection.query(
      `INSERT INTO application_status_history
        (application_id, old_status, new_status, citizen_note, internal_note)
       VALUES (?, ?, 'selesai_diterbitkan', ?, ?)`,
      [
        request.application_id, application.status,
        'Surat selesai diterbitkan dan telah ditandatangani secara elektronik.',
        'TTE PSrE berhasil; PDF final tersimpan.',
      ],
    );
    await connection.query(
      `UPDATE letter_number_reservations
          SET status = 'diterbitkan', issued_at = NOW()
        WHERE application_id = ? AND status = 'dicadangkan'`,
      [request.application_id],
    );
    await connection.commit();
    return { applicationId: request.application_id, registrationCode: application.registration_code, letterDocumentId: documentResult.insertId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function failSigningRequest(transactionId, reason) {
  if (isMemory) {
    const request = memorySigningRequests.find((item) => item.transactionId === transactionId);
    if (!request) return false;
    request.status = 'gagal';
    request.failureReason = reason;
    request.completedAt = new Date();
    return true;
  }
  const [result] = await getPool().query(
    `UPDATE signing_requests
        SET status = 'gagal', failure_reason = ?, completed_at = NOW()
      WHERE external_transaction_id = ?`,
    [reason, transactionId],
  );
  return result.affectedRows > 0;
}

// ---------- Official approval QR ----------
async function createApprovalRequest({ applicationId, officialId, tokenHash, createdBy, expiresAt }) {
  if (isMemory) {
    memoryApprovalRequests.forEach((item) => {
      if (item.applicationId === Number(applicationId) && item.status === 'menunggu') item.status = 'kedaluwarsa';
    });
    const request = {
      id: memoryApprovalRequests.length + 1,
      applicationId: Number(applicationId),
      officialId: Number(officialId),
      tokenHash,
      status: 'menunggu',
      createdBy,
      expiresAt,
      createdAt: new Date(),
    };
    memoryApprovalRequests.unshift(request);
    return { ...request };
  }
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      "UPDATE approval_requests SET status = 'kedaluwarsa' WHERE application_id = ? AND status = 'menunggu'",
      [applicationId],
    );
    const [result] = await connection.query(
      `INSERT INTO approval_requests
        (application_id, official_id, token_hash, created_by, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
      [applicationId, officialId, tokenHash, createdBy, expiresAt],
    );
    await connection.commit();
    return { id: result.insertId, applicationId: Number(applicationId), officialId: Number(officialId), status: 'menunggu', expiresAt };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function findApprovalRequest(tokenHash) {
  if (isMemory) {
    const request = memoryApprovalRequests.find((item) => item.tokenHash === tokenHash);
    if (!request) return null;
    const official = memoryOfficials.find((item) => item.id === request.officialId);
    return {
      ...request,
      officialName: official?.name,
      officialPosition: official?.position,
      officialUserId: official?.userId,
      expired: request.expiresAt < new Date(),
    };
  }
  const [rows] = await getPool().query(
    `SELECT ar.*, o.name AS official_name, o.position AS official_position, o.user_id AS official_user_id
       FROM approval_requests ar
       JOIN officials o ON o.id = ar.official_id
      WHERE ar.token_hash = ? LIMIT 1`,
    [tokenHash],
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    id: row.id,
    applicationId: row.application_id,
    officialId: row.official_id,
    status: row.status,
    note: row.note,
    expiresAt: row.expires_at,
    decidedAt: row.decided_at,
    officialName: row.official_name,
    officialPosition: row.official_position,
    officialUserId: row.official_user_id,
    expired: new Date(row.expires_at) < new Date(),
  };
}

async function decideApprovalRequest({ tokenHash, userId, decision, note }) {
  const approval = await findApprovalRequest(tokenHash);
  if (!approval || approval.expired || approval.status !== 'menunggu') return null;
  if (!approval.officialUserId || Number(approval.officialUserId) !== Number(userId)) return null;

  const applicationStatus = decision === 'disetujui'
    ? 'menunggu_tanda_tangan'
    : decision === 'perlu_perbaikan' ? 'perlu_perbaikan' : 'ditolak';
  const citizenNote = decision === 'disetujui'
    ? 'Permohonan telah disetujui pejabat dan menunggu tanda tangan elektronik.'
    : decision === 'perlu_perbaikan'
      ? `Permohonan memerlukan perbaikan: ${note || 'silakan hubungi petugas.'}`
      : `Permohonan ditolak: ${note || 'silakan hubungi petugas untuk penjelasan.'}`;

  if (isMemory) {
    const request = memoryApprovalRequests.find((item) => item.tokenHash === tokenHash);
    Object.assign(request, { status: decision, note, decidedBy: userId, decidedAt: new Date() });
    await updateApplicationStatus({
      id: approval.applicationId,
      status: applicationStatus,
      citizenNote,
      internalNote: `Keputusan pejabat melalui QR: ${decision}. ${note || ''}`,
      userId,
    });
    return { ...approval, status: decision };
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [[current]] = await connection.query(
      'SELECT * FROM approval_requests WHERE token_hash = ? FOR UPDATE',
      [tokenHash],
    );
    if (!current || current.status !== 'menunggu' || new Date(current.expires_at) < new Date()) {
      await connection.rollback();
      return null;
    }
    const [[application]] = await connection.query(
      'SELECT status FROM applications WHERE id = ? FOR UPDATE',
      [current.application_id],
    );
    await connection.query(
      `UPDATE approval_requests
          SET status = ?, note = ?, decided_by = ?, decided_at = NOW()
        WHERE id = ?`,
      [decision, note || null, userId, current.id],
    );
    await connection.query('UPDATE applications SET status = ? WHERE id = ?', [applicationStatus, current.application_id]);
    await connection.query(
      `INSERT INTO application_status_history
        (application_id, old_status, new_status, citizen_note, internal_note, changed_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        current.application_id, application.status, applicationStatus, citizenNote,
        `Keputusan pejabat melalui QR: ${decision}. ${note || ''}`, userId,
      ],
    );
    await connection.commit();
    return { ...approval, status: decision };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// ---------- Population private ----------
async function searchResidents({ nik, kk, name, hamlet }) {
  if (isMemory) {
    return {
      residents: [], households: [], imports: [],
      hamlets: kanigoroProfile.hamlets.map((item) => item.name),
      stats: { households: 0, residents: 0, duplicates: 0 },
    };
  }
  const [hamletRows] = await getPool().query('SELECT name FROM hamlets ORDER BY name');
  const [[stats]] = await getPool().query(
    `SELECT
       (SELECT COUNT(*) FROM households) AS households,
       (SELECT COUNT(*) FROM residents) AS residents,
       (SELECT COUNT(*) FROM (
          SELECT nik_hash FROM residents WHERE nik_hash IS NOT NULL
          GROUP BY nik_hash HAVING COUNT(*) > 1
        ) duplicates) AS duplicate_nik_groups`,
  );
  const [importRows] = await getPool().query(
    `SELECT id, source_filename, household_rows, resident_rows, import_mode,
            inserted_rows, updated_rows, skipped_rows, duplicate_rows, imported_at
       FROM population_imports ORDER BY id DESC LIMIT 10`,
  ).catch(() => [[]]);

  const where = [];
  const params = [];
  if (nik) {
    where.push('r.nik_hash = ?');
    params.push(hashText(nik.replace(/\D/g, '')));
  }
  if (kk) {
    where.push('r.kk_hash = ?');
    params.push(hashText(kk.replace(/\D/g, '')));
  }
  if (hamlet) {
    where.push('h.name = ?');
    params.push(hamlet);
  }

  let residents = [];
  if (where.length || name) {
    const limit = name && !where.length ? 7000 : 500;
    const [rows] = await getPool().query(
      `SELECT r.id, r.household_code, r.name_encrypted, r.nik_encrypted, r.rt, r.rw,
              r.member_order, r.gender_code, r.birth_date_encrypted, r.reported_age,
              r.education_json, h.name AS hamlet_name
         FROM residents r
         LEFT JOIN hamlets h ON h.id = r.hamlet_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY h.name, r.household_code, r.member_order
        LIMIT ${limit}`,
      params,
    );
    residents = rows.map((row) => {
      let residentName = '[tidak dapat didekripsi]';
      let maskedNik = '-';
      let birthDate = '';
      try {
        residentName = decryptText(row.name_encrypted) || '-';
        const decryptedNik = decryptText(row.nik_encrypted);
        maskedNik = decryptedNik ? `${decryptedNik.slice(0, 6)}******${decryptedNik.slice(-4)}` : '-';
        birthDate = decryptText(row.birth_date_encrypted) || '';
      } catch {
        // Kunci enkripsi belum sesuai; jangan tampilkan data mentah.
      }
      return {
        id: row.id,
        name: residentName,
        maskedNik,
        householdCode: row.household_code,
        hamlet: row.hamlet_name,
        rt: row.rt,
        rw: row.rw,
        memberOrder: row.member_order,
        genderCode: row.gender_code,
        birthDate,
        age: row.reported_age,
        education: typeof row.education_json === 'string'
          ? JSON.parse(row.education_json)
          : row.education_json,
      };
    });
    if (name) {
      const query = name.toLowerCase();
      residents = residents.filter((item) => item.name.toLowerCase().includes(query));
    }
    residents = residents.slice(0, 50);
  }

  let households = [];
  if (kk || hamlet) {
    const householdWhere = [];
    const householdParams = [];
    if (kk) {
      householdWhere.push('hh.kk_hash = ?');
      householdParams.push(hashText(kk.replace(/\D/g, '')));
    }
    if (hamlet) {
      householdWhere.push('h.name = ?');
      householdParams.push(hamlet);
    }
    const [rows] = await getPool().query(
      `SELECT hh.id, hh.household_code, hh.head_name_encrypted, hh.rt, hh.rw,
              hh.reported_member_count, hh.indicators_json, h.name AS hamlet_name
         FROM households hh
         LEFT JOIN hamlets h ON h.id = hh.hamlet_id
        WHERE ${householdWhere.join(' AND ')}
        ORDER BY h.name, hh.household_code
        LIMIT 50`,
      householdParams,
    );
    households = rows.map((row) => {
      let headName = '[tidak dapat didekripsi]';
      try { headName = decryptText(row.head_name_encrypted) || '-'; } catch {}
      return {
        id: row.id,
        householdCode: row.household_code,
        headName,
        hamlet: row.hamlet_name,
        rt: row.rt,
        rw: row.rw,
        reportedMemberCount: row.reported_member_count,
        indicators: typeof row.indicators_json === 'string'
          ? JSON.parse(row.indicators_json)
          : row.indicators_json,
      };
    });
  }

  return {
    hamlets: hamletRows.map((row) => row.name),
    residents,
    households,
    imports: importRows.map((row) => ({
      id: row.id,
      filename: row.source_filename,
      householdRows: row.household_rows,
      residentRows: row.resident_rows,
      mode: row.import_mode || 'replace',
      inserted: row.inserted_rows || 0,
      updated: row.updated_rows || 0,
      skipped: row.skipped_rows || 0,
      duplicates: row.duplicate_rows || 0,
      importedAt: row.imported_at,
    })),
    stats: {
      households: Number(stats.households || 0),
      residents: Number(stats.residents || 0),
      duplicateNikGroups: Number(stats.duplicate_nik_groups || 0),
    },
  };
}

async function updateResident(id, fields) {
  if (isMemory) return false;
  const [[hamlet]] = fields.hamlet
    ? await getPool().query('SELECT id FROM hamlets WHERE name = ? LIMIT 1', [fields.hamlet])
    : [[null]];
  const [result] = await getPool().query(
    `UPDATE residents
        SET name_encrypted=?, hamlet_id=COALESCE(?, hamlet_id), rt=?, rw=?,
            gender_code=?, birth_date_encrypted=?, reported_age=?
      WHERE id=?`,
    [
      encryptText(fields.name), hamlet?.id || null, fields.rt || null, fields.rw || null,
      fields.genderCode || null, encryptText(fields.birthDate || null),
      fields.age === '' ? null : Number(fields.age), id,
    ],
  );
  return result.affectedRows > 0;
}

async function updateHousehold(id, fields) {
  if (isMemory) return false;
  const [[hamlet]] = fields.hamlet
    ? await getPool().query('SELECT id FROM hamlets WHERE name = ? LIMIT 1', [fields.hamlet])
    : [[null]];
  const [result] = await getPool().query(
    `UPDATE households
        SET head_name_encrypted=?, hamlet_id=COALESCE(?, hamlet_id), rt=?, rw=?,
            reported_member_count=?
      WHERE id=?`,
    [
      encryptText(fields.headName), hamlet?.id || null, fields.rt || null, fields.rw || null,
      fields.reportedMemberCount === '' ? null : Number(fields.reportedMemberCount), id,
    ],
  );
  return result.affectedRows > 0;
}

module.exports = {
  statusLabels,
  findUserByEmail,
  createSession,
  findSession,
  deleteSession,
  listUsers,
  createUser,
  audit,
  dashboardStats,
  listApplications,
  getApplication,
  updateApplicationStatus,
  correctApplication,
  assignOfficial,
  getApplicationFile,
  listOfficials,
  listSignatures,
  createSignature,
  updateSignature,
  deleteSignature,
  getSignature,
  createOfficial,
  toggleOfficial,
  listServicesAdmin,
  updateService,
  updateProfile,
  getProfileAdmin,
  listComplaints,
  updateComplaint,
  listLetterTemplates,
  addDraftVersion,
  reserveLetterNumber,
  cancelLetterNumber,
  markLetterNumberIssued,
  getActiveLetterNumber,
  listSigningQueue,
  createSigningSession,
  updateSigningSession,
  findSigningRequest,
  completeMockSigning,
  completeProductionSigning,
  failSigningRequest,
  createApprovalRequest,
  findApprovalRequest,
  decideApprovalRequest,
  updateLetterTemplate,
  searchResidents,
  updateResident,
  updateHousehold,
};
