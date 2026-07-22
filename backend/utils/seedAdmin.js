/**
 * Run once after setting up the database:
 *   node utils/seedAdmin.js
 * Creates the first Admin account using DEFAULT_ADMIN_EMAIL / DEFAULT_ADMIN_PASSWORD from .env
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

async function seed() {
  const email = process.env.DEFAULT_ADMIN_EMAIL;
  const password = process.env.DEFAULT_ADMIN_PASSWORD;

  if (!email || !password) {
    console.error('Set DEFAULT_ADMIN_EMAIL and DEFAULT_ADMIN_PASSWORD in .env before seeding.');
    process.exit(1);
  }

  const [existing] = await pool.query(`SELECT id FROM users WHERE email = ?`, [email]);
  if (existing.length > 0) {
    console.log(`Admin account already exists for ${email}. Skipping.`);
    process.exit(0);
  }

  const [roleRows] = await pool.query(`SELECT id FROM roles WHERE name = 'admin'`);
  if (roleRows.length === 0) {
    console.error('Roles table not seeded. Run database/schema.sql first.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);

  await pool.query(
    `INSERT INTO users (employee_code, full_name, email, password_hash, role_id, must_reset_password)
     VALUES ('EMP00001', 'System Administrator', ?, ?, ?, 1)`,
    [email, hash, roleRows[0].id]
  );

  console.log(`Admin account created: ${email}`);
  console.log('IMPORTANT: log in and change this password immediately.');
  process.exit(0);
}

seed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
