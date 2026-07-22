const path = require('path');
const { pool } = require('../config/db');
const { logActivity } = require('../utils/activityLogger');
const { notifyUser } = require('../utils/notify');
const { clean } = require('../utils/sanitize');

// POST /api/notices (admin)
async function createNotice(req, res, next) {
  try {
    let { title, body } = req.body;
    title = clean(title);
    body = clean(body);
    if (!title || !body) return res.status(400).json({ success: false, message: 'Title and body are required.' });

    const attachmentName = req.file ? req.file.originalname : null;
    const attachmentPath = req.file ? req.file.filename : null;

    const [result] = await pool.query(
      `INSERT INTO notices (title, body, attachment_name, attachment_path, created_by) VALUES (?, ?, ?, ?, ?)`,
      [title, body, attachmentName, attachmentPath, req.user.id]
    );

    await logActivity({ userId: req.user.id, action: 'NOTICE_CREATED', description: `Notice "${title}"`, ip: req.ip });

    // Notify every active employee
    const [allUsers] = await pool.query(`SELECT id FROM users WHERE is_active = 1 AND id != ?`, [req.user.id]);
    for (const u of allUsers) {
      await notifyUser(u.id, {
        type: 'notice_published',
        title: 'New Notice',
        message: title,
        referenceType: 'notice',
        referenceId: result.insertId
      });
    }

    res.status(201).json({ success: true, message: 'Notice published.', noticeId: result.insertId });
  } catch (err) { next(err); }
}

// GET /api/notices
async function listNotices(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT n.*, u.full_name AS created_by_name FROM notices n
       JOIN users u ON n.created_by = u.id
       WHERE n.is_active = 1 ORDER BY n.created_at DESC`
    );
    res.json({ success: true, notices: rows });
  } catch (err) { next(err); }
}

// PUT /api/notices/:id (admin)
async function updateNotice(req, res, next) {
  try {
    const { id } = req.params;
    const { title, body } = req.body;
    const fields = [];
    const values = [];
    if (title) { fields.push('title = ?'); values.push(title); }
    if (body) { fields.push('body = ?'); values.push(body); }
    if (req.file) {
      fields.push('attachment_name = ?', 'attachment_path = ?');
      values.push(req.file.originalname, req.file.filename);
    }
    fields.push('updated_at = NOW()');
    if (fields.length === 1) return res.status(400).json({ success: false, message: 'No fields to update.' });

    values.push(id);
    await pool.query(`UPDATE notices SET ${fields.join(', ')} WHERE id = ?`, values);
    res.json({ success: true, message: 'Notice updated.' });
  } catch (err) { next(err); }
}

// DELETE /api/notices/:id (admin) - soft delete
async function deleteNotice(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query(`UPDATE notices SET is_active = 0 WHERE id = ?`, [id]);
    await logActivity({ userId: req.user.id, action: 'NOTICE_DELETED', description: `Notice #${id}`, ip: req.ip });
    res.json({ success: true, message: 'Notice removed.' });
  } catch (err) { next(err); }
}

// POST /api/notices/:id/read - mark as seen by current user
async function markNoticeRead(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query(
      `INSERT IGNORE INTO notice_reads (notice_id, user_id) VALUES (?, ?)`,
      [id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
}

// GET /api/notices/:id/attachment - view attachment
async function viewNoticeAttachment(req, res, next) {
  try {
    const { id } = req.params;
    const [rows] = await pool.query(`SELECT attachment_path, attachment_name FROM notices WHERE id = ?`, [id]);
    if (rows.length === 0 || !rows[0].attachment_path) {
      return res.status(404).json({ success: false, message: 'No attachment found.' });
    }
    const filePath = path.join(__dirname, '..', 'uploads', 'notices', rows[0].attachment_path);
    res.sendFile(filePath);
  } catch (err) { next(err); }
}

module.exports = { createNotice, listNotices, updateNotice, deleteNotice, markNoticeRead, viewNoticeAttachment };
