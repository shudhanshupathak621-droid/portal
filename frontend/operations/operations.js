AuthGuard.require(['operations']);
Layout.render('quotations');

let currentPage = 1;
let currentStatus = '';
let companiesCache = null;

async function loadCards() {
  try {
    const [all, pending, ongoing, completed] = await Promise.all([
      Api.get('/quotations?limit=1'),
      Api.get('/quotations?status=Pending&limit=1'),
      Api.get('/quotations?status=Ongoing&limit=1'),
      Api.get('/quotations?status=Completed&limit=1')
    ]);
    document.getElementById('cardAll').textContent = all.total;
    document.getElementById('cardPending').textContent = pending.total;
    document.getElementById('cardOngoing').textContent = ongoing.total;
    document.getElementById('cardCompleted').textContent = completed.total;
  } catch (err) { /* non-critical */ }
}

function filterStatus(status) {
  currentStatus = status;
  document.getElementById('statusFilter').value = status;
  currentPage = 1;
  loadQuotations();
}

async function loadQuotations() {
  const search = document.getElementById('searchInput').value.trim();
  const status = document.getElementById('statusFilter').value;
  const mine = document.getElementById('mineOnly').checked;
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = `<tr><td colspan="9">${UI.spinner()}</td></tr>`;

  try {
    const qs = new URLSearchParams({ page: currentPage, limit: 15 });
    if (search) qs.set('search', search);
    if (status) qs.set('status', status);
    if (mine) qs.set('mine', 'true');

    const data = await Api.get(`/quotations?${qs.toString()}`);
    renderTable(data.quotations);
    renderPagination(data.total, data.page, data.limit);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-danger text-center py-4">${err.message}</td></tr>`;
  }
}

