const user = AuthGuard.require(['admin', 'sales', 'operations', 'claim']);
Layout.render('notices');

async function loadNotices() {
  const list = document.getElementById('noticeList');
  list.innerHTML = UI.spinner();
  try {
    const { notices } = await Api.get('/notices');
    if (!notices.length) {
      list.innerHTML = `<div class="text-center text-muted py-4">No notices right now.</div>`;
      return;
    }
    list.innerHTML = notices.map(n => `
      <div class="col-md-6 col-lg-4">
        <div class="iop-card h-100">
          <h6 class="fw-bold">${UI.esc(n.title)}</h6>
          <p class="small text-muted mb-2" style="white-space:pre-wrap;">${UI.esc(n.body)}</p>
          ${n.attachment_path ? `<a href="${Api.fileUrl(`/notices/${n.id}/attachment`)}" target="_blank" class="small"><i class="bi bi-paperclip"></i> ${n.attachment_name}</a>` : ''}
          <div class="text-muted small mt-2">By ${n.created_by_name} · ${UI.formatDate(n.created_at)}</div>
        </div>
      </div>`).join('');

    // Mark all as read now that the employee has viewed the board
    notices.forEach(n => Api.post(`/notices/${n.id}/read`).catch(() => {}));
  } catch (err) {
    list.innerHTML = `<div class="text-danger">${err.message}</div>`;
  }
}

loadNotices();
