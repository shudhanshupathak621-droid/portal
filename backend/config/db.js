// MySQL connection pool - shared across the app
require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
  queueLimit: 0,
  dateStrings: true
});

// Quick startup check so bad DB config fails fast and loud
async function testConnection() {
  try {
    const conn = await pool.getConnection();
    console.log('[DB] MySQL connection established.');
    conn.release();
  } catch (err) {
    console.error('[DB] Failed to connect to MySQL:', err.message);
    process.exit(1);
  }
}

module.exports = { pool, testConnection };
