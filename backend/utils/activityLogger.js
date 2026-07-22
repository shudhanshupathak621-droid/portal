const { pool } = require('../config/db');

/**
 * Writes a row to activity_logs. Never throws - logging failures
 * should not break the main request flow.
 */
async function logActivity({ userId = null, action, description = '', ip = '' }) {
  try {
    await pool.query(
      `INSERT INTO activity_logs (user_id, action, description, ip_address) VALUES (?, ?, ?, ?)`,
      [userId, action, description, ip]
    );
  } catch (err) {
    console.error('[ActivityLog] Failed to write log:', err.message);
  }
}

module.exports = { logActivity };
