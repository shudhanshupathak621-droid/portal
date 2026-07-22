const { pool } = require('../config/db');

// GET /api/activity-logs (admin)
async function listActivityLogs(req, res, next) {
  try {
    const { page = 1, limit = 50, action, userId } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const where = [];
    const params = [];
    if (action) { where.push('al.action = ?'); params.push(action); }
    if (userId) { where.push('al.user_id = ?'); params.push(userId); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT al.id, al.action, al.description, al.ip_address, al.created_at, u.full_name AS user_name, u.email
       FROM activity_logs al LEFT JOIN users u ON al.user_id = u.id
       ${whereSql} ORDER BY al.created_at DESC LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM activity_logs al ${whereSql}`, params);

    res.json({ success: true, logs: rows, total: countRows[0].total });
  } catch (err) { next(err); }
}

// GET /api/insurance-companies
async function listInsuranceCompanies(req, res, next) {
  try {
    const [rows] = await pool.query(`SELECT id, name FROM insurance_companies WHERE is_active = 1 ORDER BY name ASC`);
    res.json({ success: true, companies: rows });
  } catch (err) { next(err); }
}

// POST /api/insurance-companies (admin)
async function addInsuranceCompany(req, res, next) {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Company name is required.' });
    const [result] = await pool.query(`INSERT IGNORE INTO insurance_companies (name) VALUES (?)`, [name]);
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) { next(err); }
}

// GET /api/search?q=... - global search across quotations, claims
async function globalSearch(req, res, next) {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Search query must be at least 2 characters.' });
    }
    const like = `%${q}%`;

    const quotationFilter = req.user.role === 'sales' ? 'AND created_by = ?' : '';
    const claimFilter = req.user.role === 'sales' ? 'AND created_by = ?' : '';
    const qParams = req.user.role === 'sales'
      ? [like, like, like, like, like, req.user.id]
      : [like, like, like, like, like];
    const cParams = req.user.role === 'sales'
      ? [like, like, like, like, like, req.user.id]
      : [like, like, like, like, like];

    const [quotations] = await pool.query(
      `SELECT id, quotation_number, customer_name, vehicle_number, status, 'quotation' AS type
       FROM quotations
       WHERE (quotation_number LIKE ? OR policy_number LIKE ? OR vehicle_number LIKE ? OR customer_name LIKE ? OR mobile_number LIKE ?)
       ${quotationFilter} LIMIT 15`,
      qParams
    );

    const [claims] = await pool.query(
      `SELECT id, claim_reference, customer_name, vehicle_number, status, 'claim' AS type
       FROM claims
       WHERE (claim_reference LIKE ? OR policy_number LIKE ? OR vehicle_number LIKE ? OR customer_name LIKE ? OR mobile_number LIKE ?)
       ${claimFilter} LIMIT 15`,
      cParams
    );

    res.json({ success: true, quotations, claims });
  } catch (err) { next(err); }
}

module.exports = { listActivityLogs, listInsuranceCompanies, addInsuranceCompany, globalSearch };
