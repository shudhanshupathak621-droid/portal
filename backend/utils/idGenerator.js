const { pool } = require('../config/db');

/**
 * Generates the next sequential reference number for a given entity/table,
 * scoped to the current year, e.g. QT-2026-0001, CLM-2026-0001.
 * Uses a transaction + row lock pattern via COUNT to avoid collisions
 * under normal load; for very high concurrency, swap to a dedicated
 * counters table with SELECT ... FOR UPDATE.
 */
async function generateReferenceNumber(table, columnName, prefix) {
  const year = new Date().getFullYear();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      `SELECT COUNT(*) AS count FROM ${table} WHERE ${columnName} LIKE ? FOR UPDATE`,
      [`${prefix}-${year}-%`]
    );

    const nextSeq = rows[0].count + 1;
    const padded = String(nextSeq).padStart(4, '0');
    const referenceNumber = `${prefix}-${year}-${padded}`;

    await conn.commit();
    return referenceNumber;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { generateReferenceNumber };
