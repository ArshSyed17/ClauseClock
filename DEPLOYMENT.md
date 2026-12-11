# ClauseClock Production Deployment Guide

This guide covers deploying ClauseClock across **MongoDB Atlas**, **Render** (Express backend + MCP server), and **Vercel** (React frontend).

> **Note:** Public cloud deployment and live external Claude client connectivity have not been executed from this local workspace; verify each health check and URL after deploying to your Render and Vercel accounts.

---

## 1. MongoDB Atlas Setup

1. Create or reuse your MongoDB Atlas cluster (`cluster0` or dedicated production cluster).
2. Under **Database Access**, create a dedicated database user with read/write access to the `clauseclock` database only.
3. Under **Network Access**, allow connections from your Render backend service's outbound IP addresses (or `0.0.0.0/0` only if using Atlas without static outbound IPs, paired with strong database credentials and TLS).
4. Copy the SRV connection string with the database name included:
   ```text
   mongodb+srv://<db_user>:<db_password>@<cluster-host>/clauseclock?retryWrites=true&w=majority
   ```
5. Never commit `MONGODB_URI` to Git or expose it to the frontend or MCP server.

---

## 2. Deploy Backend to Render (`clauseclock-backend`)

A Render Blueprint is provided in `render.yaml`, or you can configure the service manually in Render:

- **Root Directory:** `backend`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/health`

### Required Backend Environment Variables

| Variable | Example / Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables production error safety and strict env checks |
| `MONGODB_URI` | `mongodb+srv://...` | Atlas connection string |
| `FRONTEND_URL` | `https://your-app.vercel.app` | Comma-separated allowed CORS origins (trailing slashes stripped automatically) |
| `MCP_INTERNAL_SECRET` | `<32+ char random secret>` | Shared server-to-server secret for trusted `x-mcp-secret` attribution (`Claude via MCP`) |

*(Render sets `PORT` automatically at runtime; `backend/src/server.ts` binds `0.0.0.0:$PORT` and handles `SIGINT`/`SIGTERM` gracefully.)*

---

## 3. Deploy Frontend to Vercel (`clauseclock`)

`vercel.json` configures Vite builds, SPA rewrites for React Router routes, and security headers.

- **Framework Preset:** Vite
- **Root Directory:** `.` (repository root)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

### Required Frontend Environment Variable

| Variable | Example / Value | Notes |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `https://clauseclock-backend.onrender.com` | **Must be set before building** so Vite embeds the deployed Render backend URL |

After Vercel deploys, copy your production Vercel URL (`https://your-app.vercel.app`) into `FRONTEND_URL` on the Render backend service (redeploy/restart backend if updated).

---

## 4. Deploy MCP Server to Render (`clauseclock-mcp-server`)

Configure a second Render Web Service (or deploy via `render.yaml`):

- **Root Directory:** `mcp-server`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/health`

### Required MCP Server Environment Variables

| Variable | Example / Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enforces public client authentication and strict CORS |
| `BACKEND_URL` | `https://clauseclock-backend.onrender.com` | Points to the deployed Render backend URL |
| `MCP_INTERNAL_SECRET` | `<same secret as backend>` | Sent via `x-mcp-secret` to backend; **must not** match any public client token |
| `REQUEST_TIMEOUT_MS` | `10000` | Backend HTTP timeout in ms |
| `ALLOWED_ORIGINS` | `https://claude.ai` | Optional comma-separated browser origins allowed by CORS |

### Public MCP Client Authentication (Required in Production)

In `NODE_ENV=production`, `mcp-server` refuses to start unless public client auth is configured. Two compatible modes are built in, and **both keep public client credentials completely separate from `MCP_INTERNAL_SECRET`**:

#### Option A — OAuth 2.1 with PKCE (Recommended for Claude.ai / Remote MCP Clients)
Set all three variables on `clauseclock-mcp-server`:

| Variable | Example / Value |
| --- | --- |
| `MCP_PUBLIC_URL` | `https://clauseclock-mcp.onrender.com` |
| `MCP_OAUTH_PASSCODE` | `<strong admin approval passcode, min 12 chars>` |
| `MCP_OAUTH_SIGNING_SECRET` | `<strong random HMAC signing secret, min 32 chars>` |

This mounts standard OAuth 2.1 discovery (`/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource/mcp`), Dynamic Client Registration (`/register`), PKCE authorization (`/authorize` + `/oauth/approve`), token exchange/refresh (`/token`), revocation (`/revoke`), and protects `/mcp` with `requireBearerAuth`.

#### Option B — Static Bearer Token (Compatible Alternative for `mcp-remote` / CLI Clients)
Set `MCP_CLIENT_TOKEN` (`min 24 chars`, distinct from `MCP_INTERNAL_SECRET`). You may also combine `MCP_CLIENT_TOKEN` with Option A if you want both OAuth 2.1 and static Bearer clients supported.

---

## 5. Connecting Claude After Deployment

### Claude.ai Custom Connectors (OAuth 2.1)
1. Add MCP server URL: `https://<your-mcp-service>.onrender.com/mcp`
2. Complete the OAuth consent prompt by entering `MCP_OAUTH_PASSCODE`.

### Claude Desktop (`mcp-remote` with Bearer Token)
```json
{
  "mcpServers": {
    "clauseclock": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://<your-mcp-service>.onrender.com/mcp",
        "--header",
        "Authorization: Bearer <MCP_CLIENT_TOKEN>"
      ]
    }
  }
}
```

---

## 6. Post-Deployment Verification Checklist

1. **Backend Health:** `GET https://<backend>.onrender.com/health` returns `200` with `"database": "connected"`.
2. **MCP Health:** `GET https://<mcp>.onrender.com/health` returns `200` with `"backend": "reachable"`, `"backendDatabase": "connected"`, and `"authMode": "oauth2.1"` (or `"bearer"`).
3. **Auth Enforcement:** Unauthenticated `POST https://<mcp>.onrender.com/mcp` returns `401 Unauthorized` (and `403` on backend if someone submits `source: "Claude via MCP"` without `x-mcp-secret`).
4. **Frontend Integration:** Open `https://<your-app>.vercel.app`, verify network requests target `https://<backend>.onrender.com/api/*`, create/edit/complete a record, and confirm persistence in MongoDB Atlas.
5. **Secret Hygiene:** Confirm `.env` files are untracked by Git and no secrets appear in browser bundles (`dist/`) or error responses.
