const { pool } = require('../config/db');

// GET /api/dashboard/summary  (admin) - top cards + chart data
async function getSummary(req, res, next) {
  try {
    const [
      [[employees]], [[quotations]], [[claims]],
      [[pendingQuotations]], [[completedQuotations]],
      [[pendingClaims]], [[completedClaims]],
      [[todayRequests]], [[monthlyRequests]],
      [quotationsByStatus], [claimsByStatus], [dailyTrend]
    ] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS total FROM users`),
      pool.query(`SELECT COUNT(*) AS total FROM quotations`),
      pool.query(`SELECT COUNT(*) AS total FROM claims`),
      pool.query(`SELECT COUNT(*) AS total FROM quotations WHERE status = 'Pending'`),
      pool.query(`SELECT COUNT(*) AS total FROM quotations WHERE status = 'Completed'`),
      pool.query(`SELECT COUNT(*) AS total FROM claims WHERE status NOT IN ('Settled','Rejected')`),
      pool.query(`SELECT COUNT(*) AS total FROM claims WHERE status = 'Settled'`),
      pool.query(
        `SELECT
          (SELECT COUNT(*) FROM quotations WHERE DATE(created_at) = CURDATE()) +
          (SELECT COUNT(*) FROM claims WHERE DATE(created_at) = CURDATE()) AS total`
      ),
      pool.query(
        `SELECT
          (SELECT COUNT(*) FROM quotations WHERE YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())) +
          (SELECT COUNT(*) FROM claims WHERE YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())) AS total`
      ),
      pool.query(`SELECT status, COUNT(*) AS count FROM quotations GROUP BY status`),
      pool.query(`SELECT status, COUNT(*) AS count FROM claims GROUP BY status`),
      pool.query(
        `SELECT d.day,
                COALESCE(q.count, 0) AS quotations,
                COALESCE(c.count, 0) AS claims
         FROM (
           SELECT DATE(CURDATE() - INTERVAL n DAY) AS day
           FROM (SELECT 0 n UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6
                 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9 UNION SELECT 10 UNION SELECT 11 UNION SELECT 12 UNION SELECT 13
                 UNION SELECT 14 UNION SELECT 15 UNION SELECT 16 UNION SELECT 17 UNION SELECT 18 UNION SELECT 19 UNION SELECT 20
                 UNION SELECT 21 UNION SELECT 22 UNION SELECT 23 UNION SELECT 24 UNION SELECT 25 UNION SELECT 26 UNION SELECT 27
                 UNION SELECT 28 UNION SELECT 29) seq
         ) d
         LEFT JOIN (SELECT DATE(created_at) AS day, COUNT(*) AS count FROM quotations GROUP BY DATE(created_at)) q ON d.day = q.day
         LEFT JOIN (SELECT DATE(created_at) AS day, COUNT(*) AS count FROM claims GROUP BY DATE(created_at)) c ON d.day = c.day
         ORDER BY d.day ASC`
      )
    ]);

    res.json({
      success: true,
      cards: {
        totalEmployees: employees.total,
        totalQuotations: quotations.total,
        totalClaims: claims.total,
        pendingQuotations: pendingQuotations.total,
        completedQuotations: completedQuotations.total,
        pendingClaims: pendingClaims.total,
        completedClaims: completedClaims.total,
        todayRequests: todayRequests.total,
        monthlyRequests: monthlyRequests.total
      },
      charts: { quotationsByStatus, claimsByStatus, dailyTrend }
    });
  } catch (err) { next(err); }
}

// GET /api/dashboard/performance (admin) - per-employee metrics
async function getPerformanceReport(req, res, next) {
  try {
    const [salesPerf] = await pool.query(
      `SELECT u.id, u.full_name,
              COUNT(q.id) AS total_requests,
              SUM(q.status = 'Completed') AS completed,
              SUM(q.status IN ('Pending','On It','Ongoing','Quotation Sent')) AS pending,
              SUM(q.status = 'Rejected') AS rejected
       FROM users u
       JOIN roles r ON u.role_id = r.id
       LEFT JOIN quotations q ON q.created_by = u.id
       WHERE r.name = 'sales'
       GROUP BY u.id, u.full_name`
    );

    const [opsPerf] = await pool.query(
      `SELECT u.id, u.full_name,
              COUNT(q.id) AS quotations_prepared,
              SUM(q.status = 'Completed') AS completed,
              SUM(q.status IN ('Pending','On It','Ongoing','Quotation Sent')) AS pending
       FROM users u
       JOIN roles r ON u.role_id = r.id
       LEFT JOIN quotations q ON q.assigned_operator = u.id
       WHERE r.name = 'operations'
       GROUP BY u.id, u.full_name`
    );

    const [claimPerf] = await pool.query(
      `SELECT u.id, u.full_name,
              COUNT(c.id) AS claims_processed,
              SUM(c.status NOT IN ('Settled','Rejected')) AS pending,
              SUM(c.status = 'Settled') AS settled
       FROM users u
       JOIN roles r ON u.role_id = r.id
       LEFT JOIN claims c ON c.handled_by = u.id
       WHERE r.name = 'claim'
       GROUP BY u.id, u.full_name`
    );

    res.json({ success: true, sales: salesPerf, operations: opsPerf, claim: claimPerf });
  } catch (err) { next(err); }
}

module.exports = { getSummary, getPerformanceReport };
