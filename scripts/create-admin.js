const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const { getPool } = require('../src/repositories/db');
const { hashPassword } = require('../src/services/passwords');

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const name = process.env.ADMIN_NAME || await rl.question('Nama petugas: ');
    const email = (process.env.ADMIN_EMAIL || await rl.question('Email login: ')).trim().toLowerCase();
    const role = process.env.ADMIN_ROLE || await rl.question('Peran (super_admin/admin/carik/petugas/pejabat): ');
    const password = process.env.ADMIN_PASSWORD || await rl.question('Kata sandi (minimal 10 karakter): ');
    if (!name.trim() || !email.includes('@')) throw new Error('Nama dan email wajib valid.');
    if (!['super_admin', 'admin', 'carik', 'petugas', 'pejabat'].includes(role)) throw new Error('Peran tidak valid.');
    if (password.length < 10) throw new Error('Kata sandi minimal 10 karakter.');

    const passwordHash = await hashPassword(password);
    await getPool().query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, TRUE)
       ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash),
         role = VALUES(role), is_active = TRUE`,
      [name.trim(), email, passwordHash, role],
    );
    console.log(`Akun petugas ${email} (${role}) berhasil dibuat/diperbarui.`);
  } finally {
    rl.close();
    await getPool().end();
  }
}

main().catch((error) => {
  console.error(`Gagal membuat akun: ${error.message}`);
  process.exitCode = 1;
});
