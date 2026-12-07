process.env.DATA_STORE = 'memory';

const test = require('node:test');
const assert = require('node:assert/strict');
const adminStore = require('../src/repositories/adminStore');
const store = require('../src/repositories/store');
const { generateDraftLetterPdf } = require('../src/services/draftLetterPdf');

test('CRUD tanda tangan QR dan pilihan admin pada permohonan', async () => {
  const official = await adminStore.createOfficial({
    name: 'Pejabat Tanda Tangan',
    position: 'Lurah',
    delegationType: 'definitif',
    certificateStatus: 'proses',
  });
  const signature = await adminStore.createSignature({
    officialId: official.id,
    label: 'QR Lurah Kanigoro',
    signatureType: 'qr',
    isDefault: true,
    isActive: true,
  });
  assert.equal(signature.label, 'QR Lurah Kanigoro');

  const updated = await adminStore.updateSignature(signature.id, {
    officialId: official.id,
    label: 'QR Resmi Lurah',
    signatureType: 'qr_dengan_gambar',
    isDefault: true,
    isActive: true,
  });
  assert.equal(updated.label, 'QR Resmi Lurah');
  assert.equal((await adminStore.listSignatures()).some((item) => item.id === signature.id), true);

  const application = await store.createApplication({
    service: { id: 1, slug: 'surat-domisili', name: 'Surat Keterangan Domisili' },
    applicant: {
      name: 'Warga Tanda Tangan', nik: '', whatsapp: '6281234567890',
      address: 'Dusun Kanigoro', purpose: 'uji tanda tangan',
    },
    extraData: { dusun: 'Kanigoro', rtRw: 'RT 001/RW 001', lamaTinggal: 'sejak 2020' },
    registrationCode: 'SKL-SIGN-TEST',
    documents: [],
    draft: { storedName: 'draft-sign.pdf', sha256: 'b'.repeat(64) },
    downloadTokenHash: 'f'.repeat(64),
    downloadExpiresAt: new Date(Date.now() + 60000),
    notifyWhatsapp: false,
  });
  const assigned = await adminStore.assignOfficial({
    applicationId: application.id,
    officialId: official.id,
    signatureId: signature.id,
    userId: 1,
  });
  assert.equal(assigned, true);
  const detail = await adminStore.getApplication(application.id);
  assert.equal(detail.assignedSignatureLabel, 'QR Resmi Lurah');

  const pdf = await generateDraftLetterPdf({
    service: { name: 'Surat Keterangan Domisili', slug: 'surat-domisili' },
    applicant: {
      name: 'Warga Tanda Tangan', nik: '', whatsapp: '6281234567890',
      address: 'Dusun Kanigoro', purpose: 'uji tanda tangan',
    },
    extraData: { dusun: 'Kanigoro', rtRw: 'RT 001/RW 001', lamaTinggal: 'sejak 2020' },
    registrationCode: 'SKL-SIGN-TEST',
    verificationUrl: 'https://example.test/verifikasi/token',
    signer: official,
    signature: { label: 'QR Resmi Lurah', signatureType: 'qr' },
  });
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.match(pdf.toString('latin1'), /5152205265736d69204c7572/); // QR Resmi Lur... dalam teks PDF hex
  assert.match(pdf.toString('latin1'), /\/Subtype \/Image/);

  const removed = await adminStore.deleteSignature(signature.id);
  assert.equal(removed.id, signature.id);
  assert.equal((await adminStore.listSignatures()).some((item) => item.id === signature.id), false);
});
