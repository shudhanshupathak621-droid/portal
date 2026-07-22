const { pool } = require('../config/db');

// GET /api/notifications - current user's notifications
async function listNotifications(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    const [unread] = await pool.query(
      `SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0`,
      [req.user.id]
    );
    res.json({ success: true, notifications: rows, unreadCount: unread[0].count });
  } catch (err) { next(err); }
}

// PATCH /api/notifications/:id/read
async function markRead(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, [id, req.user.id]);
    res.json({ success: true });
  } catch (err) { next(err); }
}

// PATCH /api/notifications/read-all
async function markAllRead(req, res, next) {
  try {
    await pool.query(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`, [req.user.id]);
    res.json({ success: true });
  } catch (err) { next(err); }
}

// DELETE /api/notifications/:id - remove a single notification
async function deleteNotification(req, res, next) {
  try {
    const { id } = req.params;
    const [result] = await pool.query(
      `DELETE FROM notifications WHERE id = ? AND user_id = ?`, [id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Notification not found.' });
    }
    res.json({ success: true });
  } catch (err) { next(err); }
}

// DELETE /api/notifications - clear every notification for the current user (frees up space)
async function clearAllNotifications(req, res, next) {
  try {
    await pool.query(`DELETE FROM notifications WHERE user_id = ?`, [req.user.id]);
    res.json({ success: true, message: 'All notifications cleared.' });
  } catch (err) { next(err); }
}

module.exports = { listNotifications, markRead, markAllRead, deleteNotification, clearAllNotifications };
