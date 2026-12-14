# WorkSpace Pro

A full-stack team workspace SaaS: workspaces, role-based teams, Kanban boards with drag-and-drop, comments and attachments, real-time chat and notifications, analytics, Razorpay subscriptions, and a separate admin panel.

| Layer | Stack |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router 7, Axios, Recharts, Socket.IO client, dnd-kit |
| Backend | Node.js 20+, Express 5, Prisma 7 (pg driver adapter), PostgreSQL, JWT, Socket.IO, Zod |
| Payments | Razorpay Subscriptions (test mode), server-side signature verification, idempotent webhooks |
| Tests | Jest + Supertest + socket.io-client (backend, 58 tests), Vitest + Testing Library (frontend, 18 tests) |

```
workspace-pro/
├── backend/
│   ├── prisma/            schema.prisma, migrations/, seed.js
│   ├── prisma.config.js   Prisma 7 config (schema, migrations, DATABASE_URL)
│   ├── src/
│   │   ├── config/        env validation, Prisma client, plan catalogue
│   │   ├── middleware/    auth, workspace RBAC, validation, rate limits, uploads, errors
│   │   ├── validators/    Zod schemas
│   │   ├── services/      business logic (auth, workspaces, tasks, billing, analytics, admin…)
│   │   ├── controllers/   thin HTTP handlers
│   │   ├── routes/        Express routers
│   │   ├── sockets/       authenticated Socket.IO server
│   │   ├── app.js         Express app (helmet, CORS, raw-body webhook route, rate limiting)
│   │   └── server.js
│   ├── scripts/           sync-razorpay-plans.js
│   └── tests/             auth, workspace permissions, tasks/uploads, billing/webhooks, admin, sockets
├── frontend/
│   ├── src/
│   │   ├── components/    UI kit (ui/), layout, charts, plan grid, task row
│   │   ├── context/       auth, theme, toasts, sockets, workspaces
│   │   ├── lib/           api client (token refresh), formatters, Razorpay checkout loader
│   │   └── pages/         public, auth, app (dashboard, workspace tabs, board, billing…), admin
│   ├── tests/
│   └── vercel.json        SPA routing + /api rewrite to Render
├── docs/API.md
└── render.yaml            Render blueprint (API + Postgres + upload disk)
```

---

## 1. Local setup

**Prerequisites:** Node.js 20.19+ (22 LTS recommended), PostgreSQL 14+.

```bash
# 1. Database
createdb workspace_pro
createdb workspace_pro_test        # used only by the backend test suite

# 2. Backend
cd backend
cp .env.example .env               # then set JWT_ACCESS_SECRET (see section 2)
npm install
npx prisma migrate deploy          # creates all tables
npm run seed                       # plans, demo admin, demo team (prints credentials)
npm run dev                        # http://localhost:5000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

The Vite dev server proxies `/api` and `/socket.io` to the backend, so the refresh-token cookie is first-party in development.

Without SMTP settings, verification, password-reset and invitation emails are **printed to the backend console** with their links, so every flow works locally.

### Demo credentials (created by `npm run seed`)

| Role | Email | Password |
|---|---|---|
| Platform admin | `admin@workspacepro.dev` | `Admin@12345` |
| Workspace owner (Pro plan) | `priya@workspacepro.dev` | `Demo@12345` |
| Team members | `arjun@`, `kavya@`, `rahul@`, `sneha@`, `vikram@`, `ananya@`, `rohan@workspacepro.dev` | `Demo@12345` |

Change them with `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` before seeding. **Change or remove the admin account before going live.**

The seed creates the "Acme Product Studio" workspace (4 projects, 29 tasks, comments, chat, activity) and gives Priya a Pro subscription marked as admin-granted (it isn't linked to Razorpay). Revenue figures start at ₹0 and grow with real test payments. To pre-fill the admin revenue charts, run `SEED_SAMPLE_BILLING=true npm run seed` on a fresh database. Those payments use IDs prefixed `pay_seed_` so they are easy to identify.

The seed is idempotent: re-running it keeps existing data and admin edits to plans.

---

## 2. Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | ✅ | ≥32 random characters. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_ACCESS_EXPIRES_IN` | | Access-token lifetime (default `15m`) |
| `REFRESH_TOKEN_TTL_DAYS` | | Refresh-session lifetime (default `30`) |
| `CLIENT_URL` | ✅ prod | Frontend URL, used in email links |
| `CORS_ORIGINS` | ✅ prod | Comma-separated allowed origins (usually = `CLIENT_URL`) |
| `COOKIE_SECURE` | | `true` in production (HTTPS) |
| `COOKIE_SAMESITE` | | `lax` (recommended with the Vercel rewrite); `none` only if the browser calls the API cross-site |
| `TRUST_PROXY` | | Proxy hops for real client IPs: `1` for Render alone, **`2` behind the Vercel `/api` rewrite** |
| `PORT` | | Default `5000` (Render sets it) |
| `GOOGLE_CLIENT_ID` | | OAuth Web client ID. Empty hides "Continue with Google" |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | | Outgoing email. Empty `SMTP_HOST` logs emails to the console |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | | Razorpay API keys (`rzp_test_…` in test mode). Empty disables checkout |
| `RAZORPAY_WEBHOOK_SECRET` | | Secret you set on the Razorpay webhook. Empty rejects all webhooks |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | | Attachment storage path (default `uploads`) and per-file limit (default 10) |
| `RATE_LIMIT_WINDOW_MIN`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | | Per-IP limits (default 500 API / 30 auth requests per 15 min) |
| `COMPANY_NAME`, `COMPANY_ADDRESS`, `COMPANY_GSTIN` | | Printed on invoice PDFs |
| `SEED_*` | | Seed credentials and `SEED_SAMPLE_BILLING` |

