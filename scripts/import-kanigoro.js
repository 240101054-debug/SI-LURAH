const fs = require('node:fs/promises');
const path = require('node:path');
const { getPool } = require('../src/repositories/db');
const { importKanigoroWorkbook } = require('../src/services/populationImport');

async function main() {
  const filePath = process.argv[2];
  const mode = process.argv.includes('--replace') ? 'replace' : 'upsert';
  if (!filePath) {
    throw new Error('Gunakan: npm run import:kanigoro -- /path/file.xlsx [--replace]');
  }
  const absolutePath = path.resolve(filePath);
  const fileBuffer = await fs.readFile(absolutePath);
  const result = await importKanigoroWorkbook({
    fileBuffer,
    filename: path.basename(absolutePath),
    mode,
  });
  console.log(
    `Impor ${mode} selesai: ${result.householdRows} baris rumah tangga, `
    + `${result.residentRows} baris anggota, ${result.inserted} ditambah, `
    + `${result.updated} diperbarui, ${result.duplicates} duplikat dilewati.`,
  );
  console.log('Nama, NIK, nomor KK, dan tanggal lahir disimpan terenkripsi.');
  await getPool().end();
}

main().catch((error) => {
  console.error(`Impor gagal: ${error.message}`);
  process.exitCode = 1;
});
