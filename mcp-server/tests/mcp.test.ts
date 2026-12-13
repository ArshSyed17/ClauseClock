import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import dotenv from 'dotenv';
import { createMcpApp, type McpAuthConfig } from '../src/app.js';
import { ClauseClockBackendClient } from '../src/services/backendClient.js';

dotenv.config();

const EXPECTED_TOOLS = [
  'complete_obligation',
  'create_contract',
  'create_obligation',
  'get_obligation',
  'list_contracts',
  'list_obligations',
  'update_obligation',
];

function parseToolJson<T>(res: { content: Array<{ type: string; text?: string }>; isError?: boolean }): T {
  const text = res.content.find((c) => c.type === 'text')?.text ?? '';
  return JSON.parse(text) as T;
}

async function withMcpHttpServer(
  backendUrl: string,
  mcpSecret: string,
  fn: (mcpBaseUrl: string) => Promise<void>,
  authConfig?: McpAuthConfig,
): Promise<void> {
  const client = new ClauseClockBackendClient({
    backendUrl,
    mcpSecret,
    timeoutMs: 8000,
  });
  const app = createMcpApp({ backendClient: client, authConfig });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

async function withMcpClient<T>(
  mcpUrl: string,
  fn: (client: Client) => Promise<T>,
  bearerToken?: string,
): Promise<T> {
  const transport = new StreamableHTTPClientTransport(
    new URL(mcpUrl),
    bearerToken
      ? {
          requestInit: {
            headers: {
              Authorization: `Bearer ${bearerToken}`,
            },
          },
        }
      : undefined,
  );
  const client = new Client({ name: 'clauseclock-test-client', version: '0.1.0' });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await transport.close();
  }
}

