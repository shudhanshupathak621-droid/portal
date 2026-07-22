const { pool } = require('../config/db');
const { generateReferenceNumber } = require('../utils/idGenerator');
const { logActivity } = require('../utils/activityLogger');
const { notifyUser } = require('../utils/notify');
const { clean } = require('../utils/sanitize');
const path = require('path');

// POST /api/quotations  (sales) - create quotation request + optional files
async function createQuotation(req, res, next) {
  const conn = await pool.getConnection();
  try {
    let { customerName, mobileNumber, vehicleNumber, insuranceType, queryRemarks, additionalNotes } = req.body;
    customerName = clean(customerName);
    mobileNumber = clean(mobileNumber);
    vehicleNumber = clean(vehicleNumber);
    insuranceType = clean(insuranceType);
    queryRemarks = clean(queryRemarks);
    additionalNotes = clean(additionalNotes);

    if (!customerName || !mobileNumber || !vehicleNumber || !insuranceType) {
      return res.status(400).json({ success: false, message: 'customerName, mobileNumber, vehicleNumber and insuranceType are required.' });
    }

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO quotations
       (customer_name, mobile_number, vehicle_number, insurance_type, query_remarks, additional_notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [customerName, mobileNumber, vehicleNumber, insuranceType, queryRemarks || null, additionalNotes || null, req.user.id]
    );
    const quotationId = result.insertId;

    // Save uploaded files (req.files from multer.fields)
    const files = req.files || {};
    const fileInserts = [];
    for (const type of ['rc', 'previous_policy']) {
      const key = type === 'rc' ? 'rc' : 'previousPolicy';
      if (files[key]) {
        for (const f of files[key]) {
          fileInserts.push([quotationId, type, f.originalname, f.filename, f.mimetype, f.size, req.user.id]);
        }
      }
    }
    if (fileInserts.length) {
      await conn.query(
        `INSERT INTO quotation_files (quotation_id, file_type, original_name, stored_name, mime_type, file_size, uploaded_by)
         VALUES ?`,
        [fileInserts]
      );
    }

    await conn.commit();

    await logActivity({ userId: req.user.id, action: 'NEW_QUOTATION', description: `Quotation #${quotationId} created for ${customerName}`, ip: req.ip });

    // Notify all operations users
    const [opsUsers] = await pool.query(
      `SELECT u.id FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'operations' AND u.is_active = 1`
    );
    for (const u of opsUsers) {
      await notifyUser(u.id, {
        type: 'quotation_new',
        title: 'New Quotation Request',
        message: `${customerName} (${vehicleNumber}) needs a quotation.`,
        referenceType: 'quotation',
        referenceId: quotationId
      });
    }

    res.status(201).json({ success: true, message: 'Quotation request submitted.', quotationId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

// GET /api/quotations  (sales sees own, operations/admin see all) - list + search + filter + pagination
async function listQuotations(req, res, next) {
  try {
    const { search, status, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const where = [];
    const params = [];

    if (req.user.role === 'sales') {
      where.push('q.created_by = ?');
      params.push(req.user.id);
    } else if (req.user.role === 'operations') {
      // operations sees all, but can filter to "mine" via ?mine=true
      if (req.query.mine === 'true') {
        where.push('q.assigned_operator = ?');
        params.push(req.user.id);
      }
    }

    if (status) { where.push('q.status = ?'); params.push(status); }

    if (search) {
      where.push(`(q.quotation_number LIKE ? OR q.policy_number LIKE ? OR q.vehicle_number LIKE ?
                    OR q.customer_name LIKE ? OR q.mobile_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT q.id, q.quotation_number, q.customer_name, q.mobile_number, q.vehicle_number,
              q.insurance_type, q.status, q.premium_amount, q.operator_remarks, q.locked_for_sales,
              ic.name AS insurance_company, u2.full_name AS assigned_operator_name,
              u1.full_name AS created_by_name, q.created_at, q.updated_at
       FROM quotations q
       LEFT JOIN insurance_companies ic ON q.insurance_company_id = ic.id
       LEFT JOIN users u1 ON q.created_by = u1.id
       LEFT JOIN users u2 ON q.assigned_operator = u2.id
       ${whereSql}
       ORDER BY q.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM quotations q ${whereSql}`, params
    );

    res.json({ success: true, quotations: rows, total: countRows[0].total, page: Number(page), limit: Number(limit) });
  } catch (err) { next(err); }
}

// GET /api/quotations/:id
async function getQuotation(req, res, next) {
  try {
    const { id } = req.params;
    const [rows] = await pool.query(
      `SELECT q.*, ic.name AS insurance_company, u1.full_name AS created_by_name, u2.full_name AS assigned_operator_name
       FROM quotations q
       LEFT JOIN insurance_companies ic ON q.insurance_company_id = ic.id
       LEFT JOIN users u1 ON q.created_by = u1.id
       LEFT JOIN users u2 ON q.assigned_operator = u2.id
       WHERE q.id = ?`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Quotation not found.' });

    const quotation = rows[0];

    if (req.user.role === 'sales' && quotation.created_by !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You cannot view this quotation.' });
    }

    const [files] = await pool.query(
      `SELECT id, file_type, original_name, stored_name, mime_type, file_size, created_at
       FROM quotation_files WHERE quotation_id = ?`, [id]
    );

    const [history] = await pool.query(
      `SELECT sh.old_status, sh.new_status, sh.remarks, sh.created_at, u.full_name AS changed_by_name
       FROM status_history sh JOIN users u ON sh.changed_by = u.id
       WHERE sh.entity_type = 'quotation' AND sh.entity_id = ? ORDER BY sh.created_at ASC`, [id]
    );

    res.json({ success: true, quotation, files, history });
  } catch (err) { next(err); }
}

// PUT /api/quotations/:id  (operations) - update status/company/premium/remarks, assigns operator, generates number
async function updateQuotation(req, res, next) {
  try {
    const { id } = req.params;
    let { status, insuranceCompanyId, premiumAmount, operatorRemarks, policyNumber } = req.body;
    operatorRemarks = clean(operatorRemarks);
    policyNumber = clean(policyNumber);

    const [rows] = await pool.query(`SELECT * FROM quotations WHERE id = ?`, [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Quotation not found.' });
    const existing = rows[0];

    const fields = [];
    const values = [];

    // Auto-generate quotation number + lock for sales the first time operations touches it
    if (!existing.quotation_number) {
      const quotationNumber = await generateReferenceNumber('quotations', 'quotation_number', 'QT');
      fields.push('quotation_number = ?'); values.push(quotationNumber);
    }
    if (!existing.assigned_operator) {
      fields.push('assigned_operator = ?'); values.push(req.user.id);
    }
    fields.push('locked_for_sales = 1');

    if (status) { fields.push('status = ?'); values.push(status); }
    if (insuranceCompanyId !== undefined) { fields.push('insurance_company_id = ?'); values.push(insuranceCompanyId); }
    if (premiumAmount !== undefined) { fields.push('premium_amount = ?'); values.push(premiumAmount); }
    if (operatorRemarks !== undefined) { fields.push('operator_remarks = ?'); values.push(operatorRemarks); }
    if (policyNumber !== undefined) { fields.push('policy_number = ?'); values.push(policyNumber); }
    fields.push('updated_at = NOW()');

    values.push(id);
    await pool.query(`UPDATE quotations SET ${fields.join(', ')} WHERE id = ?`, values);

    if (status && status !== existing.status) {
      await pool.query(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by, remarks)
         VALUES ('quotation', ?, ?, ?, ?, ?)`,
        [id, existing.status, status, req.user.id, operatorRemarks || null]
      );

      await notifyUser(existing.created_by, {
        type: 'quotation_updated',
        title: 'Quotation Status Updated',
        message: `Quotation for ${existing.customer_name} is now "${status}".`,
        referenceType: 'quotation',
        referenceId: id
      });
    }

    await logActivity({ userId: req.user.id, action: 'STATUS_UPDATE', description: `Quotation #${id} updated`, ip: req.ip });

    res.json({ success: true, message: 'Quotation updated.' });
  } catch (err) { next(err); }
}

// POST /api/quotations/:id/files  (operations) - upload quotation PDF
async function uploadQuotationFile(req, res, next) {
  try {
    const { id } = req.params;
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });

    await pool.query(
      `INSERT INTO quotation_files (quotation_id, file_type, original_name, stored_name, mime_type, file_size, uploaded_by)
       VALUES (?, 'quotation_pdf', ?, ?, ?, ?, ?)`,
      [id, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size, req.user.id]
    );

    res.status(201).json({ success: true, message: 'Quotation document uploaded.' });
  } catch (err) { next(err); }
}

// GET /api/quotations/files/:fileId/view - stream file inline for in-browser preview
async function viewQuotationFile(req, res, next) {
  try {
    const { fileId } = req.params;
    const [rows] = await pool.query(`SELECT * FROM quotation_files WHERE id = ?`, [fileId]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'File not found.' });

    const file = rows[0];

    // Files are stored under uploads/<subfolder>; resolve by file_type
    const folderMap = { rc: 'rc', previous_policy: 'policy', quotation_pdf: 'quotations', other: 'other' };
    const resolvedPath = path.join(__dirname, '..', 'uploads', folderMap[file.file_type] || 'other', file.stored_name);

    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${file.original_name}"`);
    res.sendFile(resolvedPath);
  } catch (err) { next(err); }
}

module.exports = {
  createQuotation, listQuotations, getQuotation, updateQuotation,
  uploadQuotationFile, viewQuotationFile
};
