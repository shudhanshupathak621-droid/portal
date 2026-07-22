AuthGuard.require(['admin']);
Layout.render('logs');

async function loadLogs() {
  const action = document.getElementById('actionFilter').value;
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = `<tr><td colspan="5">${UI.spinner()}</td></tr>`;
  try {
    const qs = new URLSearchParams({ limit: 100 });
    if (action) qs.set('action', action);
    const { logs } = await Api.get(`/activity-logs?${qs.toString()}`);
    if (!logs.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">No activity recorded yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = logs.map(l => `
      <tr>
        <td>${l.user_name || 'System'}</td>
        <td><span class="badge text-bg-light border">${l.action}</span></td>
        <td class="small">${l.description || '-'}</td>
        <td class="small text-muted">${l.ip_address || '-'}</td>
        <td class="small text-muted">${UI.formatDate(l.created_at)}</td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-danger text-center py-4">${err.message}</td></tr>`;
  }
}

document.getElementById('actionFilter').addEventListener('change', loadLogs);
loadLogs();
