const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const config = require('../src/config/env');
const { templates } = require('../src/data/letterTemplates');
const { defaultLetterCodes, defaultNumberFormat } = require('../src/services/letterNumbering');

const root = path.join(__dirname, '..');

async function connect({ withDatabase = true } = {}) {
  return mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: withDatabase ? config.db.database : undefined,
    multipleStatements: true,
  });
}

async function ensureDatabase() {
  const connection = await connect({ withDatabase: false });
  try {
    const database = config.db.database.replace(/`/g, '``');
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await connection.end();
  }
}

async function migrate() {
  await ensureDatabase();
  const connection = await connect();
  try {
    await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`);
    const dir = path.join(root, 'database/migrations');
    const files = (await fs.readdir(dir)).filter((file) => file.endsWith('.sql')).sort();
    for (const file of files) {
      const [rows] = await connection.query('SELECT filename FROM schema_migrations WHERE filename = ?', [file]);
      if (rows.length) {
        console.log(`Lewati migrasi yang sudah diterapkan: ${file}`);
        continue;
      }
      const sql = await fs.readFile(path.join(dir, file), 'utf8');
      await connection.query(sql);
      await connection.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
      console.log(`Migrasi diterapkan: ${file}`);
    }
  } finally {
    await connection.end();
  }
}

async function seed() {
  const connection = await connect();
  try {
    const sql = await fs.readFile(path.join(root, 'database/seeders/001_dummy.sql'), 'utf8');
    await connection.query(sql);
    for (const [slug, template] of Object.entries(templates)) {
      const [services] = await connection.query('SELECT id FROM services WHERE slug = ? LIMIT 1', [slug]);
      if (!services.length) continue;
      const [existing] = await connection.query(
        'SELECT id FROM letter_templates WHERE service_id = ? LIMIT 1',
        [services[0].id],
      );
      await connection.query(
        'UPDATE services SET letter_code = COALESCE(letter_code, ?) WHERE id = ?',
        [defaultLetterCodes[slug] || 'SURAT', services[0].id],
      );
      if (!existing.length) {
        await connection.query(
          `INSERT INTO letter_templates (service_id, version, body_template, number_format, is_active)
           VALUES (?, 1, ?, ?, TRUE)`,
          [services[0].id, template.body, defaultNumberFormat],
        );
      } else {
        await connection.query(
          `UPDATE letter_templates
              SET number_format = ?
            WHERE service_id = ? AND is_active = TRUE
              AND (number_format IS NULL OR number_format NOT LIKE '%{nomor%')`,
          [defaultNumberFormat, services[0].id],
        );
      }
    }
    console.log('Seeder profil, layanan, dan template surat diterapkan.');
  } finally {
    await connection.end();
  }
}

async function main() {
  const command = process.argv[2] || 'setup';
  if (command === 'migrate') await migrate();
  else if (command === 'seed') await seed();
  else if (command === 'setup') {
    await migrate();
    await seed();
  } else {
    throw new Error(`Perintah tidak dikenal: ${command}. Gunakan migrate, seed, atau setup.`);
  }
}

main().catch((error) => {
  console.error(`Database belum siap: ${error.message}`);
  console.error('Periksa DB_HOST, DB_PORT, DB_NAME, DB_USER, dan DB_PASSWORD di .env.');
  process.exitCode = 1;
});
