const crypto = require('node:crypto');
const ExcelJS = require('exceljs');
const { getPool } = require('../repositories/db');
const { hasEncryptionKey, encryptText, hashText } = require('./dataCrypto');

function cellValue(cell) {
  const value = cell?.value;
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if (value.text) return String(value.text).trim();
    if (value.result !== undefined) return value.result;
    return String(value).trim();
  }
  return typeof value === 'string' ? value.trim() : value;
}

function text(value) {
  return value === null || value === undefined || value === '' ? null : String(value).trim();
}

function integer(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : null;
}

function parseLocation(value) {
  const match = String(value || '').match(/RT\s*(\d+)\s+RW\s*(\d+)\s+DUSUN\s+(.+)$/i);
  if (!match) return { hamlet: text(value), rt: null, rw: null };
  return {
    rt: match[1].padStart(3, '0'),
    rw: match[2].padStart(3, '0'),
    hamlet: match[3].trim().toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()),
  };
}

function rowValues(row, maxColumn) {
  return Array.from({ length: maxColumn }, (_, index) => cellValue(row.getCell(index + 1)));
}

function householdKey(item) {
  if (item.kk) return `kk:${hashText(item.kk)}`;
  return `code:${item.householdCode || ''}|${item.hamlet || ''}|${item.rt || ''}|${item.rw || ''}`;
}

function residentKey(item) {
  if (item.nik) return `nik:${hashText(item.nik)}`;
  return `fallback:${hashText([item.kk, item.name, item.birthDate, item.memberOrder].join('|'))}`;
}

async function parseKanigoroWorkbook(fileBuffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(fileBuffer);
  const householdSheet = workbook.getWorksheet('RT');
  const residentSheet = workbook.getWorksheet('ART');
  if (!householdSheet || !residentSheet) throw new Error('Sheet RT dan ART tidak ditemukan.');

  const householdLabels = rowValues(householdSheet.getRow(4), householdSheet.columnCount);
  const householdCodes = rowValues(householdSheet.getRow(5), householdSheet.columnCount);
  const residentLabels = rowValues(residentSheet.getRow(4), residentSheet.columnCount);
  const residentCodes = rowValues(residentSheet.getRow(5), residentSheet.columnCount);

  const households = [];
  for (let rowNumber = 6; rowNumber <= householdSheet.rowCount; rowNumber += 1) {
    const values = rowValues(householdSheet.getRow(rowNumber), householdSheet.columnCount);
    if (!values.some((value) => value !== null && value !== '')) continue;
    const location = parseLocation(values[7]);
    const indicators = {};
    for (let index = 18; index < values.length; index += 1) {
      if (values[index] !== null && values[index] !== '') {
        indicators[householdCodes[index] || `col_${index + 1}`] = {
          label: householdLabels[index],
          value: values[index],
        };
      }
    }
    households.push({
      sourceRow: rowNumber,
      sourceId: text(values[0]),
      householdCode: text(values[5]),
      kk: text(values[17]),
      headName: text(values[14] || values[6]),
      ...location,
      reportedMemberCount: integer(values[15] || values[8]),
      indicators,
    });
  }

  const residents = [];
  for (let rowNumber = 6; rowNumber <= residentSheet.rowCount; rowNumber += 1) {
    const values = rowValues(residentSheet.getRow(rowNumber), residentSheet.columnCount);
    if (!values.some((value) => value !== null && value !== '')) continue;
    const location = parseLocation(values[5]);
    const education = {};
    for (let index = 14; index < values.length; index += 1) {
      if (values[index] !== null && values[index] !== '') {
        education[residentCodes[index] || `col_${index + 1}`] = {
          label: residentLabels[index],
          value: values[index],
        };
      }
    }
    residents.push({
      sourceRow: rowNumber,
      sourceId: text(values[0]),
      householdCode: text(values[6]),
      nik: text(values[7]),
      kk: text(values[8]),
      name: text(values[9]),
      ...location,
      memberOrder: integer(values[10]),
      genderCode: text(values[11]),
      birthDate: text(values[12]),
      reportedAge: integer(values[13]),
      education,
    });
  }

  return { households, residents };
}

function dedupe(items, keyFunction) {
  const seen = new Set();
  const unique = [];
  let duplicates = 0;
  for (const item of items) {
    const key = keyFunction(item);
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    unique.push(item);
  }
  return { unique, duplicates };
}

