# ClauseClock

*Never miss a business commitment.* Contract obligation management for small and medium-sized businesses.

Built with React, TypeScript, Tailwind CSS, Express, MongoDB/Mongoose, Zod, and the Model Context Protocol (`@modelcontextprotocol/sdk`). **No AI models or AI APIs (and no Anthropic API keys) are embedded in ClauseClock**—an external Claude client performs reasoning and invokes ClauseClock tools over MCP.

---

## Application Architecture

```text
ClauseClock/
  src/             React + TypeScript + Tailwind frontend (Vite)
  backend/         Node.js + Express + TypeScript + Mongoose + Zod REST API (port 5000)
  mcp-server/      Node.js + Express + TypeScript MCP server over Streamable HTTP (port 5001)
```

### Data & MCP Flow

1. **Frontend (`src/`)** talks to the Express backend via `VITE_API_BASE_URL` (or falls back to `localStorage` demo mode when unset).
2. **Backend (`backend/`)** persists `Obligation`, `Contract`, `Activity`, and `Settings` documents in MongoDB Atlas, derives `Overdue` status dynamically, and validates all payloads with Zod.
3. **MCP Server (`mcp-server/`)** exposes a Streamable HTTP MCP endpoint at `POST /mcp`. It never connects directly to MongoDB; every tool calls the Express REST API (`BACKEND_URL`) with a shared `x-mcp-secret` header (`MCP_INTERNAL_SECRET`).
4. **Source Attribution:** Normal frontend requests are always attributed as `Manual` (spoofing `"Claude via MCP"` without `MCP_INTERNAL_SECRET` is rejected with `403`). Authenticated MCP tool requests are attributed as `Claude via MCP` (`actor: "Claude"`) in both records and the activity log.

---

## Frontend Setup & Modes

```bash
npm install
npm run dev      # http://localhost:5173
npm run typecheck
npm run build
```

### Switching Between Local Demo Mode and API Mode

- **API Mode:** Create `.env` from `.env.example` with `VITE_API_BASE_URL=http://localhost:5000` and restart `npm run dev`.
- **Local Demo Mode:** Leave `VITE_API_BASE_URL` unset or empty and restart `npm run dev`. Seeded demo records use `source: "Manual"`.

---

## Backend Setup (`backend/`)

```bash
cd backend
npm install
npm run dev      # http://localhost:5000 (tsx watch)
npm run typecheck
npm run build    # Compiles TypeScript to backend/dist/
npm start        # Runs compiled production server
npm test         # Runs API & MongoDB integration tests
```

### Backend Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
FRONTEND_URL=http://localhost:5173
MCP_INTERNAL_SECRET=replace_with_a_strong_shared_secret
NODE_ENV=development
```

- `MCP_INTERNAL_SECRET` must match the value in `mcp-server/.env` (minimum 16 characters). Never commit `.env` files or hardcode secrets.

### Backend API Endpoints

- `GET /health`
- `GET /api/obligations`, `GET /api/obligations/:id`, `POST /api/obligations`, `PUT /api/obligations/:id`, `PATCH /api/obligations/:id/complete`, `DELETE /api/obligations/:id`
- `GET /api/contracts`, `GET /api/contracts/:id`, `POST /api/contracts`, `PUT /api/contracts/:id`, `DELETE /api/contracts/:id`
- `GET /api/activity`
- `GET /api/settings`, `PUT /api/settings`

---

## MCP Server Setup (`mcp-server/`)

### Installation

```bash
cd mcp-server
npm install
```

### MCP Environment Variables (`mcp-server/.env`)

Copy `mcp-server/.env.example` to `mcp-server/.env`:

```env
PORT=5001
BACKEND_URL=http://localhost:5000
MCP_INTERNAL_SECRET=replace_with_a_strong_shared_secret
REQUEST_TIMEOUT_MS=10000
NODE_ENV=development
```

- `PORT`: Port for the MCP HTTP server (default `5001`).
- `BACKEND_URL`: Base URL of the ClauseClock Express backend (default `http://localhost:5000`).
- `MCP_INTERNAL_SECRET`: Shared internal secret sent in `x-mcp-secret` when calling the backend API (must match `backend/.env`).
- `REQUEST_TIMEOUT_MS`: Per-request timeout when calling the backend (default `10000`).

