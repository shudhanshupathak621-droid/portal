// Include this before any protected page's own script.
// Usage: <script>AuthGuard.require(['admin']);</script>
const AuthGuard = {
  require(allowedRoles) {
    const token = Api.getToken();
    const user = Api.getUser();
    if (!token || !user) {
      window.location.href = '/login/index.html';
      return null;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      window.location.href = this.homeFor(user.role);
      return null;
    }
    return user;
  },
  homeFor(role) {
    const map = {
      admin: '/admin/dashboard.html',
      sales: '/sales/dashboard.html',
      operations: '/operations/dashboard.html',
      claim: '/claim/dashboard.html'
    };
    return map[role] || '/login/index.html';
  },
  logout() {
    Api.post('/auth/logout').catch(() => {});
    Api.clearSession();
    window.location.href = '/login/index.html';
  }
};
