const mysql = require('mysql2/promise');
const config = require('../config/env');

let pool;

// Pool dibuat malas (lazy) agar scaffold dan mode demo dapat berjalan
// sebelum MySQL disiapkan. Query produksi wajib memakai parameter (?),
// bukan menggabungkan input pengguna ke string SQL.
function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...config.db,
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
    });
  }
  return pool;
}

async function checkDatabase() {
  const [rows] = await getPool().query('SELECT 1 AS ok');
  return rows[0].ok === 1;
}

module.exports = { getPool, checkDatabase };
