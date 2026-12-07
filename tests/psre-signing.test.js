process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';
process.env.SIGNING_MODE = 'mock';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { signingReadiness, verifyCallbackSignature } = require('../src/services/psreSigning');
const { generateDraftLetterPdf } = require('../src/services/draftLetterPdf');
const store = require('../src/repositories/store');
const adminStore = require('../src/repositories/adminStore');

test('mode mock siap untuk simulasi tetapi tidak production', () => {
  const readiness = signingReadiness();
  assert.equal(readiness.mode, 'mock');
  assert.equal(readiness.ready, true);
});

test('PDF simulasi ber-watermark tidak sah dan PDF siap TTE tanpa watermark draft', async () => {
  const base = {
    service: { slug: 'surat-domisili', name: 'Surat Keterangan Domisili' },
    applicant: {
      name: 'Warga TTE', nik: '', whatsapp: '6281234567890',
      address: 'Dusun Kanigoro', purpose: 'uji TTE',
    },
    extraData: { dusun: 'Kanigoro', rtRw: 'RT 001/RW 001', lamaTinggal: 'sejak 2020' },
    registrationCode: 'SKL-TTE0-TEST',
    letterNumber: 'DOM/001/XII/2026',
    signer: { name: 'Pejabat Uji', position: 'Lurah' },
  };
  const simulation = await generateDraftLetterPdf({ ...base, documentState: 'simulation' });
  const ready = await generateDraftLetterPdf({ ...base, documentState: 'ready' });
  const decode = (pdf) => [...pdf.toString('latin1').matchAll(/<([0-9a-fA-F]+)>/g)]
    .map((match) => Buffer.from(match[1], 'hex').toString('latin1')).join('');
  assert.match(decode(simulation), /SIMULASI TTE/);
  assert.match(decode(simulation), /TIDAK SAH/);
  assert.doesNotMatch(decode(ready), /SIMULASI TTE/);
  assert.match(decode(ready), /Pejabat Uji/);
});

test('sesi mock hanya selesai sebagai simulasi dan permohonan belum final', async () => {
  const application = await store.createApplication({
    service: { id: 1, slug: 'surat-domisili', name: 'Surat Keterangan Domisili' },
    applicant: {
      name: 'Warga Sesi TTE', nik: '', whatsapp: '6281234567890',
      address: 'Dusun Kanigoro', purpose: 'uji sesi',
    },
    extraData: { dusun: 'Kanigoro', rtRw: 'RT 001/RW 001', lamaTinggal: 'sejak 2020' },
    registrationCode: 'SKL-TTE1-TEST',
    documents: [],
    draft: { storedName: 'draft-tte.pdf', sha256: 'a'.repeat(64) },
    downloadTokenHash: 'c'.repeat(64),
    downloadExpiresAt: new Date(Date.now() + 60000),
    notifyWhatsapp: false,
  });
  const official = await adminStore.createOfficial({
    name: 'Pejabat Sesi',
    position: 'Lurah',
    delegationType: 'definitif',
    userId: 1,
    certificateEmail: 'pejabat@example.test',
    certificateStatus: 'proses',
  });
  await adminStore.assignOfficial({ applicationId: application.id, officialId: official.id, userId: 1 });
  await adminStore.reserveLetterNumber({ applicationId: application.id, userId: 1 });
  const transactionId = `SKL-TTE-${crypto.randomUUID()}`;
  const session = await adminStore.createSigningSession({
    applicationId: application.id,
    transactionId,
    unsignedStoredName: 'siap-tte.pdf',
    unsignedSha256: 'b'.repeat(64),
  });
  assert.equal(session.request.mode, 'mock');
  assert.equal(session.official.userId, 1);
  await adminStore.completeMockSigning(transactionId, 'simulasi.pdf', 'd'.repeat(64));
  const detail = await adminStore.getApplication(application.id);
  assert.equal(detail.status, 'menunggu_tanda_tangan');
  const signing = await adminStore.findSigningRequest(transactionId);
  assert.equal(signing.certificateSubject, 'SIMULASI - BUKAN SERTIFIKAT PSrE');
});

test('verifikasi callback mock tanpa secret hanya untuk simulasi', () => {
  assert.equal(verifyCallbackSignature(Buffer.from('{}'), ''), true);
});
