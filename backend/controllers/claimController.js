const path = require('path');
const { pool } = require('../config/db');
const { generateReferenceNumber } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');
const { notifyUser } = require('../utils/notify');
const { clean } = require('../utils/sanitize');

const FOLDER_MAP = { rc: 'rc', policy: 'policy', dl: 'dl', photo: 'photos', video: 'videos', other: 'other' };

// POST /api/claims  (sales) - report a claim + optional files
async function createClaim(req, res, next) {
  const conn = await pool.getConnection();
  try {
    let {
      customerName, mobileNumber, vehicleNumber, policyNumber,
      accidentDate, accidentTime, accidentLocation, insuranceCompanyId,
      claimDescription, notes
    } = req.body;
    customerName = clean(customerName);
    mobileNumber = clean(mobileNumber);
    vehicleNumber = clean(vehicleNumber);
    policyNumber = clean(policyNumber);
    accidentLocation = clean(accidentLocation);
    claimDescription = clean(claimDescription);
    notes = clean(notes);

    if (!customerName || !mobileNumber || !vehicleNumber || !policyNumber || !accidentDate || !accidentTime || !accidentLocation) {
      return res.status(400).json({ success: false, message: 'Missing required claim fields.' });
    }

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO claims
       (customer_name, mobile_number, vehicle_number, policy_number, accident_date, accident_time,
        accident_location, insurance_company_id, claim_description, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [customerName, mobileNumber, vehicleNumber, policyNumber, accidentDate, accidentTime,
       accidentLocation, insuranceCompanyId || null, claimDescription || null, notes || null, req.user.id]
    );
    const claimId = result.insertId;

    const files = req.files || {};
    const fieldToType = { rc: 'rc', dl: 'dl', policy: 'policy', photos: 'photo', videos: 'video', otherDocuments: 'other' };
    const fileInserts = [];
    for (const [field, type] of Object.entries(fieldToType)) {
      if (files[field]) {
        for (const f of files[field]) {
          fileInserts.push([claimId, type, f.originalname, f.filename, f.mimetype, f.size, req.user.id]);
        }
      }
    }
    if (fileInserts.length) {
      await conn.query(
        `INSERT INTO claim_files (claim_id, file_type, original_name, stored_name, mime_type, file_size, uploaded_by)
         VALUES ?`, [fileInserts]
      );
    }

    await conn.commit();

    await logActivity({ userId: req.user.id, action: 'NEW_CLAIM', description: `Claim #${claimId} reported for ${customerName}`, ip: req.ip });

    const [claimTeam] = await pool.query(
      `SELECT u.id FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'claim' AND u.is_active = 1`
    );
    for (const u of claimTeam) {
      await notifyUser(u.id, {
        type: 'claim_submitted',
        title: 'New Claim Submitted',
        message: `${customerName} (${vehicleNumber}) reported a claim.`,
        referenceType: 'claim',
        referenceId: claimId
      });
    }

    res.status(201).json({ success: true, message: 'Claim submitted to claim team.', claimId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

// GET /api/claims - list + search + filter + pagination
async function listClaims(req, res, next) {
  try {
    const { search, status, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const where = [];
    const params = [];

    if (req.user.role === 'sales') {
      where.push('c.created_by = ?');
      params.push(req.user.id);
    }

    if (status) { where.push('c.status = ?'); params.push(status); }

    if (search) {
      where.push(`(c.claim_reference LIKE ? OR c.policy_number LIKE ? OR c.vehicle_number LIKE ?
                    OR c.customer_name LIKE ? OR c.mobile_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT c.id, c.claim_reference, c.customer_name, c.mobile_number, c.vehicle_number, c.policy_number,
              c.accident_date, c.status, c.settlement_amount, ic.name AS insurance_company,
              u1.full_name AS created_by_name, u2.full_name AS handled_by_name, c.created_at, c.updated_at
       FROM claims c
       LEFT JOIN insurance_companies ic ON c.insurance_company_id = ic.id
       LEFT JOIN users u1 ON c.created_by = u1.id
       LEFT JOIN users u2 ON c.handled_by = u2.id
       ${whereSql}
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM claims c ${whereSql}`, params);

    res.json({ success: true, claims: rows, total: countRows[0].total, page: Number(page), limit: Number(limit) });
  } catch (err) { next(err); }
}

// GET /api/claims/:id
async function getClaim(req, res, next) {
  try {
    const { id } = req.params;
    const [rows] = await pool.query(
      `SELECT c.*, ic.name AS insurance_company, u1.full_name AS created_by_name, u2.full_name AS handled_by_name
       FROM claims c
       LEFT JOIN insurance_companies ic ON c.insurance_company_id = ic.id
       LEFT JOIN users u1 ON c.created_by = u1.id
       LEFT JOIN users u2 ON c.handled_by = u2.id
       WHERE c.id = ?`, [id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Claim not found.' });

    const claim = rows[0];
    if (req.user.role === 'sales' && claim.created_by !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You cannot view this claim.' });
    }

    const [files] = await pool.query(
      `SELECT id, file_type, original_name, stored_name, mime_type, file_size, created_at
       FROM claim_files WHERE claim_id = ?`, [id]
    );
    const [history] = await pool.query(
      `SELECT sh.old_status, sh.new_status, sh.remarks, sh.created_at, u.full_name AS changed_by_name
       FROM status_history sh JOIN users u ON sh.changed_by = u.id
       WHERE sh.entity_type = 'claim' AND sh.entity_id = ? ORDER BY sh.created_at ASC`, [id]
    );

    res.json({ success: true, claim, files, history });
  } catch (err) { next(err); }
}

// PUT /api/claims/:id  (claim team) - update status/company/surveyor/remarks/settlement, generates reference
async function updateClaim(req, res, next) {
  try {
    const { id } = req.params;
    let { status, insuranceCompanyId, surveyorName, claimTeamRemarks, settlementAmount } = req.body;
    surveyorName = clean(surveyorName);
    claimTeamRemarks = clean(claimTeamRemarks);

    const [rows] = await pool.query(`SELECT * FROM claims WHERE id = ?`, [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Claim not found.' });
    const existing = rows[0];

    const fields = [];
    const values = [];

    if (!existing.claim_reference) {
      const claimReference = await generateReferenceNumber('claims', 'claim_reference', 'CLM');
      fields.push('claim_reference = ?'); values.push(claimReference);
    }
    if (!existing.handled_by) {
      fields.push('handled_by = ?'); values.push(req.user.id);
    }

    if (status) { fields.push('status = ?'); values.push(status); }
    if (insuranceCompanyId !== undefined) { fields.push('insurance_company_id = ?'); values.push(insuranceCompanyId); }
    if (surveyorName !== undefined) { fields.push('surveyor_name = ?'); values.push(surveyorName); }
    if (claimTeamRemarks !== undefined) { fields.push('claim_team_remarks = ?'); values.push(claimTeamRemarks); }
    if (settlementAmount !== undefined) { fields.push('settlement_amount = ?'); values.push(settlementAmount); }
    fields.push('updated_at = NOW()');

    values.push(id);
    await pool.query(`UPDATE claims SET ${fields.join(', ')} WHERE id = ?`, values);

    if (status && status !== existing.status) {
      await pool.query(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by, remarks)
         VALUES ('claim', ?, ?, ?, ?, ?)`,
        [id, existing.status, status, req.user.id, claimTeamRemarks || null]
      );

      await notifyUser(existing.created_by, {
        type: 'claim_status_changed',
        title: 'Claim Status Updated',
        message: `Claim for ${existing.customer_name} is now "${status}".`,
        referenceType: 'claim',
        referenceId: id
      });
    }

    await logActivity({ userId: req.user.id, action: 'CLAIM_UPDATE', description: `Claim #${id} updated`, ip: req.ip });

    res.json({ success: true, message: 'Claim updated.' });
  } catch (err) { next(err); }
}

// GET /api/claims/files/:fileId/view - stream file inline for in-browser preview
async function viewClaimFile(req, res, next) {
  try {
    const { fileId } = req.params;
    const [rows] = await pool.query(`SELECT * FROM claim_files WHERE id = ?`, [fileId]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'File not found.' });

    const file = rows[0];
    const resolvedPath = path.join(__dirname, '..', 'uploads', FOLDER_MAP[file.file_type] || 'other', file.stored_name);

    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${file.original_name}"`);
    res.sendFile(resolvedPath);
  } catch (err) { next(err); }
}

module.exports = { createClaim, listClaims, getClaim, updateClaim, viewClaimFile };
