import crypto from 'node:crypto';
import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import {
  InvalidClientMetadataError,
  InvalidGrantError,
  InvalidRequestError,
  InvalidTargetError,
  InvalidTokenError,
} from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type {
  AuthorizationParams,
  OAuthServerProvider,
} from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type {
  OAuthClientInformationFull,
  OAuthTokenRevocationRequest,
  OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import type { Request, Response } from 'express';

interface PendingAuth {
  client: OAuthClientInformationFull;
  params: AuthorizationParams;
  expiresAt: number;
}

interface StoredCode {
  clientId: string;
  codeChallenge: string;
  redirectUri: string;
  scopes: string[];
  resource?: string;
  expiresAt: number;
}

interface SignedTokenPayload {
  jti: string;
  type: 'access' | 'refresh';
  clientId: string;
  scopes: string[];
  resource?: string;
  exp: number;
}

const ACCESS_TTL_SECONDS = 3600;
const REFRESH_TTL_SECONDS = 30 * 24 * 3600;
const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const PENDING_AUTH_TTL_MS = 10 * 60 * 1000;
const MAX_STORED_ENTRIES = 500;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isAllowedRedirectUri(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    if (parsed.protocol === 'https:') return true;
    return parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

function comparableResource(value: string | URL): string {
  const text = String(value);
  const hash = text.indexOf('#');
  return (hash === -1 ? text : text.slice(0, hash)).replace(/\/$/, '');
}

export class ClauseClockOAuthProvider implements OAuthServerProvider {
  private readonly passcode: string;
  private readonly signingSecret: string;
  private readonly staticClientToken?: string;
  private readonly resourceServerUrl?: URL;
  private readonly clients = new Map<string, OAuthClientInformationFull>();
  private readonly pendingAuth = new Map<string, PendingAuth>();
  private readonly authCodes = new Map<string, StoredCode>();
  private readonly revokedTokens = new Map<string, number>();

  readonly clientsStore: OAuthRegisteredClientsStore;

  constructor(options: {
    passcode: string;
    signingSecret: string;
    staticClientToken?: string;
    resourceServerUrl?: URL;
  }) {
    this.passcode = options.passcode;
    this.signingSecret = options.signingSecret;
    this.staticClientToken = options.staticClientToken;
    this.resourceServerUrl = options.resourceServerUrl;

    this.clientsStore = {
      getClient: (clientId: string) => this.clients.get(clientId),
      registerClient: (client: OAuthClientInformationFull) => {
        if (
          !Array.isArray(client.redirect_uris) ||
          client.redirect_uris.length === 0 ||
          client.redirect_uris.some((uri) => !isAllowedRedirectUri(uri))
        ) {
          throw new InvalidClientMetadataError(
            'redirect_uris must use https:// or loopback http://localhost / http://127.0.0.1',
          );
        }
        if (this.clients.size >= MAX_STORED_ENTRIES) {
          const oldestKey = this.clients.keys().next().value;
          if (oldestKey) this.clients.delete(oldestKey);
        }
        this.clients.set(client.client_id, client);
        return client;
      },
    };
  }

  private signToken(payload: SignedTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  private verifySignedToken(
    token: string,
    expectedType: 'access' | 'refresh',
  ): SignedTokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new InvalidTokenError('Malformed token');
    }
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encoded)
      .digest('base64url');

    if (!timingSafeEquals(sig, expectedSig)) {
      throw new InvalidTokenError('Invalid token signature');
    }

    let payload: SignedTokenPayload;
    try {
      payload = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as SignedTokenPayload;
    } catch {
      throw new InvalidTokenError('Corrupt token payload');
    }

    if (payload.type !== expectedType) {
      throw new InvalidTokenError('Unexpected token type');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec) {
      throw new InvalidTokenError('Token has expired');
    }

    const revokedExp = this.revokedTokens.get(payload.jti);
    if (revokedExp && revokedExp > nowSec) {
      throw new InvalidTokenError('Token has been revoked');
    }

    return payload;
  }

  private issueTokenPair(
    clientId: string,
    scopes: string[],
    resource?: string,
  ): OAuthTokens {
    const nowSec = Math.floor(Date.now() / 1000);
    const accessToken = this.signToken({
      jti: crypto.randomUUID(),
      type: 'access',
      clientId,
      scopes,
      resource,
      exp: nowSec + ACCESS_TTL_SECONDS,
    });
    const refreshToken = this.signToken({
      jti: crypto.randomUUID(),
      type: 'refresh',
      clientId,
      scopes,
      resource,
      exp: nowSec + REFRESH_TTL_SECONDS,
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: scopes.join(' '),
    };
  }

  private pruneExpired(): void {
    const nowMs = Date.now();
    for (const [k, v] of this.pendingAuth.entries()) {
      if (v.expiresAt <= nowMs) this.pendingAuth.delete(k);
    }
    for (const [k, v] of this.authCodes.entries()) {
      if (v.expiresAt <= nowMs) this.authCodes.delete(k);
    }
    const nowSec = Math.floor(nowMs / 1000);
    for (const [k, exp] of this.revokedTokens.entries()) {
      if (exp <= nowSec) this.revokedTokens.delete(k);
    }
  }

  private renderApprovalPage(
    res: Response,
    requestId: string,
    clientName: string,
    redirectUri: string,
    scopes: string[],
    error?: string,
    status = 200,
  ): void {
    const scopeText = scopes.length > 0 ? scopes.join(', ') : 'mcp:tools';
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Authorize ClauseClock MCP Access</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; max-width: 420px; width: 100%; padding: 24px; box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.15); }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; line-height: 1.5; margin: 0 0 16px; }
    .meta { background: #f1f5f9; border-radius: 8px; padding: 12px; font-size: 12px; color: #334155; margin-bottom: 16px; word-break: break-all; }
    .err { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 8px; padding: 10px 12px; font-size: 13px; margin-bottom: 14px; }
    label { display: block; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: #475569; margin-bottom: 6px; }
    input[type="password"] { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; margin-bottom: 16px; }
    .actions { display: flex; gap: 10px; justify-content: flex-end; }
    button { border-radius: 8px; padding: 9px 16px; font-size: 14px; font-weight: 600; cursor: pointer; border: 1px solid transparent; }
    .deny { background: #fff; border-color: #cbd5e1; color: #334155; }
    .approve { background: #0f172a; color: #fff; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Authorize ClauseClock MCP</h1>
    <p>An external MCP client is requesting permission to call ClauseClock contract and obligation tools.</p>
    <div class="meta">
      <div><strong>Client:</strong> ${escapeHtml(clientName)}</div>
      <div><strong>Scopes:</strong> ${escapeHtml(scopeText)}</div>
      <div><strong>Redirect:</strong> ${escapeHtml(redirectUri)}</div>
    </div>
    ${error ? `<div class="err">${escapeHtml(error)}</div>` : ''}
    <form method="post" action="/oauth/approve">
      <input type="hidden" name="requestId" value="${escapeHtml(requestId)}" />
      <label for="passcode">Admin Authorization Passcode</label>
      <input id="passcode" name="passcode" type="password" autocomplete="current-password" required />
      <div class="actions">
        <button class="deny" type="submit" name="decision" value="deny" formnovalidate>Deny</button>
        <button class="approve" type="submit" name="decision" value="approve">Approve</button>
      </div>
    </form>
  </main>
</body>
</html>`;
    res.status(status).type('html').send(html);
  }

  async authorize(
    client: OAuthClientInformationFull,
    params: AuthorizationParams,
    res: Response,
  ): Promise<void> {
    if (!isAllowedRedirectUri(params.redirectUri)) {
      throw new InvalidRequestError('Invalid redirect_uri scheme');
    }
    if (
      params.resource &&
      this.resourceServerUrl &&
      comparableResource(params.resource) !== comparableResource(this.resourceServerUrl)
    ) {
      throw new InvalidTargetError('Requested resource does not match this MCP server');
    }
    this.pruneExpired();
    if (this.pendingAuth.size >= MAX_STORED_ENTRIES) {
      const oldest = this.pendingAuth.keys().next().value;
      if (oldest) this.pendingAuth.delete(oldest);
    }

    const requestId = crypto.randomBytes(24).toString('base64url');
    this.pendingAuth.set(requestId, {
      client,
      params,
      expiresAt: Date.now() + PENDING_AUTH_TTL_MS,
    });

    this.renderApprovalPage(
      res,
      requestId,
      client.client_name ?? client.client_id,
      params.redirectUri,
      params.scopes ?? ['mcp:tools'],
    );
  }

  handleApprovalPost = (req: Request, res: Response): void => {
    this.pruneExpired();
    const body = req.body as Record<string, unknown> | undefined;
    const requestId = typeof body?.requestId === 'string' ? body.requestId : '';
    const decision = typeof body?.decision === 'string' ? body.decision : 'approve';
    const passcode = typeof body?.passcode === 'string' ? body.passcode : '';

    const pending = this.pendingAuth.get(requestId);
    if (!pending || pending.expiresAt <= Date.now()) {
      this.pendingAuth.delete(requestId);
      res.status(400).type('text/plain').send('Authorization request expired or not found.');
      return;
    }

    const redirect = new URL(pending.params.redirectUri);

    if (decision === 'deny') {
      this.pendingAuth.delete(requestId);
      redirect.searchParams.set('error', 'access_denied');
      if (pending.params.state) redirect.searchParams.set('state', pending.params.state);
      res.redirect(302, redirect.toString());
      return;
    }

    if (!passcode || !timingSafeEquals(passcode, this.passcode)) {
      this.renderApprovalPage(
        res,
        requestId,
        pending.client.client_name ?? pending.client.client_id,
        pending.params.redirectUri,
        pending.params.scopes ?? ['mcp:tools'],
        'Invalid authorization passcode.',
        401,
      );
      return;
    }

    this.pendingAuth.delete(requestId);
    const code = crypto.randomBytes(32).toString('base64url');
    this.authCodes.set(code, {
      clientId: pending.client.client_id,
      codeChallenge: pending.params.codeChallenge,
      redirectUri: pending.params.redirectUri,
      scopes: pending.params.scopes ?? ['mcp:tools'],
      resource: pending.params.resource?.toString(),
      expiresAt: Date.now() + AUTH_CODE_TTL_MS,
    });

    redirect.searchParams.set('code', code);
    if (pending.params.state) redirect.searchParams.set('state', pending.params.state);
    res.redirect(302, redirect.toString());
  };

  async challengeForAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
  ): Promise<string> {
    const stored = this.authCodes.get(authorizationCode);
    if (!stored || stored.clientId !== client.client_id || stored.expiresAt <= Date.now()) {
      this.authCodes.delete(authorizationCode);
      throw new InvalidGrantError('Invalid or expired authorization code');
    }
    return stored.codeChallenge;
  }

  async exchangeAuthorizationCode(
    client: OAuthClientInformationFull,
    authorizationCode: string,
    _codeVerifier?: string,
    redirectUri?: string,
    resource?: URL,
  ): Promise<OAuthTokens> {
    const stored = this.authCodes.get(authorizationCode);
    if (!stored || stored.clientId !== client.client_id || stored.expiresAt <= Date.now()) {
      this.authCodes.delete(authorizationCode);
      throw new InvalidGrantError('Invalid or expired authorization code');
    }

    if (redirectUri && stored.redirectUri !== redirectUri) {
      throw new InvalidRequestError('Redirect URI mismatch');
    }

    this.authCodes.delete(authorizationCode);
    return this.issueTokenPair(
      client.client_id,
      stored.scopes,
      resource?.toString() ?? stored.resource ?? this.resourceServerUrl?.toString(),
    );
  }

  async exchangeRefreshToken(
    client: OAuthClientInformationFull,
    refreshToken: string,
    scopes?: string[],
    resource?: URL,
  ): Promise<OAuthTokens> {
    let payload: SignedTokenPayload;
    try {
      payload = this.verifySignedToken(refreshToken, 'refresh');
    } catch {
      throw new InvalidGrantError('Invalid or expired refresh token');
    }

    if (payload.clientId !== client.client_id) {
      throw new InvalidGrantError('Refresh token was issued to another client');
    }

    // Enforce refresh-token rotation by revoking the consumed token ID
    this.revokedTokens.set(payload.jti, payload.exp);

    const grantedScopes = scopes && scopes.length > 0 ? scopes : payload.scopes;
    return this.issueTokenPair(
      client.client_id,
      grantedScopes,
      resource?.toString() ?? payload.resource ?? this.resourceServerUrl?.toString(),
    );
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    if (this.staticClientToken && timingSafeEquals(token, this.staticClientToken)) {
      return {
        token,
        clientId: 'static-bearer-client',
        scopes: ['mcp:tools'],
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        resource: this.resourceServerUrl,
      };
    }

    const payload = this.verifySignedToken(token, 'access');
    return {
      token,
      clientId: payload.clientId,
      scopes: payload.scopes,
      expiresAt: payload.exp,
      resource: payload.resource ? new URL(payload.resource) : this.resourceServerUrl,
    };
  }

  async revokeToken(
    _client: OAuthClientInformationFull,
    request: OAuthTokenRevocationRequest,
  ): Promise<void> {
    try {
      const payload = this.verifySignedToken(
        request.token,
        request.token_type_hint === 'refresh_token' ? 'refresh' : 'access',
      );
      this.revokedTokens.set(payload.jti, payload.exp);
    } catch {
      // Per RFC 7009, revoking an invalid/expired token succeeds as a no-op
    }
  }
}
