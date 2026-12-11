export class BackendApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'BackendApiError';
    this.status = status;
  }
}

export interface ObligationRecord {
  id: string;
  title: string;
  description: string;
  contractId: string;
  vendor: string;
  category: string;
  dueDate: string;
  reminderDate: string;
  priority: string;
  status: string;
  assignee: string;
  source: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContractRecord {
  id: string;
  name: string;
  vendor: string;
  reference: string;
  startDate: string;
  endDate: string;
  renewalDate: string;
  value: number;
  currency: string;
  status: string;
  source: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackendClientConfig {
  backendUrl: string;
  mcpSecret: string;
  timeoutMs: number;
}

function extractMessage(body: unknown, status: number, statusText: string): string {
  if (body && typeof body === 'object') {
    const rec = body as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message.trim();
    if (typeof rec.error === 'string' && rec.error.trim()) return rec.error.trim();
  }
  return statusText ? `Backend request failed (${status} ${statusText})` : `Backend request failed (${status})`;
}

export class ClauseClockBackendClient {
  private readonly baseUrl: string;
  private readonly mcpSecret: string;
  private readonly timeoutMs: number;

  constructor(config: BackendClientConfig) {
    this.baseUrl = config.backendUrl.replace(/\/+$/, '');
    this.mcpSecret = config.mcpSecret;
    this.timeoutMs = config.timeoutMs;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!this.mcpSecret) {
      throw new BackendApiError(500, 'MCP internal authentication secret is not configured.');
    }

    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    headers.set('x-mcp-secret', this.mcpSecret);
    if (init.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    let response: Response;
    try {
      response = await fetch(url, { ...init, headers, signal: controller.signal });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new BackendApiError(504, 'Timed out waiting for ClauseClock backend API.');
      }
      throw new BackendApiError(503, 'ClauseClock backend API is unavailable.');
    } finally {
      clearTimeout(timer);
    }

    const raw = await response.text();
    let parsed: unknown;
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = raw;
      }
    }

    if (!response.ok) {
      throw new BackendApiError(response.status, extractMessage(parsed, response.status, response.statusText));
    }

    if (response.status === 204 || !raw) {
      return undefined as T;
    }

    return parsed as T;
  }

  async checkHealth(): Promise<{ reachable: boolean; database?: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(this.timeoutMs, 3000));
    try {
      const res = await fetch(`${this.baseUrl}/health`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) return { reachable: false };
      const data = (await res.json()) as { database?: string };
      return { reachable: true, database: data.database };
    } catch {
      return { reachable: false };
    } finally {
      clearTimeout(timer);
    }
  }

  async listObligations(filters?: {
    status?: string;
    priority?: string;
    category?: string;
    contractId?: string;
  }): Promise<ObligationRecord[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.priority) params.set('priority', filters.priority);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.contractId) params.set('contractId', filters.contractId);
    const qs = params.toString();
    return this.request<ObligationRecord[]>(`/api/obligations${qs ? `?${qs}` : ''}`);
  }

  async getObligation(id: string): Promise<ObligationRecord> {
    return this.request<ObligationRecord>(`/api/obligations/${encodeURIComponent(id)}`);
  }

  async createObligation(payload: Record<string, unknown>): Promise<ObligationRecord> {
    return this.request<ObligationRecord>('/api/obligations', {
      method: 'POST',
      body: JSON.stringify({ ...payload, source: 'Claude via MCP' }),
    });
  }

  async updateObligation(id: string, payload: Record<string, unknown>): Promise<ObligationRecord> {
    return this.request<ObligationRecord>(`/api/obligations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async completeObligation(id: string): Promise<ObligationRecord> {
    return this.request<ObligationRecord>(`/api/obligations/${encodeURIComponent(id)}/complete`, {
      method: 'PATCH',
    });
  }

  async listContracts(): Promise<ContractRecord[]> {
    return this.request<ContractRecord[]>('/api/contracts');
  }

  async getContract(id: string): Promise<ContractRecord> {
    return this.request<ContractRecord>(`/api/contracts/${encodeURIComponent(id)}`);
  }

  async createContract(payload: Record<string, unknown>): Promise<ContractRecord> {
    return this.request<ContractRecord>('/api/contracts', {
      method: 'POST',
      body: JSON.stringify({ ...payload, source: 'Claude via MCP' }),
    });
  }
}
