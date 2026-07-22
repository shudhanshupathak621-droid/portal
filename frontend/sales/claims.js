AuthGuard.require(['sales']);
Layout.render('claims');

let currentPage = 1;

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
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">No claims reported yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(c => `
    <tr class="cursor-pointer" onclick="openDetail(${c.id})">
      <td>${c.claim_reference || '<span class="text-muted">Pending</span>'}</td>
      <td>${UI.esc(c.customer_name)}</td>
      <td>${UI.esc(c.vehicle_number)}</td>
      <td>${UI.esc(c.policy_number)}</td>
      <td><span class="${UI.statusClass(c.status)}">${c.status}</span></td>
      <td>${c.settlement_amount ? '₹' + Number(c.settlement_amount).toLocaleString('en-IN') : '-'}</td>
      <td class="small text-muted">${UI.formatDate(c.updated_at)}</td>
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

document.getElementById('claimForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('submitClaimBtn');
  btn.disabled = true; btn.textContent = 'Submitting...';
  try {
    const form = new FormData(e.target);
    await Api.post('/claims', form, { isForm: true });
    UI.toast('Claim submitted to claim team.');
    bootstrap.Modal.getInstance(document.getElementById('newClaimModal')).hide();
    e.target.reset();
    loadClaims();
  } catch (err) {
    UI.error(err);
  } finally {
    btn.disabled = false; btn.textContent = 'Submit to Claim Team';
  }
});

async function openDetail(id) {
  const modal = new bootstrap.Modal(document.getElementById('detailModal'));
  const body = document.getElementById('detailBody');
  body.innerHTML = `<div class="text-center py-4"><div class="spinner-border"></div></div>`;
  modal.show();

  try {
    const { claim: c, files, history } = await Api.get(`/claims/${id}`);
    body.innerHTML = `
      <div class="row g-4">
        <div class="col-md-5">
          <table class="table table-sm">
            <tr><th>Claim Ref.</th><td>${c.claim_reference || 'Pending'}</td></tr>
            <tr><th>Customer</th><td>${UI.esc(c.customer_name)}</td></tr>
            <tr><th>Mobile</th><td>${UI.esc(c.mobile_number)}</td></tr>
            <tr><th>Vehicle No.</th><td>${UI.esc(c.vehicle_number)}</td></tr>
            <tr><th>Policy No.</th><td>${UI.esc(c.policy_number)}</td></tr>
            <tr><th>Accident</th><td>${c.accident_date} ${c.accident_time} - ${c.accident_location}</td></tr>
            <tr><th>Status</th><td><span class="${UI.statusClass(c.status)}">${c.status}</span></td></tr>
            <tr><th>Company</th><td>${c.insurance_company || '-'}</td></tr>
            <tr><th>Surveyor</th><td>${c.surveyor_name || '-'}</td></tr>
            <tr><th>Settlement</th><td>${c.settlement_amount ? '₹' + Number(c.settlement_amount).toLocaleString('en-IN') : '-'}</td></tr>
            <tr><th>Claim Team Remarks</th><td>${c.claim_team_remarks || '-'}</td></tr>
            <tr><th>Description</th><td>${c.claim_description || '-'}</td></tr>
          </table>
          <h6 class="mt-3">Status History</h6>
          <ul class="list-group list-group-flush small">
            ${history.map(h => `<li class="list-group-item px-0">${h.old_status || 'Created'} → <strong>${h.new_status}</strong> by ${h.changed_by_name} <span class="text-muted">(${UI.formatDate(h.created_at)})</span></li>`).join('') || '<li class="list-group-item px-0 text-muted">No updates yet.</li>'}
          </ul>
        </div>
        <div class="col-md-7">
          <h6>Documents</h6>
          ${files.length === 0 ? '<div class="text-muted small">No documents uploaded.</div>' : ''}
          ${files.map(f => `
            <div class="mb-3">
              <div class="small fw-semibold text-capitalize mb-1">${f.file_type}: ${f.original_name}</div>
              ${f.mime_type && f.mime_type.startsWith('image/')
                ? `<img src="${Api.fileUrl(`/claims/files/${f.id}/view`)}" class="img-fluid rounded border" style="max-height:280px;">`
                : f.mime_type && f.mime_type.startsWith('video/')
                ? `<video src="${Api.fileUrl(`/claims/files/${f.id}/view`)}" controls class="w-100 rounded border" style="max-height:280px;"></video>`
                : `<iframe src="${Api.fileUrl(`/claims/files/${f.id}/view`)}" class="iop-file-preview-frame" style="height:280px;"></iframe>`}
            </div>`).join('')}
        </div>
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

loadClaims();