test('MCP server handles unavailable backend safely without exposing secrets', async () => {
  const fakeSecret = 'super-secret-value-never-leak-this';
  await withMcpHttpServer('http://127.0.0.1:59999', fakeSecret, async (mcpBaseUrl) => {
    const healthRes = await fetch(`${mcpBaseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; backend: string; endpoint: string };
    assert.equal(health.status, 'ok');
    assert.equal(health.backend, 'unreachable');
    assert.equal(health.endpoint, '/mcp');

    const getMcpRes = await fetch(`${mcpBaseUrl}/mcp`);
    assert.equal(getMcpRes.status, 405);

    await withMcpClient(`${mcpBaseUrl}/mcp`, async (client) => {
      const listed = await client.listTools();
      const toolNames = listed.tools.map((t) => t.name).sort();
      assert.deepEqual(toolNames, EXPECTED_TOOLS);

      const badIdResult = (await client.callTool({
        name: 'get_obligation',
        arguments: { id: 'not-a-valid-id' },
      })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
      assert.equal(badIdResult.isError, true);

      const unreachableResult = (await client.callTool({
        name: 'list_contracts',
        arguments: {},
      })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
      assert.equal(unreachableResult.isError, true);
      const errText = unreachableResult.content[0]?.text ?? '';
      assert.match(errText, /unavailable/i);
      assert.equal(errText.includes(fakeSecret), false);
    });
  });
});

test('MCP static Bearer token authentication rejects unauthenticated and accepts valid token', async () => {
  const clientToken = 'public-client-bearer-token-123456';
  await withMcpHttpServer(
    'http://127.0.0.1:59999',
    'internal-backend-secret-654321',
    async (mcpBaseUrl) => {
      const health = await fetch(`${mcpBaseUrl}/health`);
      assert.equal(health.status, 200);
      const healthBody = (await health.json()) as { authMode: string };
      assert.equal(healthBody.authMode, 'bearer');

      const unauth = await fetch(`${mcpBaseUrl}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(unauth.status, 401);

      const wrong = await fetch(`${mcpBaseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer wrong-token',
        },
        body: '{}',
      });
      assert.equal(wrong.status, 401);

      await withMcpClient(
        `${mcpBaseUrl}/mcp`,
        async (client) => {
          const listed = await client.listTools();
          assert.deepEqual(listed.tools.map((t) => t.name).sort(), EXPECTED_TOOLS);
        },
        clientToken,
      );
    },
    { clientToken },
  );
});

test('MCP OAuth 2.1 + PKCE flow issues access token for /mcp', async () => {
  const passcode = 'oauth-admin-passcode-123456';
  const signingSecret = 'oauth-hmac-signing-secret-must-be-32-chars-minimum';
  const client = new ClauseClockBackendClient({
    backendUrl: 'http://127.0.0.1:59999',
    mcpSecret: 'internal-backend-secret-654321',
    timeoutMs: 8000,
  });

  // Start server first on ephemeral port, then test OAuth metadata/PKCE using its localhost URL
  const tempApp = createMcpApp({
    backendClient: client,
    authConfig: {
      oauth: {
        publicUrl: 'http://127.0.0.1',
        passcode,
        signingSecret,
      },
    },
  });
  const server = await new Promise<ReturnType<typeof tempApp.listen>>((resolve) => {
    const s = tempApp.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const unauth = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(unauth.status, 401);
    assert.match(unauth.headers.get('www-authenticate') ?? '', /resource_metadata/);

    const metaRes = await fetch(`${baseUrl}/.well-known/oauth-authorization-server`);
    assert.equal(metaRes.status, 200);

    const regRes = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'ClauseClock OAuth Test Client',
        redirect_uris: ['http://localhost:3333/callback'],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    });
    assert.equal(regRes.status, 201);
    const registered = (await regRes.json()) as { client_id: string };

    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    const authUrl = new URL(`${baseUrl}/authorize`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', registered.client_id);
    authUrl.searchParams.set('redirect_uri', 'http://localhost:3333/callback');
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('scope', 'mcp:tools');
    authUrl.searchParams.set('state', 'xyz123');
    authUrl.searchParams.set('resource', 'http://127.0.0.1/mcp');

    const authPageRes = await fetch(authUrl);
    assert.equal(authPageRes.status, 200);
    const html = await authPageRes.text();
    const match = /name="requestId" value="([^"]+)"/.exec(html);
    assert.ok(match?.[1], 'Approval form must include requestId');

    const badPassRes = await fetch(`${baseUrl}/oauth/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        requestId: match[1],
        passcode: 'wrong-passcode',
        decision: 'approve',
      }),
      redirect: 'manual',
    });
    assert.equal(badPassRes.status, 401);

    const approveRes = await fetch(`${baseUrl}/oauth/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        requestId: match[1],
        passcode,
        decision: 'approve',
      }),
      redirect: 'manual',
    });
    assert.equal(approveRes.status, 302);
    const location = new URL(approveRes.headers.get('location') ?? '');
    assert.equal(location.searchParams.get('state'), 'xyz123');
    const code = location.searchParams.get('code') ?? '';
    assert.ok(code);

    const tokenRes = await fetch(`${baseUrl}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: registered.client_id,
        redirect_uri: 'http://localhost:3333/callback',
        code_verifier: codeVerifier,
        resource: 'http://127.0.0.1/mcp',
      }),
    });
    assert.equal(tokenRes.status, 200);
    const tokens = (await tokenRes.json()) as { access_token: string; refresh_token: string };
    assert.ok(tokens.access_token);
    assert.ok(tokens.refresh_token);

    await withMcpClient(
      `${baseUrl}/mcp`,
      async (mcpClient) => {
        const listed = await mcpClient.listTools();
        assert.deepEqual(listed.tools.map((t) => t.name).sort(), EXPECTED_TOOLS);
      },
      tokens.access_token,
    );

    const refreshRes = await fetch(`${baseUrl}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
        client_id: registered.client_id,
        resource: 'http://127.0.0.1/mcp',
      }),
    });
    assert.equal(refreshRes.status, 200);
    const rotated = (await refreshRes.json()) as { access_token: string; refresh_token: string };
    assert.ok(rotated.access_token);

    // Replaying the consumed refresh token must fail after rotation
    const replayRefreshRes = await fetch(`${baseUrl}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
        client_id: registered.client_id,
        resource: 'http://127.0.0.1/mcp',
      }),
    });
    assert.equal(replayRefreshRes.status, 400);

    // Invalid redirect_uri on /register must be rejected
    const badRegRes = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Unsafe Redirect Client',
        redirect_uris: ['http://evil.example.com/callback'],
        grant_types: ['authorization_code'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    });
    assert.equal(badRegRes.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('MCP combined OAuth 2.1 + static Bearer token + /oauth/approve rate limit', async () => {
  const clientToken = 'combined-static-bearer-token-123456';
  const passcode = 'oauth-admin-passcode-123456';
  const signingSecret = 'oauth-hmac-signing-secret-must-be-32-chars-minimum';
  const client = new ClauseClockBackendClient({
    backendUrl: 'http://127.0.0.1:59999',
    mcpSecret: 'internal-backend-secret-654321',
    timeoutMs: 8000,
  });
  const app = createMcpApp({
    backendClient: client,
    authConfig: {
      oauth: {
        publicUrl: 'http://127.0.0.1',
        passcode,
        signingSecret,
      },
      clientToken,
    },
  });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await withMcpClient(
      `${baseUrl}/mcp`,
      async (mcpClient) => {
        const listed = await mcpClient.listTools();
        assert.deepEqual(listed.tools.map((t) => t.name).sort(), EXPECTED_TOOLS);
      },
      clientToken,
    );

    // Rate limit on /oauth/approve triggers 429 after 10 attempts
    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await fetch(`${baseUrl}/oauth/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          requestId: 'missing',
          passcode: 'bad',
          decision: 'approve',
        }),
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

const backendDir = path.resolve(process.cwd(), '../backend');
const backendEnvPath = path.join(backendDir, '.env');
const backendDistServer = path.join(backendDir, 'dist/server.js');
const canRunEndToEnd =
  fs.existsSync(backendEnvPath) &&
  fs.existsSync(backendDistServer) &&
  Boolean(process.env.MCP_INTERNAL_SECRET?.trim());

test('MCP end-to-end against Express backend + MongoDB Atlas', async (t) => {
  if (!canRunEndToEnd) {
    t.skip('Requires built backend (backend/dist/server.js), backend/.env, and MCP_INTERNAL_SECRET');
    return;
  }

  const backendEnv = dotenv.parse(fs.readFileSync(backendEnvPath, 'utf8'));
  if (!backendEnv.MONGODB_URI?.startsWith('mongodb')) {
    t.skip('backend/.env does not contain a valid MONGODB_URI');
    return;
  }

  const backendPort = 5055;
  const backendUrl = `http://127.0.0.1:${backendPort}`;
  const mcpSecret = process.env.MCP_INTERNAL_SECRET!.trim();

  const backendProc = spawn(process.execPath, [backendDistServer], {
    cwd: backendDir,
    env: {
      ...process.env,
      ...backendEnv,
      PORT: String(backendPort),
    },
    stdio: 'pipe',
  });

  const createdContractIds: string[] = [];
  const createdObligationIds: string[] = [];

  try {
    // Wait for backend /health
    let healthy = false;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      try {
        const res = await fetch(`${backendUrl}/health`);
        if (res.ok) {
          const data = (await res.json()) as { database?: string };
          if (data.database === 'connected') {
            healthy = true;
            break;
          }
        }
      } catch {
        // retry
      }
    }
    assert.equal(healthy, true, 'Backend test server did not connect to MongoDB in time');

    await withMcpHttpServer(backendUrl, mcpSecret, async (mcpBaseUrl) => {
      const healthRes = await fetch(`${mcpBaseUrl}/health`);
      const health = (await healthRes.json()) as { backend: string; backendDatabase: string };
      assert.equal(health.backend, 'reachable');
      assert.equal(health.backendDatabase, 'connected');

      await withMcpClient(`${mcpBaseUrl}/mcp`, async (client) => {
        // 1. Advertise all 7 tools
        const toolsRes = await client.listTools();
        assert.deepEqual(toolsRes.tools.map((x) => x.name).sort(), EXPECTED_TOOLS);

        // 2. Invalid input & invalid ID checks
        const invalidContract = (await client.callTool({
          name: 'create_contract',
          arguments: { name: 'X' },
        })) as { isError?: boolean };
        assert.equal(invalidContract.isError, true);

        const invalidObId = (await client.callTool({
          name: 'get_obligation',
          arguments: { id: 'bad-id' },
        })) as { isError?: boolean };
        assert.equal(invalidObId.isError, true);

        const missingOb = (await client.callTool({
          name: 'get_obligation',
          arguments: { id: '507f1f77bcf86cd799439011' },
        })) as { isError?: boolean };
        assert.equal(missingOb.isError, true);

        // 3. create_contract
        const createContractRes = (await client.callTool({
          name: 'create_contract',
          arguments: {
            name: 'MCP Test Security Retainer',
            vendor: 'Sentinel Cyber',
            reference: `MCP-TEST-${Date.now()}`,
            startDate: '2026-01-01',
            endDate: '2027-01-01',
            renewalDate: '2026-12-01',
            value: 48000,
            currency: 'USD',
            status: 'Active',
            notes: 'Created by MCP automated test',
          },
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(createContractRes.isError, true);
        const contractPayload = parseToolJson<{ id: string; contract: { id: string; source: string } }>(
          createContractRes,
        );
        assert.equal(contractPayload.contract.source, 'Claude via MCP');
        createdContractIds.push(contractPayload.id);

        // 4. list_contracts
        const listContractsRes = (await client.callTool({
          name: 'list_contracts',
          arguments: {},
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(listContractsRes.isError, true);
        const contractsPayload = parseToolJson<{ count: number; contracts: Array<{ id: string }> }>(
          listContractsRes,
        );
        assert.ok(contractsPayload.contracts.some((c) => c.id === contractPayload.id));

        // 5. create_obligation
        const createObRes = (await client.callTool({
          name: 'create_obligation',
          arguments: {
            title: 'MCP Test SOC2 Deliverable',
            description: 'Original MCP description',
            contractId: contractPayload.id,
            category: 'Compliance',
            dueDate: '2026-12-28',
            reminderDate: '2026-12-20',
            priority: 'High',
            assignee: 'Priya Nair',
          },
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(createObRes.isError, true);
        const obPayload = parseToolJson<{
          id: string;
          obligation: { id: string; source: string; vendor: string; title: string };
        }>(createObRes);
        assert.equal(obPayload.obligation.source, 'Claude via MCP');
        assert.equal(obPayload.obligation.vendor, 'Sentinel Cyber');
        createdObligationIds.push(obPayload.id);

        // 6. list_obligations
        const listObRes = (await client.callTool({
          name: 'list_obligations',
          arguments: { vendor: 'Sentinel', priority: 'High' },
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(listObRes.isError, true);
        const listObPayload = parseToolJson<{ obligations: Array<{ id: string }> }>(listObRes);
        assert.ok(listObPayload.obligations.some((o) => o.id === obPayload.id));

        // 7. get_obligation
        const getObRes = (await client.callTool({
          name: 'get_obligation',
          arguments: { id: obPayload.id },
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(getObRes.isError, true);
        const getObPayload = parseToolJson<{ obligation: { id: string; title: string } }>(getObRes);
        assert.equal(getObPayload.obligation.title, 'MCP Test SOC2 Deliverable');

        // 8. update_obligation (must preserve unsupplied fields like description & assignee)
        const updateObRes = (await client.callTool({
          name: 'update_obligation',
          arguments: {
            id: obPayload.id,
            priority: 'Critical',
            dueDate: '2026-12-30',
          },
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(updateObRes.isError, true);
        const updateObPayload = parseToolJson<{
          obligation: { priority: string; dueDate: string; description: string; assignee: string };
        }>(updateObRes);
        assert.equal(updateObPayload.obligation.priority, 'Critical');
        assert.equal(updateObPayload.obligation.dueDate, '2026-12-30');
        assert.equal(updateObPayload.obligation.description, 'Original MCP description');
        assert.equal(updateObPayload.obligation.assignee, 'Priya Nair');

        // 9. complete_obligation
        const completeObRes = (await client.callTool({
          name: 'complete_obligation',
          arguments: { id: obPayload.id },
        })) as { isError?: boolean; content: Array<{ type: string; text?: string }> };
        assert.notEqual(completeObRes.isError, true);
        const completeObPayload = parseToolJson<{
          obligation: { status: string; completedAt?: string };
        }>(completeObRes);
        assert.equal(completeObPayload.obligation.status, 'Completed');
        assert.ok(completeObPayload.obligation.completedAt);

        // 10. Activity log attribution check
        const activityRes = await fetch(`${backendUrl}/api/activity`);
        assert.equal(activityRes.status, 200);
        const activities = (await activityRes.json()) as Array<{
          type: string;
          source: string;
          actor: string;
          entityId?: string;
        }>;
        const related = activities.filter(
          (a) => a.entityId === obPayload.id || a.entityId === contractPayload.id,
        );
        assert.equal(related.length, 4);
        assert.ok(related.every((a) => a.source === 'Claude via MCP' && a.actor === 'Claude'));
        const types = new Set(related.map((a) => a.type));
        assert.deepEqual(
          [...types].sort(),
          ['contract_created', 'due_date_changed', 'obligation_completed', 'obligation_created'],
        );
      });
    });
  } finally {
    for (const obId of createdObligationIds) {
      await fetch(`${backendUrl}/api/obligations/${obId}`, { method: 'DELETE' }).catch(() => undefined);
    }
    for (const cId of createdContractIds) {
      await fetch(`${backendUrl}/api/contracts/${cId}`, { method: 'DELETE' }).catch(() => undefined);
    }
    backendProc.kill();
  }
});