function renderTable(rows) {
  const tbody = document.getElementById('tableBody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">No quotation requests found.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(q => `
    <tr class="cursor-pointer" onclick="openDetail(${q.id})">
      <td>${q.quotation_number || '<span class="text-muted">New</span>'}</td>
      <td>${UI.esc(q.customer_name)}</td>
      <td>${UI.esc(q.vehicle_number)}</td>
      <td>${q.created_by_name}</td>
      <td><span class="${UI.statusClass(q.status)}">${q.status}</span></td>
      <td>${q.insurance_company || '-'}</td>
      <td>${q.premium_amount ? '₹' + Number(q.premium_amount).toLocaleString('en-IN') : '-'}</td>
      <td class="small text-muted">${UI.formatDate(q.created_at)}</td>
      <td><i class="bi bi-chevron-right text-muted"></i></td>
    </tr>`).join('');
}

function renderPagination(total, page, limit) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const pag = document.getElementById('pagination');
  let html = '';
  for (let i = 1; i <= totalPages; i++) {
    html += `<li class="page-item ${i === page ? 'active' : ''}"><a class="page-link" href="#" onclick="goToPage(${i}); return false;">${i}</a></li>`;
  }
  pag.innerHTML = html;
}

function goToPage(p) { currentPage = p; loadQuotations(); }

document.getElementById('searchInput').addEventListener('input', UI.debounce(() => { currentPage = 1; loadQuotations(); }));
document.getElementById('statusFilter').addEventListener('change', () => { currentPage = 1; loadQuotations(); });
document.getElementById('mineOnly').addEventListener('change', () => { currentPage = 1; loadQuotations(); });

async function getCompanies() {
  if (companiesCache) return companiesCache;
  const data = await Api.get('/insurance-companies');
  companiesCache = data.companies;
  return companiesCache;
}

async function openDetail(id) {
  const modal = new bootstrap.Modal(document.getElementById('detailModal'));
  const body = document.getElementById('detailBody');
  body.innerHTML = `<div class="text-center py-4"><div class="spinner-border"></div></div>`;
  modal.show();

  try {
    const [{ quotation: q, files, history }, companies] = await Promise.all([
      Api.get(`/quotations/${id}`), getCompanies()
    ]);

    body.innerHTML = `
      <div class="row g-4">
        <div class="col-md-5">
          <table class="table table-sm">
            <tr><th>Quotation No.</th><td>${q.quotation_number || 'Will be generated on first update'}</td></tr>
            <tr><th>Customer</th><td>${UI.esc(q.customer_name)}</td></tr>
            <tr><th>Mobile</th><td>${UI.esc(q.mobile_number)}</td></tr>
            <tr><th>Vehicle No.</th><td>${UI.esc(q.vehicle_number)}</td></tr>
            <tr><th>Insurance Type</th><td>${q.insurance_type}</td></tr>
            <tr><th>Query</th><td>${q.query_remarks || '-'}</td></tr>
            <tr><th>Notes</th><td>${q.additional_notes || '-'}</td></tr>
            <tr><th>Sales Rep</th><td>${q.created_by_name}</td></tr>
          </table>
          <h6 class="mt-3">Documents</h6>
          ${files.length === 0 ? '<div class="text-muted small">No documents uploaded.</div>' : ''}
          ${files.map(f => `
            <div class="mb-3">
              <div class="small fw-semibold text-capitalize mb-1">${f.file_type.replace('_',' ')}: ${f.original_name}</div>
              ${f.mime_type && f.mime_type.startsWith('image/')
                ? `<img src="${Api.fileUrl(`/quotations/files/${f.id}/view`)}" class="img-fluid rounded border" style="max-height:250px;">`
                : `<iframe src="${Api.fileUrl(`/quotations/files/${f.id}/view`)}" class="iop-file-preview-frame" style="height:250px;"></iframe>`}
            </div>`).join('')}
        </div>
        <div class="col-md-7">
          <h6>Update Quotation</h6>
          <form id="updateForm">
            <div class="row g-2">
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Status</label>
                <select class="form-select" name="status">
                  ${['Pending','On It','Ongoing','Quotation Sent','Rejected','Completed'].map(s => `<option ${s === q.status ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Insurance Company</label>
                <select class="form-select" name="insuranceCompanyId">
                  <option value="">Select</option>
                  ${companies.map(c => `<option value="${c.id}" ${c.id === q.insurance_company_id ? 'selected' : ''}>${c.name}</option>`).join('')}
                </select>
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Premium Amount</label>
                <input type="number" step="0.01" class="form-control" name="premiumAmount" value="${q.premium_amount || ''}">
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Policy Number</label>
                <input class="form-control" name="policyNumber" value="${q.policy_number || ''}">
              </div>
              <div class="col-12">
                <label class="form-label small fw-semibold">Remarks</label>
                <textarea class="form-control" name="operatorRemarks" rows="2">${q.operator_remarks || ''}</textarea>
              </div>
            </div>
            <button type="submit" class="btn btn-primary mt-3">Save Update</button>
          </form>

          <hr>
          <h6>Upload Quotation PDF</h6>
          <form id="uploadForm" class="d-flex gap-2">
            <input type="file" name="quotationPdf" class="form-control" accept=".pdf" required>
            <button type="submit" class="btn btn-outline-primary text-nowrap">Upload</button>
          </form>

          <h6 class="mt-3">Status History</h6>
          <ul class="list-group list-group-flush small">
            ${history.map(h => `<li class="list-group-item px-0">${h.old_status || 'Created'} → <strong>${h.new_status}</strong> by ${h.changed_by_name} <span class="text-muted">(${UI.formatDate(h.created_at)})</span></li>`).join('') || '<li class="list-group-item px-0 text-muted">No updates yet.</li>'}
          </ul>
        </div>
      </div>`;

    document.getElementById('updateForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      if (payload.insuranceCompanyId === '') delete payload.insuranceCompanyId;
      if (payload.premiumAmount === '') delete payload.premiumAmount;
      try {
        await Api.put(`/quotations/${id}`, payload);
        UI.toast('Quotation updated.');
        bootstrap.Modal.getInstance(document.getElementById('detailModal')).hide();
        loadQuotations();
        loadCards();
      } catch (err) { UI.error(err); }
    });

    document.getElementById('uploadForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const fd = new FormData(e.target);
        await Api.post(`/quotations/${id}/files`, fd, { isForm: true });
        UI.toast('Quotation PDF uploaded.');
        openDetail(id);
      } catch (err) { UI.error(err); }
    });

  } catch (err) {
    body.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

loadCards();
loadQuotations();
