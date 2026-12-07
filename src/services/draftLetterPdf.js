const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { getTemplate, renderTemplate } = require('../data/letterTemplates');

function formatIndonesianDate(date = new Date()) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

function maskNik(nik = '') {
  const digits = String(nik).replace(/\D/g, '');
  if (!digits) return '-';
  if (digits.length <= 8) return '*'.repeat(digits.length);
  return `${digits.slice(0, 6)}******${digits.slice(-4)}`;
}

/**
 * Membuat PDF draft A4. Dokumen ini belum sah dan selalu ber-watermark.
 * Keabsahan dokumen final berasal dari TTE tersertifikasi PSrE,
 * bukan dari library PDF ini.
 */
async function generateDraftLetterPdf({ service, applicant, extraData = {}, registrationCode, letterNumber, verificationUrl, signer, signature, documentState = 'draft', createdAt = new Date() }) {
  const qrBuffer = verificationUrl
    ? await QRCode.toBuffer(verificationUrl, { type: 'png', width: 180, margin: 1, errorCorrectionLevel: 'M' })
    : null;
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 56, bottom: 36, left: 56, right: 56 },
      compress: false,
      info: {
        Title: `${documentState === 'ready' ? 'SIAP TTE' : documentState === 'simulation' ? 'SIMULASI TTE' : 'DRAFT'} ${service.name} - ${registrationCode}`,
        Author: 'SIKELURAH',
        Subject: documentState === 'ready' ? 'Dokumen siap tanda tangan elektronik' : 'Dokumen belum disahkan',
      },
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    // Watermark diagonal.
    doc.save();
    doc.rotate(-32, { origin: [pageWidth / 2, pageHeight / 2] });
    if (documentState !== 'ready') {
      doc.fillColor('#c0392b').opacity(0.14).font('Helvetica-Bold').fontSize(documentState === 'simulation' ? 42 : 54);
      doc.text(documentState === 'simulation' ? 'SIMULASI TTE' : 'DRAFT', 0, pageHeight / 2 - 58, { width: pageWidth, align: 'center' });
      doc.fontSize(28);
      doc.text('TIDAK SAH', 0, pageHeight / 2 + 4, { width: pageWidth, align: 'center' });
    }
    doc.restore();
    doc.opacity(1).fillColor('#111111');
    // Watermark digambar absolut; kursor isi surat harus kembali ke margin atas.
    doc.x = 56;
    doc.y = 56;

    // Kop surat dummy.
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0b2c4a');
    doc.text('PEMERINTAH KABUPATEN GUNUNGKIDUL', { align: 'center' });
    doc.fontSize(16).text('KAPANEWON SAPTOSARI', { align: 'center' });
    doc.fontSize(18).text('KALURAHAN KANIGORO', { align: 'center' });
    doc.font('Helvetica').fontSize(9).fillColor('#333333');
    doc.text('Kalurahan Kanigoro, Kapanewon Saptosari, Kabupaten Gunungkidul, DI Yogyakarta', { align: 'center' });
    doc.moveDown(0.5);
    doc.strokeColor('#0b2c4a').lineWidth(2).moveTo(56, doc.y).lineTo(pageWidth - 56, doc.y).stroke();
    doc.strokeColor('#159947').lineWidth(1).moveTo(56, doc.y + 3).lineTo(pageWidth - 56, doc.y + 3).stroke();
    doc.moveDown(1.4);

    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(14);
    doc.text(service.name.toUpperCase(), { align: 'center', underline: true });
    doc.font('Helvetica').fontSize(10);
    doc.text(`Kode registrasi: ${registrationCode}`, { align: 'center' });
    doc.text(letterNumber ? `Nomor surat: ${letterNumber}` : 'Nomor surat final: belum diterbitkan', { align: 'center' });
    doc.moveDown(1.2);

    doc.fontSize(11).text('Yang bertanda tangan di bawah ini menerangkan bahwa:', { align: 'justify' });
    doc.moveDown(0.7);

    const template = getTemplate(service.slug);
    const rows = [
      ['Nama lengkap', applicant.name],
      ['NIK', maskNik(applicant.nik)],
      ['Nomor WhatsApp', applicant.whatsapp],
      ['Alamat', applicant.address],
      ...template.fields.map((field) => [field.label, extraData[field.name] || '-']),
      ['Keperluan', applicant.purpose],
    ];

    rows.forEach(([label, value]) => {
      const y = doc.y;
      doc.font('Helvetica').fontSize(11).text(label, 72, y, { width: 130 });
      doc.text(':', 202, y, { width: 12 });
      doc.text(String(value || '-'), 218, y, { width: pageWidth - 274 });
      doc.y = Math.max(doc.y, y + 16);
      doc.x = 56;
    });

    doc.moveDown(0.8);
    doc.x = 56;
    const templateValues = {
      ...extraData,
      nama: applicant.name,
      nik: maskNik(applicant.nik),
      whatsapp: applicant.whatsapp,
      alamat: applicant.address,
      keperluan: applicant.purpose,
      layanan: service.name,
      kodeRegistrasi: registrationCode,
    };
    const renderedBody = renderTemplate(service.templateBody || template.body, templateValues);
    renderedBody.split(/\n\s*\n/).forEach((paragraph) => {
      doc.fontSize(11).text(paragraph, { width: pageWidth - 112, align: 'left' });
      doc.moveDown(0.45);
      doc.x = 56;
    });
    doc.moveDown(0.7);
    doc.x = 56;
    doc.text(
      documentState === 'ready'
        ? 'Dokumen ini siap ditandatangani secara elektronik oleh pejabat berwenang melalui PSrE. Keabsahan final ditentukan oleh tanda tangan elektronik tersertifikasi pada PDF hasil PSrE.'
        : documentState === 'simulation'
          ? 'Dokumen ini adalah SIMULASI TTE / TIDAK SAH. Simulasi tidak menggantikan tanda tangan elektronik tersertifikasi oleh pejabat berwenang melalui PSrE.'
          : 'Dokumen ini adalah DRAFT / BELUM DISAHKAN. Dokumen final hanya diterbitkan setelah pemeriksaan petugas dan penandatanganan elektronik tersertifikasi oleh pejabat berwenang melalui PSrE.',
      { width: pageWidth - 112, align: 'left' },
    );

    doc.moveDown(1.2);
    const signatureX = pageWidth - 246;
    let signatureY = doc.y;
    doc.fontSize(11).text(`Kanigoro, ${formatIndonesianDate(createdAt)}`, signatureX, signatureY, { width: 190 });
    signatureY += 16;
    doc.text(signer?.position ? `${signer.position},` : 'Pejabat berwenang,', signatureX, signatureY, { width: 190 });
    signatureY += 20;
    const signatureTop = signatureY;
    const showQr = qrBuffer && (!signature || signature.signatureType !== 'gambar');
    const showImage = signature?.imageBuffer && signature.signatureType !== 'qr';
    if (showQr) {
      doc.image(qrBuffer, signatureX, signatureTop, { width: 72, height: 72 });
    }
    if (showImage) {
      try {
        doc.image(signature.imageBuffer, showQr ? signatureX + 82 : signatureX, signatureTop + 8, {
          fit: [108, 58],
        });
      } catch {
        // Gambar tanda tangan tidak valid; QR tetap menjadi penanda utama.
      }
    }
    if (!showQr && !showImage) {
      doc.font('Helvetica-Oblique').fontSize(9).fillColor('#666666');
      doc.text(documentState === 'simulation' ? '(simulasi - bukan tanda tangan resmi)' : '(menunggu tanda tangan elektronik resmi)', signatureX, signatureTop + 42, { width: 190 });
    }
    signatureY += 92;
    if (signature?.label) {
      doc.font('Helvetica').fontSize(8).fillColor('#555555');
      doc.text(signature.label, signatureX, signatureY + 2, { width: 190 });
    }
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111');
    doc.text(signer?.name || '[Nama Pejabat]', signatureX, signatureY, { width: 190 });
    signatureY += 16;
    doc.font('Helvetica').text(signer?.position || '[Jabatan]', signatureX, signatureY, { width: 190 });

    if (qrBuffer && signature?.signatureType === 'gambar') {
      const qrSize = 72;
      const qrX = 56;
      const qrY = pageHeight - 150;
      doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
      doc.font('Helvetica').fontSize(8).fillColor('#333333');
      doc.text('Pindai untuk verifikasi status dokumen', qrX, qrY + qrSize + 4, { width: 110, align: 'center' });
    }

    doc.fontSize(8).fillColor('#666666');
    doc.text(
      `Dibuat otomatis oleh SIKELURAH. Kode registrasi ${registrationCode}.`,
      56,
      pageHeight - 48,
      { width: pageWidth - 112, align: 'center', lineBreak: false },
    );

    doc.end();
  });
}

module.exports = { generateDraftLetterPdf, maskNik, formatIndonesianDate };
