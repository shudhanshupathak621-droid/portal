// Single place to point the frontend at your deployed backend.
// Change this after deploying the backend to Railway/Render, e.g.
// 'https://insurance-portal-api.up.railway.app/api'
window.APP_CONFIG = {
  API_BASE_URL: (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : 'https://YOUR-BACKEND-URL.up.railway.app/api',
  SOCKET_URL: (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000'
    : 'https://YOUR-BACKEND-URL.up.railway.app'
};
