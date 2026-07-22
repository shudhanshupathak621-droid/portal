AuthGuard.require(['claim']);
Layout.render('claims');

let currentPage = 1;
let companiesCache = null;

async function loadCards() {
  try {
    const [all, pending, underProcess, settled] = await Promise.all([
      Api.get('/claims?limit=1'),
      Api.get('/claims?status=Pending&limit=1'),
      Api.get('/claims?status=Under Process&limit=1'),
      Api.get('/claims?status=Settled&limit=1')
    ]);
    document.getElementById('cardAll').textContent = all.total;
    document.getElementById('cardPending').textContent = pending.total;
    document.getElementById('cardUnderProcess').textContent = underProcess.total;
    document.getElementById('cardSettled').textContent = settled.total;
  } catch (err) { /* non-critical */ }
}

function filterStatus(status) {
  document.getElementById('statusFilter').value = status;
  currentPage = 1;
  loadClaims();
}

async function loadClaims() {
  const search = document.getElementById('searchInput').value.trim();
  const status = document.getElementById('statusFilter').value;
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = `<tr><td colspan="8">${UI.spinner()}</td></tr>`;

  try {
    const qs = new URLSearchParams({ page: currentPage, limit: 15 });
    if (search) qs.set('search', search);
    if (status) qs.set('status', status);

    const data = await Api.get(`/claims?${qs.toString()}`);
    renderTable(data.claims);
    renderPagination(data.total, data.page, data.limit);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-danger text-center py-4">${err.message}</td></tr>`;
  }
}

function renderTable(rows) {
  const tbody = document.getElementById('tableBody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">No claims found.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(c => `
    <tr class="cursor-pointer" onclick="openDetail(${c.id})">
      <td>${c.claim_reference || '<span class="text-muted">New</span>'}</td>
      <td>${UI.esc(c.customer_name)}</td>
      <td>${UI.esc(c.vehicle_number)}</td>
      <td>${UI.esc(c.policy_number)}</td>
      <td>${c.accident_date}</td>
      <td><span class="${UI.statusClass(c.status)}">${c.status}</span></td>
      <td>${c.settlement_amount ? '₹' + Number(c.settlement_amount).toLocaleString('en-IN') : '-'}</td>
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

function goToPage(p) { currentPage = p; loadClaims(); }

document.getElementById('searchInput').addEventListener('input', UI.debounce(() => { currentPage = 1; loadClaims(); }));
document.getElementById('statusFilter').addEventListener('change', () => { currentPage = 1; loadClaims(); });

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
    const [{ claim: c, files, history }, companies] = await Promise.all([
      Api.get(`/claims/${id}`), getCompanies()
    ]);

    body.innerHTML = `
      <div class="row g-4">
        <div class="col-md-5">
          <table class="table table-sm">
            <tr><th>Claim Ref.</th><td>${c.claim_reference || 'Will be generated on first update'}</td></tr>
            <tr><th>Customer</th><td>${UI.esc(c.customer_name)}</td></tr>
            <tr><th>Mobile</th><td>${UI.esc(c.mobile_number)}</td></tr>
            <tr><th>Vehicle No.</th><td>${UI.esc(c.vehicle_number)}</td></tr>
            <tr><th>Policy No.</th><td>${UI.esc(c.policy_number)}</td></tr>
            <tr><th>Accident</th><td>${c.accident_date} ${c.accident_time} - ${c.accident_location}</td></tr>
            <tr><th>Description</th><td>${c.claim_description || '-'}</td></tr>
            <tr><th>Notes</th><td>${c.notes || '-'}</td></tr>
            <tr><th>Reported By</th><td>${c.created_by_name}</td></tr>
          </table>
          <h6 class="mt-3">Documents</h6>
          ${files.length === 0 ? '<div class="text-muted small">No documents uploaded.</div>' : ''}
          ${files.map(f => `
            <div class="mb-3">
              <div class="small fw-semibold text-capitalize mb-1">${f.file_type}: ${f.original_name}</div>
              ${f.mime_type && f.mime_type.startsWith('image/')
                ? `<img src="${Api.fileUrl(`/claims/files/${f.id}/view`)}" class="img-fluid rounded border" style="max-height:250px;">`
                : f.mime_type && f.mime_type.startsWith('video/')
                ? `<video src="${Api.fileUrl(`/claims/files/${f.id}/view`)}" controls class="w-100 rounded border" style="max-height:250px;"></video>`
                : `<iframe src="${Api.fileUrl(`/claims/files/${f.id}/view`)}" class="iop-file-preview-frame" style="height:250px;"></iframe>`}
            </div>`).join('')}
        </div>
        <div class="col-md-7">
          <h6>Update Claim</h6>
          <form id="updateForm">
            <div class="row g-2">
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Status</label>
                <select class="form-select" name="status">
                  ${['Pending','Initiated','Under Process','Survey Scheduled','Approved','Rejected','Settled'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Insurance Company</label>
                <select class="form-select" name="insuranceCompanyId">
                  <option value="">Select</option>
                  ${companies.map(co => `<option value="${co.id}" ${co.id === c.insurance_company_id ? 'selected' : ''}>${co.name}</option>`).join('')}
                </select>
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Surveyor</label>
                <input class="form-control" name="surveyorName" value="${c.surveyor_name || ''}">
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold">Settlement Amount</label>
                <input type="number" step="0.01" class="form-control" name="settlementAmount" value="${c.settlement_amount || ''}">
              </div>
              <div class="col-12">
                <label class="form-label small fw-semibold">Remarks</label>
                <textarea class="form-control" name="claimTeamRemarks" rows="2">${c.claim_team_remarks || ''}</textarea>
              </div>
            </div>
            <button type="submit" class="btn btn-primary mt-3">Save Update</button>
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
      if (payload.settlementAmount === '') delete payload.settlementAmount;
      try {
        await Api.put(`/claims/${id}`, payload);
        UI.toast('Claim updated.');
        bootstrap.Modal.getInstance(document.getElementById('detailModal')).hide();
        loadClaims();
        loadCards();
      } catch (err) { UI.error(err); }
    });

  } catch (err) {
    body.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

loadCards();
loadClaims();
