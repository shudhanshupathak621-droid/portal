AuthGuard.require(['sales']);
Layout.render('quotations');

let currentPage = 1;

async function loadQuotations() {
  const search = document.getElementById('searchInput').value.trim();
  const status = document.getElementById('statusFilter').value;
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = `<tr><td colspan="9">${UI.spinner()}</td></tr>`;

  try {
    const qs = new URLSearchParams({ page: currentPage, limit: 15 });
    if (search) qs.set('search', search);
    if (status) qs.set('status', status);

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
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">No quotation requests yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(q => `
    <tr class="cursor-pointer" onclick="openDetail(${q.id})">
      <td>${q.quotation_number || '<span class="text-muted">Pending</span>'}</td>
      <td>${UI.esc(q.customer_name)}</td>
      <td>${UI.esc(q.vehicle_number)}</td>
      <td><span class="${UI.statusClass(q.status)}">${q.status}</span></td>
      <td>${q.insurance_company || '-'}</td>
      <td>${q.premium_amount ? '₹' + Number(q.premium_amount).toLocaleString('en-IN') : '-'}</td>
      <td>${q.assigned_operator_name || '-'}</td>
      <td class="small text-muted">${UI.formatDate(q.updated_at)}</td>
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

document.getElementById('quotationForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('submitQuotationBtn');
  btn.disabled = true; btn.textContent = 'Submitting...';
  try {
    const form = new FormData(e.target);
    await Api.post('/quotations', form, { isForm: true });
    UI.toast('Quotation request submitted.');
    bootstrap.Modal.getInstance(document.getElementById('newQuotationModal')).hide();
    e.target.reset();
    loadQuotations();
  } catch (err) {
    UI.error(err);
  } finally {
    btn.disabled = false; btn.textContent = 'Submit Request';
  }
});

async function openDetail(id) {
  const modal = new bootstrap.Modal(document.getElementById('detailModal'));
  const body = document.getElementById('detailBody');
  body.innerHTML = `<div class="text-center py-4"><div class="spinner-border"></div></div>`;
  modal.show();

  try {
    const { quotation: q, files, history } = await Api.get(`/quotations/${id}`);
    body.innerHTML = `
      <div class="row g-4">
        <div class="col-md-5">
          <table class="table table-sm">
            <tr><th>Quotation No.</th><td>${q.quotation_number || 'Pending'}</td></tr>
            <tr><th>Customer</th><td>${UI.esc(q.customer_name)}</td></tr>
            <tr><th>Mobile</th><td>${UI.esc(q.mobile_number)}</td></tr>
            <tr><th>Vehicle No.</th><td>${UI.esc(q.vehicle_number)}</td></tr>
            <tr><th>Insurance Type</th><td>${q.insurance_type}</td></tr>
            <tr><th>Status</th><td><span class="${UI.statusClass(q.status)}">${q.status}</span></td></tr>
            <tr><th>Company</th><td>${q.insurance_company || '-'}</td></tr>
            <tr><th>Premium</th><td>${q.premium_amount ? '₹' + Number(q.premium_amount).toLocaleString('en-IN') : '-'}</td></tr>
            <tr><th>Policy No.</th><td>${UI.esc(q.policy_number) || '-'}</td></tr>
            <tr><th>Operator Remarks</th><td>${UI.esc(q.operator_remarks) || '-'}</td></tr>
            <tr><th>Query</th><td>${UI.esc(q.query_remarks) || '-'}</td></tr>
            <tr><th>Notes</th><td>${UI.esc(q.additional_notes) || '-'}</td></tr>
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
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="small fw-semibold text-capitalize">${f.file_type.replace('_',' ')}: ${f.original_name}</span>
              </div>
              ${f.mime_type && f.mime_type.startsWith('image/')
                ? `<img src="${Api.fileUrl(`/quotations/files/${f.id}/view`)}" class="img-fluid rounded border" style="max-height:300px;">`
                : `<iframe src="${Api.fileUrl(`/quotations/files/${f.id}/view`)}" class="iop-file-preview-frame" style="height:300px;"></iframe>`}
            </div>`).join('')}
        </div>
      </div>`;
  } catch (err) {
    body.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

loadQuotations();
