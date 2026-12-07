process.env.DATA_STORE = 'memory';
process.env.WHATSAPP_MODE = 'mock';

const test = require('node:test');
const assert = require('node:assert/strict');
const { formatLetterNumber } = require('../src/services/letterNumbering');
const store = require('../src/repositories/store');
const adminStore = require('../src/repositories/adminStore');

async function createApplication(code) {
  return store.createApplication({
    service: { id: 1, slug: 'surat-domisili', name: 'Surat Keterangan Domisili' },
    applicant: {
      name: 'Warga Nomor',
      nik: '',
      whatsapp: '6281234567890',
      address: 'Dusun Kanigoro',
      purpose: 'uji nomor',
    },
    extraData: { dusun: 'Kanigoro', rtRw: 'RT 001/RW 001', lamaTinggal: 'sejak 2020' },
    registrationCode: code,
    documents: [],
    draft: { storedName: `${code}.pdf`, sha256: 'a'.repeat(64) },
    downloadTokenHash: code.padEnd(64, 'b'),
    downloadExpiresAt: new Date(Date.now() + 60000),
    notifyWhatsapp: false,
  });
}

test('format nomor surat mendukung kode, urutan, bulan Romawi, dan tahun', () => {
  const result = formatLetterNumber('{kode}/{nomor:3}/{bulanRomawi}/{tahun}', {
    sequence: 7,
    code: 'DOM',
    date: new Date('2026-12-07T00:00:00+07:00'),
  });
  assert.equal(result, 'DOM/007/XII/2026');
});

test('reservasi otomatis berurutan, manual unik, dan batal tidak dipakai ulang', async () => {
  const first = await createApplication('SKL-NUM1-TEST');
  const second = await createApplication('SKL-NUM2-TEST');
  const third = await createApplication('SKL-NUM3-TEST');
  const fourth = await createApplication('SKL-NUM4-TEST');

  const firstReservation = await adminStore.reserveLetterNumber({ applicationId: first.id, userId: 1 });
  const secondReservation = await adminStore.reserveLetterNumber({ applicationId: second.id, userId: 1 });
  assert.match(firstReservation.reservation.letterNumber, /^DOM\/\d{3}\/[IVX]+\/\d{4}$/);
  assert.equal(
    secondReservation.reservation.sequenceNumber,
    firstReservation.reservation.sequenceNumber + 1,
  );

  const repeated = await adminStore.reserveLetterNumber({ applicationId: first.id, userId: 1 });
  assert.equal(repeated.alreadyReserved, true);
  assert.equal(repeated.reservation.letterNumber, firstReservation.reservation.letterNumber);

  await assert.rejects(
    adminStore.reserveLetterNumber({
      applicationId: third.id,
      userId: 1,
      manualNumber: firstReservation.reservation.letterNumber,
    }),
    /sudah pernah digunakan/,
  );

  await adminStore.cancelLetterNumber({
    applicationId: second.id,
    userId: 1,
    reason: 'Uji pembatalan',
  });
  const fourthReservation = await adminStore.reserveLetterNumber({ applicationId: fourth.id, userId: 1 });
  assert.equal(
    fourthReservation.reservation.sequenceNumber,
    secondReservation.reservation.sequenceNumber + 1,
  );
  assert.notEqual(fourthReservation.reservation.letterNumber, secondReservation.reservation.letterNumber);
});
