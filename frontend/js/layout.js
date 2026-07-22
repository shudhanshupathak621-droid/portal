// Renders the sidebar + topbar shell. Call Layout.render('quotations') from each page.
const Layout = {
  navByRole: {
    admin: [
      { key: 'overview', label: 'Dashboard', icon: 'bi-speedometer2', href: '/admin/dashboard.html' },
      { key: 'employees', label: 'Employees', icon: 'bi-people', href: '/admin/employees.html' },
      { key: 'notices', label: 'Notice Board', icon: 'bi-megaphone', href: '/admin/notices.html' },
      { key: 'reports', label: 'Performance Reports', icon: 'bi-graph-up', href: '/admin/reports.html' },
      { key: 'logs', label: 'Activity Logs', icon: 'bi-clock-history', href: '/admin/logs.html' },
      { key: 'chat', label: 'Chat', icon: 'bi-chat-dots', href: '/chat/chat.html' }
    ],
    sales: [
      { key: 'quotations', label: 'Quotations', icon: 'bi-file-earmark-text', href: '/sales/dashboard.html' },
      { key: 'claims', label: 'Claims', icon: 'bi-shield-exclamation', href: '/sales/claims.html' },
      { key: 'notices', label: 'Notice Board', icon: 'bi-megaphone', href: '/notice/notice.html' },
      { key: 'chat', label: 'Chat', icon: 'bi-chat-dots', href: '/chat/chat.html' }
    ],
    operations: [
      { key: 'quotations', label: 'Quotation Requests', icon: 'bi-file-earmark-text', href: '/operations/dashboard.html' },
      { key: 'notices', label: 'Notice Board', icon: 'bi-megaphone', href: '/notice/notice.html' },
      { key: 'chat', label: 'Chat', icon: 'bi-chat-dots', href: '/chat/chat.html' }
    ],
    claim: [
      { key: 'claims', label: 'Claims', icon: 'bi-shield-exclamation', href: '/claim/dashboard.html' },
      { key: 'notices', label: 'Notice Board', icon: 'bi-megaphone', href: '/notice/notice.html' },
      { key: 'chat', label: 'Chat', icon: 'bi-chat-dots', href: '/chat/chat.html' }
    ]
  },

  render(activeKey) {
    const user = Api.getUser();
    if (!user) return;
    const items = this.navByRole[user.role] || [];

    const sidebar = document.getElementById('iop-sidebar-container');
    const topbar = document.getElementById('iop-topbar-container');
    if (!sidebar || !topbar) return;

    sidebar.innerHTML = `
      <div class="iop-sidebar" id="iopSidebar">
        <div class="brand d-flex align-items-center gap-2">
          <img src="/assets/usecur-icon.png" alt="USecur" style="height:28px;">
          <span>USecur</span>
        </div>
        <nav class="nav flex-column mt-2">
          ${items.map(i => `
            <a class="nav-link ${i.key === activeKey ? 'active' : ''}" href="${i.href}">
              <i class="bi ${i.icon}"></i> ${i.label}
            </a>`).join('')}
        </nav>
        <div class="mt-auto p-3 border-top" style="border-color: rgba(255,255,255,.08) !important;">
          <a class="nav-link px-0" href="#" onclick="AuthGuard.logout(); return false;">
            <i class="bi bi-box-arrow-right"></i> Logout
          </a>
        </div>
      </div>`;

    topbar.innerHTML = `
      <div class="iop-topbar">
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-sm btn-outline-secondary d-md-none" onclick="Layout.toggleSidebar()">
            <i class="bi bi-list"></i>
          </button>
          <div class="input-group input-group-sm d-none d-md-flex" style="width:320px;">
            <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
            <input type="text" id="globalSearchInput" class="form-control" placeholder="Search quotation, claim, vehicle, customer...">
          </div>
        </div>
        <div class="d-flex align-items-center gap-3">
          <button class="btn btn-sm btn-outline-secondary" onclick="UI.toggleTheme()"><i class="bi bi-moon-stars"></i></button>
          <div class="dropdown position-relative">
            <button class="btn btn-sm btn-outline-secondary position-relative" data-bs-toggle="dropdown">
              <i class="bi bi-bell"></i>
              <span id="notifDot" class="iop-notif-dot d-none"></span>
            </button>
            <div class="dropdown-menu dropdown-menu-end p-2" id="notifDropdown" style="width:320px; max-height:400px; overflow:auto;">
              <div class="text-muted small px-2 py-3 text-center">Loading...</div>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <div class="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center" style="width:32px;height:32px;font-size:.8rem;">
              ${(user.fullName || '?').substring(0,1).toUpperCase()}
            </div>
            <div class="d-none d-sm-block">
              <div class="fw-semibold small">${user.fullName}</div>
              <div class="text-muted" style="font-size:.7rem; text-transform:capitalize;">${user.role}</div>
            </div>
          </div>
        </div>
      </div>`;

    const searchInput = document.getElementById('globalSearchInput');
    if (searchInput) {
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && searchInput.value.trim()) {
          window.location.href = `/shared/search-results.html?q=${encodeURIComponent(searchInput.value.trim())}`;
        }
      });
    }

    Notifications.init();
  },

  toggleSidebar() {
    document.getElementById('iopSidebar')?.classList.toggle('open');
  }
};