### Local Startup Commands

Start the backend first, then start the MCP server:

```bash
# Terminal 1 — Express + MongoDB backend
cd backend
npm run dev

# Terminal 2 — MCP server
cd mcp-server
npm run dev
```

Production build & run:

```bash
cd mcp-server
npm run typecheck
npm run build
npm start
npm test
```

### MCP Endpoint & Transport

- **Transport:** Streamable HTTP (`@modelcontextprotocol/sdk` `StreamableHTTPServerTransport`, stateless JSON-RPC/SSE)
- **MCP Endpoint:** `http://localhost:5001/mcp` (`POST /mcp`)
- **Health Endpoint:** `http://localhost:5001/health` (`GET /health`)

---

## Implemented MCP Tools

1. **`create_obligation`** — Create a contractual obligation linked to an existing contract (`title` and `dueDate` required, plus `contractId`, optional `description`, `vendor`, `category`, `reminderDate`, `priority`, `status`, `assignee`). Sets `source: "Claude via MCP"`.
2. **`list_obligations`** — Retrieve obligations with optional filters (`status`, `priority`, `category`, `vendor`, `contractId`).
3. **`get_obligation`** — Retrieve a single obligation by MongoDB ObjectId (`id`).
4. **`update_obligation`** — Update specific fields on an obligation (`id` + any editable fields), fetching the existing record first and preserving all unsupplied fields.
5. **`complete_obligation`** — Mark an obligation as `Completed` by `id`.
6. **`create_contract`** — Create a new contract (`name`, `vendor`, `reference`, `startDate`, `endDate`, `renewalDate`, `value`, `currency`, `status`, `notes`). Sets `source: "Claude via MCP"`.
7. **`list_contracts`** — Retrieve contracts with optional `status` or `vendor` filters.

---

## Connecting an External Claude Client

> **Note:** End-to-end tool execution has been verified locally using the official `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport` test client against the running Express + MongoDB backend. A live connection from Claude Desktop or Claude.ai has not been exercised until you expose/register the endpoint in your Claude client.

### Option A: Remote HTTPS Endpoint (Claude.ai Custom Connectors / Claude Desktop Remote MCP)

1. Follow [DEPLOYMENT.md](DEPLOYMENT.md) to deploy the frontend to Vercel and the backend + MCP server to Render (or tunnel `http://localhost:5001` via HTTPS for testing).
2. Configure `BACKEND_URL`, `MCP_INTERNAL_SECRET`, and public client auth (`MCP_PUBLIC_URL` + `MCP_OAUTH_PASSCODE` + `MCP_OAUTH_SIGNING_SECRET` for **OAuth 2.1**, or `MCP_CLIENT_TOKEN` for **Bearer token auth**). In `NODE_ENV=production`, `mcp-server` requires public client auth and refuses to start without it.
3. In Claude's MCP/Connectors settings, add the remote Streamable HTTP MCP URL:
   ```text
   https://<your-mcp-domain>/mcp
   ```

### Option B: Local Claude Desktop Bridge (`mcp-remote`)

If your Claude Desktop setup connects to Streamable HTTP servers over `mcp-remote`, add to `claude_desktop_config.json` while `backend` and `mcp-server` are running locally (include `--header "Authorization: Bearer <MCP_CLIENT_TOKEN>"` when `MCP_CLIENT_TOKEN` is set):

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

---

## Production Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the complete Vercel + Render + MongoDB Atlas deployment guide, `vercel.json` / `render.yaml` configuration, environment variables, and verification checklist.

### Example Claude Prompts

- *"List all contracts in ClauseClock and show which ones are expiring soon."*
- *"Create an obligation under our Northwind Cloud contract to submit the Q4 SLA report by 2026-12-28 with High priority."*
- *"Update obligation `<id>` to Critical priority and move its due date to 2026-12-30."*
- *"Mark obligation `<id>` as completed."*
