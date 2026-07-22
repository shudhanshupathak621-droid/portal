AuthGuard.require(['admin']);
Layout.render('notices');

async function loadNotices() {
  const list = document.getElementById('noticeList');
  list.innerHTML = UI.spinner();
  try {
    const { notices } = await Api.get('/notices');
    if (!notices.length) {
      list.innerHTML = `<div class="text-center text-muted py-4">No notices published yet.</div>`;
      return;
    }
    list.innerHTML = notices.map(n => `
      <div class="col-md-6 col-lg-4">
        <div class="iop-card h-100">
          <div class="d-flex justify-content-between">
            <h6 class="fw-bold">${UI.esc(n.title)}</h6>
            <button class="btn btn-sm btn-link text-danger p-0" onclick="deleteNotice(${n.id})"><i class="bi bi-trash"></i></button>
          </div>
          <p class="small text-muted mb-2" style="white-space:pre-wrap;">${UI.esc(n.body)}</p>
          ${n.attachment_path ? `<a href="${Api.fileUrl(`/notices/${n.id}/attachment`)}" target="_blank" class="small"><i class="bi bi-paperclip"></i> ${n.attachment_name}</a>` : ''}
          <div class="text-muted small mt-2">By ${n.created_by_name} · ${UI.formatDate(n.created_at)}</div>
        </div>
      </div>`).join('');
  } catch (err) {
    list.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

document.getElementById('noticeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const fd = new FormData(e.target);
    await Api.post('/notices', fd, { isForm: true });
    UI.toast('Notice published.');
    bootstrap.Modal.getInstance(document.getElementById('newNoticeModal')).hide();
    e.target.reset();
    loadNotices();
  } catch (err) { UI.error(err); }
});

async function deleteNotice(id) {
  if (!confirm('Remove this notice?')) return;
  try {
    await Api.del(`/notices/${id}`);
    UI.toast('Notice removed.');
    loadNotices();
  } catch (err) { UI.error(err); }
}

loadNotices();
