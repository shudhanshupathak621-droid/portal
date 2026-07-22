const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool } = require('../config/db');
const { logActivity } = require('../utils/activityLogger');

// GET /api/users  (admin)
async function listUsers(req, res, next) {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.employee_code, u.full_name, u.email, u.phone, r.name AS role,
              u.is_active, u.last_login, u.created_at
       FROM users u JOIN roles r ON u.role_id = r.id
       ORDER BY u.created_at DESC`
    );
    res.json({ success: true, users: rows });
  } catch (err) { next(err); }
}

// POST /api/users  (admin) - create employee
async function createUser(req, res, next) {
  try {
    const { fullName, email, phone, password, role } = req.body;
    if (!fullName || !email || !password || !role) {
      return res.status(400).json({ success: false, message: 'fullName, email, password and role are required.' });
    }

    const [roleRows] = await pool.query(`SELECT id FROM roles WHERE name = ?`, [role]);
    if (roleRows.length === 0) return res.status(400).json({ success: false, message: 'Invalid role.' });

    const [existing] = await pool.query(`SELECT id FROM users WHERE email = ?`, [email]);
    if (existing.length > 0) return res.status(409).json({ success: false, message: 'Email already in use.' });

    const passwordHash = await bcrypt.hash(password, 12);
    const employeeCode = 'EMP' + crypto.randomInt(10000, 99999);

    const [result] = await pool.query(
      `INSERT INTO users (employee_code, full_name, email, phone, password_hash, role_id, must_reset_password)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [employeeCode, fullName, email, phone || null, passwordHash, roleRows[0].id]
    );

    await logActivity({ userId: req.user.id, action: 'EMPLOYEE_CREATED', description: `Created ${email} (${role})`, ip: req.ip });

    res.status(201).json({ success: true, message: 'Employee created.', userId: result.insertId, employeeCode });
  } catch (err) { next(err); }
}

// PUT /api/users/:id  (admin) - edit
async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const { fullName, phone, role } = req.body;

    const fields = [];
    const values = [];

    if (fullName) { fields.push('full_name = ?'); values.push(fullName); }
    if (phone !== undefined) { fields.push('phone = ?'); values.push(phone); }

    if (role) {
      const [roleRows] = await pool.query(`SELECT id FROM roles WHERE name = ?`, [role]);
      if (roleRows.length === 0) return res.status(400).json({ success: false, message: 'Invalid role.' });
      fields.push('role_id = ?'); values.push(roleRows[0].id);
    }
    fields.push('updated_at = NOW()');
    if (fields.length === 1) return res.status(400).json({ success: false, message: 'No fields to update.' });

    values.push(id);
    await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);

    await logActivity({ userId: req.user.id, action: 'EMPLOYEE_UPDATED', description: `Updated user #${id}`, ip: req.ip });

    res.json({ success: true, message: 'Employee updated.' });
  } catch (err) { next(err); }
}

// DELETE /api/users/:id (admin)
async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
    }

    let result;
    try {
      [result] = await pool.query(`DELETE FROM users WHERE id = ?`, [id]);
    } catch (dbErr) {
      // MySQL blocks the delete when this employee has quotations, claims, notices,
      // messages, etc. linked to their account (foreign key protection). Instead of
      // a generic 500, tell the admin exactly what to do instead.
      if (dbErr.code === 'ER_ROW_IS_REFERENCED_2' || dbErr.errno === 1451) {
        return res.status(409).json({
          success: false,
          message: 'This employee has quotations, claims, notices, or messages linked to their account, so they can\'t be permanently deleted (their work history would be lost). Deactivate them instead — that removes their access while keeping records intact.'
        });
      }
      throw dbErr;
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    await logActivity({ userId: req.user.id, action: 'EMPLOYEE_DELETED', description: `Deleted user #${id}`, ip: req.ip });
    res.json({ success: true, message: 'Employee deleted.' });
  } catch (err) { next(err); }
}

// PATCH /api/users/:id/status  (admin) - activate/deactivate
async function setActiveStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { isActive } = req.body; // true/false
    await pool.query(`UPDATE users SET is_active = ?, updated_at = NOW() WHERE id = ?`, [isActive ? 1 : 0, id]);
    await logActivity({
      userId: req.user.id,
      action: isActive ? 'EMPLOYEE_ACTIVATED' : 'EMPLOYEE_DEACTIVATED',
      description: `User #${id}`,
      ip: req.ip
    });
    res.json({ success: true, message: `Employee ${isActive ? 'activated' : 'deactivated'}.` });
  } catch (err) { next(err); }
}

// POST /api/users/:id/reset-password (admin) - generates temp password
async function resetPassword(req, res, next) {
  try {
    const { id } = req.params;
    const tempPassword = crypto.randomBytes(6).toString('hex'); // 12-char temp pass
    const hash = await bcrypt.hash(tempPassword, 12);

    const [result] = await pool.query(
      `UPDATE users SET password_hash = ?, must_reset_password = 1 WHERE id = ?`,
      [hash, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ success: false, message: 'User not found.' });

    await logActivity({ userId: req.user.id, action: 'PASSWORD_RESET_BY_ADMIN', description: `Reset password for user #${id}`, ip: req.ip });

    // In production, email this instead of returning it in the response.
    res.json({ success: true, message: 'Password reset. Share this temporary password securely.', tempPassword });
  } catch (err) { next(err); }
}

module.exports = { listUsers, createUser, updateUser, deleteUser, setActiveStatus, resetPassword };