Secret keys are read only on the server. The frontend receives only the public Razorpay key ID and Google client ID, via `GET /api/config`.

### Frontend (`frontend/.env`)

| Variable | Description |
|---|---|
| `VITE_API_URL` | Default `/api`. Keep it with the Vercel rewrite; set a full URL only for cross-site API calls |
| `VITE_SOCKET_URL` | Socket.IO server. Empty in development; in production, the Render URL (Vercel rewrites can't proxy WebSockets) |

---

## 3. Razorpay (test mode)

1. Create a Razorpay account and switch the dashboard to **Test Mode**. Under *Account & Settings → API Keys*, generate test keys and set `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`.
2. Create the Razorpay plans for Pro and Enterprise (monthly and yearly):
   ```bash
   cd backend && npm run razorpay:sync
   ```
   (or *Admin panel → Pricing plans → Sync with Razorpay*). Razorpay plans are immutable, so after you change a price in the admin panel, sync again. Existing subscribers keep their old price.
3. Add a webhook under *Account & Settings → Webhooks*:
   - URL: `https://<your-backend>/api/webhooks/razorpay`
   - Secret: any strong string → `RAZORPAY_WEBHOOK_SECRET`
   - Events: `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `subscription.updated`, `payment.failed`
   - For local testing, expose port 5000 with a tunnel (e.g. `ngrok http 5000`).
4. Pay with Razorpay's test cards or the test UPI ID `success@razorpay`.

**How payments are trusted:**

- Checkout returns `razorpay_payment_id`, `razorpay_subscription_id` and `razorpay_signature`. The server recomputes `HMAC_SHA256(payment_id|subscription_id, key_secret)` with a constant-time compare.
- It then **re-fetches the payment and subscription from Razorpay** before granting the plan. A forged success from the browser grants nothing.
- Webhooks are verified with `HMAC_SHA256(raw body, webhook_secret)` over the exact raw bytes.
- Every event is stored in `WebhookEvent` keyed by `x-razorpay-event-id`. Duplicates return 200 without re-processing.
- Payments are unique by Razorpay payment ID and invoices by transaction, so a renewal can never be recorded twice.
- A handler error returns 5xx so Razorpay retries.

**Lifecycle:**

| Action | Behaviour |
|---|---|
| Upgrade | New checkout. On verified payment the old subscription is cancelled at Razorpay. No proration |
| Downgrade | Scheduled at cycle end through Razorpay's subscription update API. UPI AutoPay mandates don't support plan changes; the user is told to cancel and re-subscribe |
| Cancel | At period end (keeps access) or immediately |
| Renewal | `subscription.charged` webhook → payment and PDF invoice recorded, period extended |
| Failed renewal | `subscription.pending` keeps access (grace period) and notifies the user by in-app message and email. `subscription.halted` drops the account to Free |
| Plan limits | Workspaces, projects per workspace, seats (members + pending invites), storage, advanced analytics and chat are all enforced server-side, using the workspace owner's plan |

---

## 4. Google OAuth

1. In Google Cloud Console, create an **OAuth 2.0 Client ID** of type *Web application*.
2. Add your frontend origins (`http://localhost:5173` and your Vercel URL) to **Authorized JavaScript origins**. No redirect URI is needed.
3. Set `GOOGLE_CLIENT_ID` on the backend. The button uses Google Identity Services. The ID token is verified on the server (audience-checked) and linked to an existing account with the same verified email.

---

## 5. Tests

```bash
# Backend: needs PostgreSQL with the test database migrated
cd backend
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/workspace_pro_test npx prisma migrate deploy
npm test               # override the DB with TEST_DATABASE_URL if needed

# Frontend
cd frontend && npm test
```

| Suite | What it covers |
|---|---|
| `auth.test.js` | Signup hashing, httpOnly refresh cookie, generic login errors, verification tokens (single use), forgot/reset password (signs out all sessions), refresh rotation + replay detection, logout, blocked users, Google login and account linking, profile/password change |
| `workspace.test.js` | Non-members get 404s, role hierarchy (viewer/member/admin/owner), member management rules, leaving, activity history, invitation accept/reject/permissions/unverified users, Free plan limits, upgrade/halt fallback, analytics and chat plan gating |
| `tasks.test.js` | Task creation and assignment notifications, non-member assignees rejected, drag-and-drop ordering across columns, position rebalancing after 60 moves, comments, uploads (type allow-list, magic-number spoof detection, storage quota, member-only downloads) |
| `billing.test.js` | Checkout, forged signature rejected, failed payment rejected, cross-user verify blocked, activation with payment + invoice + PDF, upgrade cancels old sub, downgrade scheduled, cancellations, webhook signature rejection, duplicate-event idempotency, pending → halted → recovered lifecycle |
| `admin.test.js` | Every admin endpoint 401/403 for non-admins, user search/filters, block/unblock, DB-backed platform analytics, plan editing, CSV reports with formula-injection protection |
| `socket.test.js` | Unauthenticated sockets refused, non-members can't join rooms or chat, live chat broadcast, real-time assignment notification, removed members evicted from rooms |
| Frontend | Formatters, UI primitives (progress rail a11y, loading buttons, dialogs), plan grid, route guards, login/signup forms |

The full browser flow was also exercised end to end against a running stack: signup, email-link verification, Free limits, project/task creation, drag-and-drop persistence, comments, uploads, live invitation, live chat between two users, and admin block.

---

## 6. Deployment

### Backend on Render

**Blueprint:** push the repo, then *New → Blueprint* in Render and select it. `render.yaml` creates the web service, a PostgreSQL database and a 1 GB disk for uploads. Fill in the secrets marked `sync: false`.

**Manual setup:**

- Root directory: `backend`
- Build command: `npm ci && npx prisma generate && npx prisma migrate deploy`
- Start command: `npm start`
- Health check: `/api/health`
- Environment: as in section 2, with `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=2`.
- Seed once from the Render Shell: `npm run seed`, then `npm run razorpay:sync`.

> Attachments are stored on disk. Render's filesystem is ephemeral without a persistent disk, which needs a paid instance and is configured in `render.yaml`. For larger deployments, swap the multer disk storage in `src/middleware/upload.js` for S3 or Cloudinary.

### Frontend on Vercel

1. Import the repo, set **Root Directory** to `frontend`. Framework preset: Vite; build `npm run build`, output `dist`.
2. In `frontend/vercel.json`, replace `YOUR-BACKEND.onrender.com` with your Render host. This rewrites `/api/*` to the backend, so the refresh-token cookie stays first-party, which matters because browsers increasingly block third-party cookies.
3. Environment: `VITE_API_URL=/api`, `VITE_SOCKET_URL=https://your-backend.onrender.com`.
4. On the backend, set `CLIENT_URL` and `CORS_ORIGINS` to the Vercel URL.

### PostgreSQL elsewhere

Any managed Postgres works (Neon, Supabase, Railway, RDS). Use the pooled connection string for `DATABASE_URL` and run `npx prisma migrate deploy` on each release.

### Production checklist

- Strong `JWT_ACCESS_SECRET`; real SMTP; HTTPS everywhere.
- Change the seeded admin password; don't run `SEED_SAMPLE_BILLING` in production.
- Switch Razorpay to live keys, re-run the plan sync and create a live-mode webhook.
- For multiple backend instances, add the Socket.IO Redis adapter and a shared rate-limit store.

---

## 7. Security summary

- Passwords: bcrypt (12 rounds), never stored in plain text. Login errors don't reveal whether an account exists, and unknown emails still run a bcrypt comparison so response timing doesn't either.
- Tokens: short-lived JWT access tokens, held in memory only. Refresh tokens are random 384-bit values, stored hashed, sent as httpOnly cookies scoped to `/api/auth`, rotated on every use, and a replayed token revokes all of the user's sessions.
- Authorization: global roles (`USER`/`ADMIN`) and workspace roles (`OWNER`/`ADMIN`/`MEMBER`/`VIEWER`) are checked on every request and socket event. Blocks take effect immediately.
- Validation: Zod on every body, query and parameter. Prisma parameterises all queries, including the raw analytics SQL.
- Headers and limits: Helmet headers, a CORS allow-list, per-IP rate limits (stricter on auth), and 1 MB JSON bodies.
- Uploads: extension + MIME allow-list, magic-number checks, random storage names, path-traversal guard, member-only downloads with `Content-Disposition: attachment` and a sandbox CSP.
- Payments and data: payment and webhook signatures verified server-side, idempotent processing, CSV export neutralises spreadsheet formulas, and secrets live only in environment variables.

---

## 8. Notes and limits

- **Migration SQL:** `prisma/migrations/20261214000000_init/migration.sql` was generated from `schema.prisma` in a sandbox that couldn't download Prisma's schema-engine binary. It was verified by applying it to PostgreSQL 16 and running the full test suite and seed against it. On your machine, `npx prisma migrate dev` against a fresh database should report the schema as in sync; if it proposes a diff, accept it as a follow-up migration.
- The Razorpay Checkout modal itself loads from Razorpay's CDN and was not driven in this sandbox. Server-side checkout, verification, plan changes and webhooks are covered by automated tests with the Razorpay API mocked. Test it with your Razorpay test keys before going live.
- Plan upgrades don't prorate. A downgrade below current usage blocks new creation but keeps existing data.
