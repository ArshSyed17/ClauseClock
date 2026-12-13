/**
 * HTTP client abstraction for ClauseClock.
 * Uses VITE_API_BASE_URL when configured; otherwise services fall back to
 * localStorage demonstration mode.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL ?? '';
  return raw.trim().replace(/\/+$/, '');
}

export function isApiMode(): boolean {
  return getApiBaseUrl().length > 0;
}

export function getMcpServerUrl(): string {
  const raw = import.meta.env.VITE_MCP_SERVER_URL ?? '';
  return raw.trim().replace(/\/+$/, '');
}

function extractErrorMessage(body: unknown, status: number, statusText: string): string {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message.trim();
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error.trim();
    }
    if (Array.isArray(record.errors) && record.errors.length > 0) {
      const first = record.errors[0];
      if (typeof first === 'string' && first.trim()) return first.trim();
      if (first && typeof first === 'object' && typeof (first as Record<string, unknown>).message === 'string') {
        return String((first as Record<string, unknown>).message).trim();
      }
    }
  }
  if (typeof body === 'string' && body.trim()) {
    return body.trim();
  }
  return statusText ? `Request failed (${status} ${statusText})` : `Request failed (${status})`;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError('VITE_API_BASE_URL is not configured.', 0);
  }

  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError(
      'Unable to reach the ClauseClock API server. Check that the backend is running and VITE_API_BASE_URL is valid.',
      0,
    );
  }

  const rawText = await response.text();
  let parsed: unknown;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  if (!response.ok) {
    throw new ApiError(extractErrorMessage(parsed, response.status, response.statusText), response.status, parsed);
  }

  if (response.status === 204 || !rawText) {
    return undefined as T;
  }

  if (typeof parsed === 'string') {
    throw new ApiError('Received an unexpected non-JSON response from the API server.', response.status, parsed);
  }

  return parsed as T;
}
