# ClauseClock

*Never miss a business commitment.* Business contract obligation management for small and medium-sized businesses.

Built with React, TypeScript, Tailwind CSS, Express, MongoDB Atlas / Mongoose, Zod, and the Model Context Protocol (`@modelcontextprotocol/sdk`). **No AI models, LLMs, or AI APIs (and no Anthropic/OpenAI keys) are embedded in ClauseClock.** Customers use their own Claude subscription to interact with ClauseClock through the MCP server:

```text
External Claude Client  ──(Streamable HTTP /mcp)──▶  MCP Server (mcp-server/)
                                                            │
                                                x-mcp-secret (REST API)
                                                            ▼
Frontend UI (src/)      ──(REST /api/*)───────────▶  Express Backend (backend/)  ──▶  MongoDB Atlas
```

---

## Features

- **Overview Dashboard:** Live KPI cards (Total Obligations, Due This Month, Overdue, Upcoming Renewals), sorted open obligations table, status distribution bar, 90-day renewals list, and recent activity feed.
- **Obligations:** Create, inspect, edit, complete, delete, search, filter (status, priority, category), sort, and paginate commitments. `Overdue` is derived dynamically against the workspace timezone without ever overwriting `Completed`.
- **Contracts:** Full contract directory, detail view with linked obligations, renewal countdowns, and deletion protection when linked obligations still exist.
- **Calendar:** Month navigation, Today button, toggles for due dates, reminders, and renewals, and date-only calendar parsing that avoids UTC off-by-one shifts.
- **Activity Log:** Chronological audit trail clearly separating `Manual` actions from `Claude via MCP` actions.
- **Settings:** Workspace details (full IANA timezone selector), user profile, in-app alert preferences (connected to the header notification bell; automated email delivery is not enabled in this release), live MCP service status probe, and local-demo reset (disabled in API mode).

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router v6, Lucide React
- **Backend:** Node.js 22, Express, TypeScript, Mongoose (MongoDB Atlas), Zod
- **MCP Server:** `@modelcontextprotocol/sdk` (`McpServer`, `StreamableHTTPServerTransport`, OAuth 2.1 `mcpAuthRouter` + PKCE `S256`)

---

## Local Setup

### 1. Frontend (`clauseclock/`)

```bash
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
npm run dev            # http://localhost:5173
```

**Switching between Local Demo Mode and Live API Mode:**
- **Local Demo Mode:** Leave `VITE_API_BASE_URL` unset or empty in `.env` and restart `npm run dev`. Uses browser `localStorage` (`clauseclock:v1:*`) with seeded sample records (`source: "Manual"`).
- **Live API Mode:** Set `VITE_API_BASE_URL=http://localhost:5000` (and optionally `VITE_MCP_SERVER_URL=http://localhost:5001` for Settings MCP readiness checks) in `.env` and restart `npm run dev`.

### 2. Backend (`backend/`)

```bash
cd backend
npm install
cp .env.example .env   # Configure MONGODB_URI, FRONTEND_URL, MCP_INTERNAL_SECRET
npm run dev            # http://localhost:5000
```

**Controlled Demo Data Seeding (Development / Demo Only):**
The live backend never auto-seeds fake records into customer workspaces. To populate realistic fictional demo data into your non-production MongoDB database:

```bash
cd backend
npm run seed:demo -- --reset
```

### 3. MCP Server (`mcp-server/`)

```bash
cd mcp-server
npm install
cp .env.example .env   # Set BACKEND_URL=http://localhost:5000 and matching MCP_INTERNAL_SECRET
npm run dev            # http://localhost:5001/mcp
```

---

## Environment Variables

- **Frontend (`.env`):** `VITE_API_BASE_URL`, `VITE_MCP_SERVER_URL` *(optional)*
- **Backend (`backend/.env`):** `PORT`, `MONGODB_URI`, `FRONTEND_URL`, `MCP_INTERNAL_SECRET`, `NODE_ENV`
- **MCP Server (`mcp-server/.env`):** `PORT`, `BACKEND_URL`, `MCP_INTERNAL_SECRET`, `REQUEST_TIMEOUT_MS`, `ALLOWED_ORIGINS`, `NODE_ENV`, plus public auth in production (`MCP_PUBLIC_URL`, `MCP_OAUTH_PASSCODE`, `MCP_OAUTH_SIGNING_SECRET` for OAuth 2.1, and/or `MCP_CLIENT_TOKEN` for Bearer auth)

Never commit `.env` files or reuse `MCP_INTERNAL_SECRET` as a public client credential.

---

## Available MCP Tools (`/mcp`)

1. **`create_obligation`** — Create a contractual obligation linked to an existing contract (`source: "Claude via MCP"`).
2. **`list_obligations`** — List obligations with optional `status`, `priority`, `category`, `vendor`, and `contractId` filters.
3. **`get_obligation`** — Retrieve a single obligation by ID.
4. **`update_obligation`** — Merge supplied field updates onto an existing obligation while preserving unsupplied fields.
5. **`complete_obligation`** — Mark an obligation as `Completed`.
6. **`create_contract`** — Create a contract (`source: "Claude via MCP"`).
7. **`list_contracts`** — List contracts with optional `status` or `vendor` filters.

---

## Connecting Claude

- **Remote Streamable HTTP (Claude.ai Custom Connectors with OAuth 2.1):** Deploy `backend/` and `mcp-server/` over HTTPS using [DEPLOYMENT.md](DEPLOYMENT.md), register `https://<your-mcp-domain>/mcp`, and approve access with `MCP_OAUTH_PASSCODE`.
- **Local Claude Desktop (`mcp-remote`):**
  ```json
  {
    "mcpServers": {
      "clauseclock": {
        "command": "npx",
        "args": ["-y", "mcp-remote", "http://localhost:5001/mcp"]
      }
    }
  }
  ```
  *(If `MCP_CLIENT_TOKEN` is enabled, append `"--header", "Authorization: Bearer <MCP_CLIENT_TOKEN>"` to `args`.)*

---

## Testing & Verification Commands

```bash
# Frontend
npm run typecheck
npm run build
npm test

# Backend
cd backend
npm run typecheck
npm run build
npm test

# MCP Server
cd mcp-server
npm run typecheck
npm run build
npm test
```

---

## Production Deployment & Current Scope Limitations

- **Single-workspace architecture:** This release is a **single-workspace** deployment without end-user login or multi-tenant workspace isolation on the web UI/REST API. Do not expose it as a multi-tenant SaaS without adding user authentication and strict per-tenant scoping across every query.
- **In-app notifications only:** Notification preferences control the in-app header notification bell and lead times; automated email delivery (`emailDigest`) is stored as a preference only (no SMTP/email provider is integrated).

See [DEPLOYMENT.md](DEPLOYMENT.md), [vercel.json](vercel.json), and [render.yaml](render.yaml) for complete step-by-step deployment instructions for **Vercel**, **Render**, and **MongoDB Atlas**.