async function importKanigoroWorkbook({ fileBuffer, filename, mode = 'upsert', importedBy = null }) {
  if (!hasEncryptionKey()) throw new Error('ENCRYPTION_KEY wajib diatur sebelum impor data pribadi.');
  const parsed = await parseKanigoroWorkbook(fileBuffer);
  const householdDedupe = dedupe(parsed.households, householdKey);
  const residentDedupe = dedupe(parsed.residents, residentKey);
  const households = householdDedupe.unique;
  const residents = residentDedupe.unique;
  const duplicateRows = householdDedupe.duplicates + residentDedupe.duplicates;

  const connection = await getPool().getConnection();
  const stats = { inserted: 0, updated: 0, skipped: duplicateRows, duplicates: duplicateRows };
  try {
    await connection.beginTransaction();
    if (mode === 'replace') {
      await connection.query('DELETE FROM residents');
      await connection.query('DELETE FROM households');
    }

    const [importResult] = await connection.query(
      `INSERT INTO population_imports
        (source_filename, source_sha256, household_rows, resident_rows, notes,
         import_mode, duplicate_rows, imported_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        filename,
        crypto.createHash('sha256').update(fileBuffer).digest('hex'),
        parsed.households.length,
        parsed.residents.length,
        'Data pribadi terenkripsi; hanya untuk akses petugas terautentikasi.',
        mode,
        duplicateRows,
        importedBy,
      ],
    );
    const importId = importResult.insertId;

    const hamletNames = [...new Set([...households, ...residents].map((item) => item.hamlet).filter(Boolean))];
    for (const name of hamletNames) {
      await connection.query('INSERT INTO hamlets (name) VALUES (?) ON DUPLICATE KEY UPDATE name = VALUES(name)', [name]);
    }
    const [hamletRows] = await connection.query('SELECT id, name FROM hamlets');
    const hamletIds = new Map(hamletRows.map((row) => [row.name, row.id]));

    for (const item of households) {
      const values = [
        importId, item.sourceRow, item.sourceId, item.householdCode,
        encryptText(item.kk), hashText(item.kk), encryptText(item.headName),
        hamletIds.get(item.hamlet) || null, item.rt, item.rw,
        item.reportedMemberCount, JSON.stringify(item.indicators),
      ];
      let existing = null;
      if (mode === 'upsert') {
        const [rows] = item.kk
          ? await connection.query('SELECT id FROM households WHERE kk_hash = ? ORDER BY id LIMIT 1', [hashText(item.kk)])
          : await connection.query(
            'SELECT id FROM households WHERE household_code = ? AND hamlet_id <=> ? AND rt <=> ? AND rw <=> ? ORDER BY id LIMIT 1',
            [item.householdCode, hamletIds.get(item.hamlet) || null, item.rt, item.rw],
          );
        existing = rows[0];
      }
      if (existing) {
        await connection.query(
          `UPDATE households SET import_id=?, source_row=?, source_id=?, household_code=?,
             kk_encrypted=?, kk_hash=?, head_name_encrypted=?, hamlet_id=?, rt=?, rw=?,
             reported_member_count=?, indicators_json=? WHERE id=?`,
          [...values, existing.id],
        );
        stats.updated += 1;
      } else {
        await connection.query(
          `INSERT INTO households
            (import_id, source_row, source_id, household_code, kk_encrypted, kk_hash,
             head_name_encrypted, hamlet_id, rt, rw, reported_member_count, indicators_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values,
        );
        stats.inserted += 1;
      }
    }

    for (const item of residents) {
      const values = [
        importId, item.sourceRow, item.sourceId, item.householdCode,
        encryptText(item.nik), hashText(item.nik), hashText(item.kk),
        encryptText(item.name), hamletIds.get(item.hamlet) || null, item.rt, item.rw,
        item.memberOrder, item.genderCode, encryptText(item.birthDate),
        item.reportedAge, JSON.stringify(item.education),
      ];
      let existing = null;
      if (mode === 'upsert') {
        const [rows] = item.nik
          ? await connection.query(
            'SELECT id FROM residents WHERE nik_hash = ? ORDER BY id LIMIT 1',
            [hashText(item.nik)],
          )
          : await connection.query(
            `SELECT id FROM residents
              WHERE nik_hash IS NULL AND kk_hash <=> ? AND household_code <=> ?
                AND member_order <=> ?
              ORDER BY id LIMIT 1`,
            [hashText(item.kk), item.householdCode, item.memberOrder],
          );
        existing = rows[0];
      }
      if (existing) {
        await connection.query(
          `UPDATE residents SET import_id=?, source_row=?, source_id=?, household_code=?,
             nik_encrypted=?, nik_hash=?, kk_hash=?, name_encrypted=?, hamlet_id=?, rt=?, rw=?,
             member_order=?, gender_code=?, birth_date_encrypted=?, reported_age=?, education_json=?
           WHERE id=?`,
          [...values, existing.id],
        );
        stats.updated += 1;
      } else {
        await connection.query(
          `INSERT INTO residents
            (import_id, source_row, source_id, household_code, nik_encrypted, nik_hash, kk_hash,
             name_encrypted, hamlet_id, rt, rw, member_order, gender_code,
             birth_date_encrypted, reported_age, education_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values,
        );
        stats.inserted += 1;
      }
    }

    await connection.query(
      `UPDATE population_imports
          SET inserted_rows=?, updated_rows=?, skipped_rows=?, duplicate_rows=?
        WHERE id=?`,
      [stats.inserted, stats.updated, stats.skipped, stats.duplicates, importId],
    );
    await connection.commit();
    return {
      importId,
      mode,
      householdRows: parsed.households.length,
      residentRows: parsed.residents.length,
      hamlets: hamletNames.length,
      ...stats,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  parseKanigoroWorkbook,
  importKanigoroWorkbook,
  householdKey,
  residentKey,
  dedupe,
};
