# Insurance Operations Portal

A complete, role-based Insurance Operations Portal for a small organization (up to 30 employees).
Built with Node.js/Express/MySQL on the backend and Bootstrap 5 + vanilla JavaScript on the frontend,
with real-time chat and notifications via Socket.IO.

## Roles
- **Admin** — employee management, notice board, dashboard & charts, performance reports, activity logs
- **Sales** — create quotation requests, report claims, track both, in-browser document preview
- **Operations** — work quotation requests, update status/company/premium, upload quotation PDF
- **Claim** — work claims, update status/surveyor/settlement

---

## 1. Local Setup

### Prerequisites
- Node.js 18+
- MySQL 8+

### Database
```bash
mysql -u root -p < database/schema.sql
```

### Backend
```bash
cd backend
cp .env.example .env
# edit .env with your DB credentials and a strong JWT_SECRET
npm install
npm run seed:admin      # creates the first Admin account from .env
npm run dev              # or: npm start
```
The API runs on `http://localhost:5000` by default. Health check: `GET /api/health`.

### Frontend
The frontend is static HTML/CSS/JS — no build step. Serve the `frontend/` folder with any
static server, e.g.:
```bash
cd frontend
npx serve .
```
Open `frontend/js/config.js` and confirm `API_BASE_URL` / `SOCKET_URL` point at your backend
(defaults to `http://localhost:5000` when running on `localhost`).

Log in with the admin email/password you set in `backend/.env` (`DEFAULT_ADMIN_EMAIL` /
`DEFAULT_ADMIN_PASSWORD`). You'll be asked to change the password on first login.

---

## 2. Deploying to the Internet

This stack is split on purpose: a static frontend (Netlify/Vercel) talking to a persistent
backend (Railway/Render) that also holds the Socket.IO connection, plus a MySQL database.

### Step 1 — Database
Pick one:
- **Railway MySQL plugin** — add a MySQL service to your Railway project; note the host/port/user/password/database it gives you.
- **Hostinger MySQL** — create a database, enable remote MySQL access, and whitelist your backend's IP.
- **VPS** — install MySQL alongside the backend on the same machine (host = `localhost`).

Run `database/schema.sql` against whichever database you provision.

### Step 2 — Backend (Railway or Render)
1. Push this repo to GitHub.
2. Create a new Web Service pointing at the `backend/` folder.
   - Railway: it auto-detects Node via `railway.json`.
   - Render: it uses `render.yaml`, or set Build Command `npm install` and Start Command `node server.js` manually.
3. Set environment variables (see `backend/.env.example`):
   `NODE_ENV=production`, `PORT`, `CLIENT_URL` (your frontend URL, for CORS),
   `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `JWT_EXPIRES_IN`.
4. Deploy, then run the admin seed once (Railway/Render shell, or temporarily via a one-off command):
   `node utils/seedAdmin.js`
5. Confirm `https://your-backend-url/api/health` returns `{ "success": true }`.

**Note:** Socket.IO needs a persistent server process — this is why the backend goes on
Railway/Render (not serverless). Render's free tier sleeps after inactivity, which will delay
the first request/reconnect; Railway tends to behave better for always-on real-time chat.

### Step 3 — Frontend (Netlify or Vercel)
1. Edit `frontend/js/config.js` and replace `YOUR-BACKEND-URL` with your deployed backend's
   domain (both `API_BASE_URL` and `SOCKET_URL`).
2. Deploy the `frontend/` folder:
   - **Netlify**: drag-and-drop the folder, or connect the repo with publish directory `frontend`. `netlify.toml` is already included.
   - **Vercel**: import the repo, set root directory to `frontend`, framework preset "Other". `vercel.json` is already included.
3. Set your Netlify/Vercel URL as `CLIENT_URL` in the backend's environment variables (Step 2.3) and redeploy the backend so CORS allows it.

### Step 4 — File uploads on a redeployed/ephemeral filesystem
Railway/Render's filesystem is ephemeral on redeploy — uploaded files in `backend/uploads/`
can be lost when the service restarts or redeploys. For a small internal tool this is often
acceptable to start with; if you need durability, mount a persistent volume (Railway
supports volumes) or swap the storage layer to S3-compatible storage later.

---

## 3. Project Structure
```
backend/
  config/        MySQL pool
  controllers/   Route handlers (business logic)
  middleware/    Auth, file upload, error handling
  routes/        Express routers
  socket/        Socket.IO real-time chat + notifications
  utils/         ID generator, activity logger, notifier, admin seed script
  uploads/       RC, policy, DL, photos, videos, quotations, claims, notices, chat files
  app.js         Express app (middleware + routes)
  server.js      HTTP server + Socket.IO bootstrap
database/
  schema.sql     Full normalized MySQL schema
frontend/
  login/         Login page
  admin/         Dashboard, employees, notices, reports, activity logs
  sales/         Quotation + claim creation and tracking
  operations/    Quotation request management
  claim/         Claim management
  chat/          Real-time internal chat
  notice/        Notice board (non-admin roles)
  shared/        Global search results
  js/            Shared frontend logic (api, auth-guard, layout, notifications, ui-helpers)
  css/           Shared stylesheet (light/dark mode)
```

## 4. Security Notes
- Passwords are hashed with bcrypt (12 rounds); JWT auth on every protected route; role-based
  authorization middleware on every module.
- Helmet, CORS (locked to `CLIENT_URL`), and rate limiting (general + a stricter login limiter)
  are enabled in `app.js`.
- File uploads are validated by MIME type and size (`backend/middleware/upload.js`) — adjust
  `ALLOWED_MIME`/`MAX_FILE_SIZE_MB` as needed.
- Change `JWT_SECRET` and the seeded admin password before going live.
