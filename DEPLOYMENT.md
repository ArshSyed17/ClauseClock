# ClauseClock Production Deployment Guide

This guide covers deploying ClauseClock across **MongoDB Atlas**, **Render** (Express backend + MCP server), and **Vercel** (React frontend).

> **Status Note:** Public cloud deployment and live external Claude client connectivity have not been executed from this local workspace; verify each health check and URL after deploying to your Render and Vercel accounts.
>
> **Scope Note:** ClauseClock is currently a **single-workspace** application without user accounts or multi-tenant workspace isolation on the REST API/frontend. Before multi-customer SaaS usage, add user authentication and tenant isolation on every endpoint and database query. Also note that notification toggles drive in-app alerts only (automated email delivery is not configured).

---

## 1. Local Demo Mode vs. Production Mode

| Mode | Configuration | Data Storage | Demo Seeding |
| --- | --- | --- | --- |
| **Local Demo Mode** | `VITE_API_BASE_URL` unset/empty | Browser `localStorage` (`clauseclock:v1:*`) | Auto-seeded in browser; reset via **Settings → Reset demo data** |
| **Live API / Production Mode** | `VITE_API_BASE_URL` set to backend URL | MongoDB Atlas via Express API | Empty by default; populate explicitly via CLI (`npm run seed:demo`) in non-production environments |

---

## 2. MongoDB Atlas Setup

1. Create or reuse your MongoDB Atlas cluster.
2. Under **Database Access**, create a dedicated database user with read/write access to the `clauseclock` database only.
3. Under **Network Access**, allow outbound IPs from your Render backend service (see Render's **Connect → Outbound IP Addresses** for your region, or `0.0.0.0/0` only with strong credentials and TLS if static egress IPs are not used).
4. Copy the SRV connection string with the database name:
   ```text
   mongodb+srv://<db_user>:<db_password>@<cluster-host>/clauseclock?retryWrites=true&w=majority
   ```
5. Never commit `MONGODB_URI` to Git or expose it to the frontend or MCP server.

---

## 3. Deploy Backend to Render (`clauseclock-backend`)

A Render Blueprint is provided in [render.yaml](render.yaml), or you can configure the service manually:

- **Root Directory:** `backend`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/health`

### Required Backend Environment Variables

| Variable | Example / Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production error safety and requires `MCP_INTERNAL_SECRET` |
| `MONGODB_URI` | `mongodb+srv://...` | MongoDB Atlas SRV connection string |
| `FRONTEND_URL` | `https://your-app.vercel.app` | Comma-separated allowed CORS origins (trailing slashes stripped automatically) |
| `MCP_INTERNAL_SECRET` | `<32+ char random secret>` | Shared server-to-server secret for trusted `x-mcp-secret` attribution (`Claude via MCP`) |

*(Render injects `PORT` dynamically at runtime; `backend/src/server.ts` binds `0.0.0.0:$PORT` and handles `SIGINT`/`SIGTERM` gracefully.)*

---

## 4. Deploy MCP Server to Render (`clauseclock-mcp-server`)

Configure a second Render Web Service (included in [render.yaml](render.yaml)):

- **Root Directory:** `mcp-server`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/health`

### Required MCP Server Environment Variables

| Variable | Example / Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Requires public client auth, strict CORS, and `https://` for `MCP_PUBLIC_URL` |
| `BACKEND_URL` | `https://clauseclock-backend.onrender.com` | Deployed Render backend URL |
| `MCP_INTERNAL_SECRET` | `<same secret as backend>` | Sent via `x-mcp-secret`; **must differ** from all public client secrets |
| `REQUEST_TIMEOUT_MS` | `10000` | Backend HTTP timeout in ms |
| `ALLOWED_ORIGINS` | `https://your-app.vercel.app,https://claude.ai` | Browser origins permitted by CORS (include your Vercel origin if using the Settings MCP status check) |

### Public MCP Client Authentication (Required in Production)

In `NODE_ENV=production`, `mcp-server` refuses to start unless public client authentication is configured.

#### Option A — OAuth 2.1 with PKCE (Recommended for Claude.ai / Remote MCP Clients)
Set all three variables on `clauseclock-mcp-server`:

| Variable | Example / Value |
| --- | --- |
| `MCP_PUBLIC_URL` | `https://clauseclock-mcp.onrender.com` *(must use `https://` in production)* |
| `MCP_OAUTH_PASSCODE` | `<strong admin approval passcode, min 12 chars>` |
| `MCP_OAUTH_SIGNING_SECRET` | `<strong random HMAC signing secret, min 32 chars>` |

- Mounts OAuth 2.1 discovery (`/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource/mcp`), Dynamic Client Registration (`/register` restricted to `https://` or loopback redirect URIs), PKCE `S256` authorization (`/authorize` + rate-limited `/oauth/approve`), rotating single-use refresh tokens (`/token`), revocation (`/revoke`), and `requireBearerAuth` with audience validation on `/mcp`.
- **Single-instance note:** Dynamic client registrations (`clientsStore`) and revoked token JTIs are stored in process memory on Render; run a single instance for OAuth 2.1 or use `MCP_CLIENT_TOKEN` for stateless multi-instance auth.

#### Option B — Static Bearer Token (Compatible Alternative for `mcp-remote` / CLI)
Set `MCP_CLIENT_TOKEN` (`min 24 chars`, distinct from `MCP_INTERNAL_SECRET`). You may also combine `MCP_CLIENT_TOKEN` with Option A.

---

## 5. Deploy Frontend to Vercel (`clauseclock`)

[vercel.json](vercel.json) configures Vite builds, React Router SPA rewrites, and security headers.

- **Framework Preset:** Vite
- **Root Directory:** `.` (repository root)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

### Frontend Environment Variables

| Variable | Example / Value | Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `https://clauseclock-backend.onrender.com` | **Must be set before building** so Vite embeds the deployed Render backend URL |
| `VITE_MCP_SERVER_URL` | `https://clauseclock-mcp.onrender.com` | Optional: lets **Settings → Claude integration (MCP)** probe `/health` and display your `/mcp` endpoint (make sure `ALLOWED_ORIGINS` on the MCP server includes your Vercel origin) |

After Vercel deploys, update `FRONTEND_URL` on Render (`clauseclock-backend`) and `ALLOWED_ORIGINS` on Render (`clauseclock-mcp-server`) with your production Vercel URL.

---

## 6. Post-Deployment Verification Checklist

1. **Backend Health:** `GET https://<backend>.onrender.com/health` returns `200` with `"database": "connected"`.
2. **MCP Health:** `GET https://<mcp>.onrender.com/health` returns `200` with `"backend": "reachable"`, `"backendDatabase": "connected"`, and `"authMode": "oauth2.1"` (or `"bearer"`).
3. **Auth Enforcement:** Unauthenticated `POST https://<mcp>.onrender.com/mcp` returns `401 Unauthorized`; unauthenticated `POST https://<backend>.onrender.com/api/contracts` with `source: "Claude via MCP"` returns `403 Forbidden`.
4. **Frontend Integration:** Open `https://<your-app>.vercel.app`, confirm no `localhost` API requests in DevTools, verify Settings shows MCP status as **Configured**, and test creating/editing/completing a contract & obligation.
5. **Claude Client Integration:** Connect Claude via `https://<mcp>.onrender.com/mcp`, execute a tool call, and verify the record and `"Created via Claude"` activity entry appear immediately in the frontend.
