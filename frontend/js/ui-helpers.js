// Small shared UI helpers: toasts, theme toggle, status badge class, loading spinner.
const UI = {
  toastContainer: null,

  ensureToastContainer() {
    if (!this.toastContainer) {
      const div = document.createElement('div');
      div.className = 'iop-toast-container';
      document.body.appendChild(div);
      this.toastContainer = div;
    }
    return this.toastContainer;
  },

  toast(message, type = 'success') {
    const container = this.ensureToastContainer();
    const el = document.createElement('div');
    const bg = { success: 'text-bg-success', error: 'text-bg-danger', info: 'text-bg-primary' }[type] || 'text-bg-primary';
    el.className = `toast align-items-center ${bg} border-0 show mb-2`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">${message}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" onclick="this.closest('.toast').remove()"></button>
      </div>`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  },

  error(err) {
    this.toast(err && err.message ? err.message : 'Something went wrong.', 'error');
  },

  statusClass(status) {
    return 'badge-status status-' + String(status).replace(/\s+/g, '-');
  },

  initTheme() {
    const saved = localStorage.getItem('iop_theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);
  },

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('iop_theme', next);
  },

  formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) +
           ' ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  },

  // Escapes user-supplied text before it's inserted via innerHTML, to prevent
  // stored XSS (e.g. someone typing "<script>..." into a customer name field).
  // Always wrap untrusted fields (names, remarks, notes, notice text, etc.) with this.
  esc(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
  },

  spinner() {
    return `<div class="text-center py-4"><div class="spinner-border text-primary" role="status"></div></div>`;
  },

  debounce(fn, delay = 400) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }
};

UI.initTheme();
