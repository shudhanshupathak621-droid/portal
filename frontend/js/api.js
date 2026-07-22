// Thin wrapper around fetch() that attaches the JWT, handles JSON, and
// redirects to login on 401. Used by every page's page-specific JS.
const Api = (() => {
  const BASE = window.APP_CONFIG.API_BASE_URL;

  function getToken() {
    return localStorage.getItem('iop_token');
  }

  function getUser() {
    try { return JSON.parse(localStorage.getItem('iop_user')); } catch { return null; }
  }

  function setSession(token, user) {
    localStorage.setItem('iop_token', token);
    localStorage.setItem('iop_user', JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem('iop_token');
    localStorage.removeItem('iop_user');
  }

  async function request(path, { method = 'GET', body, isForm = false, headers = {} } = {}) {
    const token = getToken();
    const opts = {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...headers
      }
    };
    if (body !== undefined) opts.body = isForm ? body : JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);

    if (res.status === 401) {
      clearSession();
      window.location.href = '/login/index.html?expired=1';
      return Promise.reject(new Error('Session expired'));
    }

    let data;
    try { data = await res.json(); } catch { data = null; }

    if (!res.ok) {
      throw new Error((data && data.message) || `Request failed (${res.status})`);
    }
    return data;
  }

  return {
    get: (path) => request(path),
    post: (path, body, opts = {}) => request(path, { method: 'POST', body, ...opts }),
    put: (path, body, opts = {}) => request(path, { method: 'PUT', body, ...opts }),
    patch: (path, body, opts = {}) => request(path, { method: 'PATCH', body, ...opts }),
    del: (path) => request(path, { method: 'DELETE' }),
    fileUrl: (path) => `${BASE}${path}?token=${encodeURIComponent(getToken() || '')}`,
    getToken, getUser, setSession, clearSession
  };
})();
