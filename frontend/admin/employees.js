AuthGuard.require(['admin']);
Layout.render('employees');

async function loadEmployees() {
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = `<tr><td colspan="8">${UI.spinner()}</td></tr>`;
  try {
    const { users } = await Api.get('/users');
    if (!users.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">No employees yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = users.map(u => `
      <tr>
        <td>${u.employee_code || '-'}</td>
        <td>${UI.esc(u.full_name)}</td>
        <td>${UI.esc(u.email)}</td>
        <td>${UI.esc(u.phone) || '-'}</td>
        <td class="text-capitalize">${u.role}</td>
        <td>${u.is_active ? '<span class="badge-status status-Completed">Active</span>' : '<span class="badge-status status-Rejected">Inactive</span>'}</td>
        <td class="small text-muted">${u.last_login ? UI.formatDate(u.last_login) : 'Never'}</td>
        <td class="text-end">
          <div class="dropdown">
            <button class="btn btn-sm btn-outline-secondary" data-bs-toggle="dropdown"><i class="bi bi-three-dots"></i></button>
            <ul class="dropdown-menu dropdown-menu-end">
              <li><a class="dropdown-item" href="#" onclick="openEdit(${u.id}, '${escapeAttr(u.full_name)}', '${escapeAttr(u.phone || '')}', '${u.role}'); return false;">Edit</a></li>
              <li><a class="dropdown-item" href="#" onclick="toggleStatus(${u.id}, ${u.is_active ? 'false' : 'true'}); return false;">${u.is_active ? 'Deactivate' : 'Activate'}</a></li>
              <li><a class="dropdown-item" href="#" onclick="resetPassword(${u.id})">Reset Password</a></li>
              <li><hr class="dropdown-divider"></li>
              <li><a class="dropdown-item text-danger" href="#" onclick="deleteEmployee(${u.id})">Delete</a></li>
            </ul>
          </div>
        </td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-danger text-center py-4">${err.message}</td></tr>`;
  }
}

function escapeAttr(s) { return String(s).replace(/'/g, "\\'"); }

document.getElementById('newEmpForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target).entries());
  try {
    await Api.post('/users', payload);
    UI.toast('Employee created.');
    bootstrap.Modal.getInstance(document.getElementById('newEmpModal')).hide();
    e.target.reset();
    loadEmployees();
  } catch (err) { UI.error(err); }
});

function openEdit(id, fullName, phone, role) {
  const form = document.getElementById('editEmpForm');
  form.id.value = id;
  form.fullName.value = fullName;
  form.phone.value = phone;
  form.role.value = role;
  new bootstrap.Modal(document.getElementById('editEmpModal')).show();
}

document.getElementById('editEmpForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const id = fd.get('id');
  const payload = { fullName: fd.get('fullName'), phone: fd.get('phone'), role: fd.get('role') };
  try {
    await Api.put(`/users/${id}`, payload);
    UI.toast('Employee updated.');
    bootstrap.Modal.getInstance(document.getElementById('editEmpModal')).hide();
    loadEmployees();
  } catch (err) { UI.error(err); }
});

async function toggleStatus(id, activate) {
  try {
    await Api.patch(`/users/${id}/status`, { isActive: activate });
    UI.toast(`Employee ${activate ? 'activated' : 'deactivated'}.`);
    loadEmployees();
  } catch (err) { UI.error(err); }
}

async function resetPassword(id) {
  if (!confirm('Generate a new temporary password for this employee?')) return;
  try {
    const data = await Api.post(`/users/${id}/reset-password`);
    alert(`Temporary password: ${data.tempPassword}\n\nShare this securely with the employee. They will be asked to change it on next login.`);
  } catch (err) { UI.error(err); }
}

async function deleteEmployee(id) {
  if (!confirm('Delete this employee permanently? This cannot be undone.')) return;
  try {
    await Api.del(`/users/${id}`);
    UI.toast('Employee deleted.');
    loadEmployees();
  } catch (err) { UI.error(err); }
}

loadEmployees();
