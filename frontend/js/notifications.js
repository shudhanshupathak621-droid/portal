const Notifications = {
  socket: null,

  async init() {
    await this.load();
    this.connectSocket();
  },

  async load() {
    try {
      const data = await Api.get('/notifications');
      this.render(data.notifications, data.unreadCount);
    } catch (err) {
      // fail silently on dashboards - notification bell isn't critical path
    }
  },

  render(notifications, unreadCount) {
    const dot = document.getElementById('notifDot');
    const dropdown = document.getElementById('notifDropdown');
    if (!dropdown) return;

    if (dot) dot.classList.toggle('d-none', !unreadCount);

    if (!notifications || notifications.length === 0) {
      dropdown.innerHTML = `<div class="text-muted small px-2 py-3 text-center">No notifications yet.</div>`;
      return;
    }

    dropdown.innerHTML = `
      <div class="d-flex justify-content-between align-items-center px-2 pb-2 border-bottom mb-1">
        <span class="fw-semibold small">Notifications</span>
        <div>
          <button class="btn btn-sm btn-link p-0 me-2" onclick="Notifications.markAllRead()">Mark all read</button>
          <button class="btn btn-sm btn-link text-danger p-0" onclick="Notifications.clearAll()">Clear all</button>
        </div>
      </div>
      ${notifications.map(n => `
        <div class="dropdown-item small ${n.is_read ? '' : 'bg-light'} py-2 d-flex justify-content-between align-items-start gap-2" style="white-space:normal;">
          <div>
            <div class="fw-semibold">${n.title}</div>
            <div class="text-muted">${n.message || ''}</div>
            <div class="text-muted" style="font-size:.7rem;">${UI.formatDate(n.created_at || n.createdAt)}</div>
          </div>
          <button class="btn btn-sm btn-link text-muted p-0" title="Delete" onclick="event.stopPropagation(); Notifications.deleteOne(${n.id})"><i class="bi bi-x-lg"></i></button>
        </div>
      `).join('')}`;
  },

  async deleteOne(id) {
    try {
      await Api.del(`/notifications/${id}`);
      await this.load();
    } catch (err) { UI.error(err); }
  },

  async clearAll() {
    if (!confirm('Clear all notifications? This cannot be undone.')) return;
    try {
      await Api.del('/notifications');
      await this.load();
    } catch (err) { UI.error(err); }
  },

  async markAllRead() {
    try {
      await Api.patch('/notifications/read-all');
      await this.load();
    } catch (err) { UI.error(err); }
  },

  connectSocket() {
    if (typeof io === 'undefined') return; // socket.io client not loaded on this page
    const token = Api.getToken();
    if (!token || this.socket) return;

    this.socket = io(window.APP_CONFIG.SOCKET_URL, { auth: { token } });
    this.socket.on('notification:new', () => {
      this.load();
      UI.toast('You have a new notification', 'info');
    });
  }
};
