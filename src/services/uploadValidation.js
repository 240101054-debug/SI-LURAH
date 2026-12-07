const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const allowed = {
  pdf: { mime: 'application/pdf', extensions: ['.pdf'] },
  jpg: { mime: 'image/jpeg', extensions: ['.jpg', '.jpeg'] },
  png: { mime: 'image/png', extensions: ['.png'] },
};

function detectType(buffer) {
  if (buffer.subarray(0, 5).toString() === '%PDF-') return 'pdf';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) return 'png';
  return null;
}

async function validateUploadedFiles(files = []) {
  const documents = [];
  for (const file of files) {
    const handle = await fs.open(file.path, 'r');
    let header;
    try {
      header = Buffer.alloc(16);
      await handle.read(header, 0, 16, 0);
    } finally {
      await handle.close();
    }
    const type = detectType(header);
    const extension = path.extname(file.originalname || '').toLowerCase();
    if (!type || !allowed[type].extensions.includes(extension) || file.mimetype !== allowed[type].mime) {
      const error = new Error(`File "${file.originalname}" harus berupa PDF, JPG, atau PNG yang valid.`);
      error.code = 'INVALID_UPLOAD_TYPE';
      throw error;
    }
    const content = await fs.readFile(file.path);
    documents.push({
      originalName: path.basename(file.originalname).slice(0, 255),
      storedName: file.filename,
      mimeType: allowed[type].mime,
      sizeBytes: file.size,
      sha256: crypto.createHash('sha256').update(content).digest('hex'),
    });
  }
  return documents;
}

async function removeUploadedFiles(files = []) {
  await Promise.all(files.map((file) => fs.rm(file.path, { force: true }).catch(() => {})));
}

module.exports = { detectType, validateUploadedFiles, removeUploadedFiles };
