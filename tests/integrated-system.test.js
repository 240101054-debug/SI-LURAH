process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.AI_MODE = 'local';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { answerQuestion } = require('../src/services/aiAssistant');
const { dedupe, residentKey, householdKey } = require('../src/services/populationImport');
const store = require('../src/repositories/store');
const adminStore = require('../src/repositories/adminStore');

test('asisten AI memahami kebutuhan surat dan persyaratan', async () => {
  const domisili = await answerQuestion('Saya mau membuat surat domisili, bagaimana caranya?');
  assert.equal(domisili.intent, 'surat-domisili');
  assert.equal(domisili.path, '/pengajuan/surat-domisili');

  const sktm = await answerQuestion('Syarat SKTM apa saja untuk keringanan biaya sekolah?');
  assert.equal(sktm.intent, 'sktm');
  assert.match(sktm.text, /persyaratan awal/);
  assert.match(sktm.text, /diverifikasi petugas/);

  const complaint = await answerQuestion('Saya ingin lapor jalan rusak di dusun');
  assert.equal(complaint.path, '/pengaduan');
});

test('dedupe Excel berdasarkan NIK dan nomor KK', () => {
  const residents = dedupe([
    { nik: '3400000000000001', name: 'A' },
    { nik: '3400000000000001', name: 'A duplikat' },
    { nik: '3400000000000002', name: 'B' },
  ], residentKey);
  assert.equal(residents.unique.length, 2);
  assert.equal(residents.duplicates, 1);

  const households = dedupe([
    { kk: '3400000000000101', householdCode: '1' },
    { kk: '3400000000000101', householdCode: '2' },
  ], householdKey);
  assert.equal(households.unique.length, 1);
  assert.equal(households.duplicates, 1);
});

test('QR persetujuan hanya dapat diputuskan pejabat bersangkutan', async () => {
  const application = await store.createApplication({
    service: { id: 1, slug: 'surat-domisili', name: 'Surat Keterangan Domisili' },
    applicant: {
      name: 'Warga QR', nik: '', whatsapp: '6281234567890',
      address: 'Dusun Kanigoro', purpose: 'uji QR',
    },
    extraData: { dusun: 'Kanigoro', rtRw: 'RT 001/RW 001', lamaTinggal: 'sejak 2020' },
    registrationCode: 'SKL-QR00-TEST',
    documents: [],
    draft: { storedName: 'draft-qr.pdf', sha256: 'a'.repeat(64) },
    downloadTokenHash: 'e'.repeat(64),
    downloadExpiresAt: new Date(Date.now() + 60000),
    notifyWhatsapp: false,
  });
  const official = await adminStore.createOfficial({
    name: 'Pejabat QR',
    position: 'Lurah',
    delegationType: 'definitif',
    userId: 99,
    certificateStatus: 'proses',
  });
  await adminStore.assignOfficial({ applicationId: application.id, officialId: official.id, userId: 1 });
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await adminStore.createApprovalRequest({
    applicationId: application.id,
    officialId: official.id,
    tokenHash,
    createdBy: 1,
    expiresAt: new Date(Date.now() + 60000),
  });

  const wrongUser = await adminStore.decideApprovalRequest({
    tokenHash, userId: 1, decision: 'disetujui', note: 'Admin mencoba menyetujui',
  });
  assert.equal(wrongUser, null);

  const approved = await adminStore.decideApprovalRequest({
    tokenHash, userId: 99, decision: 'disetujui', note: 'Disetujui pejabat',
  });
  assert.equal(approved.status, 'disetujui');
  const detail = await adminStore.getApplication(application.id);
  assert.equal(detail.status, 'menunggu_tanda_tangan');
});
