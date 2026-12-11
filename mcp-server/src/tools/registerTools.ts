import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ZodError } from 'zod';
import {
  BackendApiError,
  type ClauseClockBackendClient,
} from '../services/backendClient.js';
import {
  completeObligationInputSchema,
  completeObligationShape,
  createContractInputSchema,
  createContractShape,
  createObligationInputSchema,
  createObligationShape,
  getObligationInputSchema,
  getObligationShape,
  listContractsInputSchema,
  listContractsShape,
  listObligationsInputSchema,
  listObligationsShape,
  updateObligationInputSchema,
  updateObligationShape,
} from '../validators/schemas.js';

function okResult(payload: unknown): CallToolResult {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorResult(message: string): CallToolResult {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: message,
      },
    ],
  };
}

function formatZodError(error: ZodError): string {
  return error.issues
    .map((i) => {
      const path = i.path.length > 0 ? `${i.path.join('.')}: ` : '';
      return `${path}${i.message}`;
    })
    .join('; ');
}

function handleToolError(err: unknown): CallToolResult {
  if (err instanceof BackendApiError) {
    return errorResult(err.message);
  }
  return errorResult('Failed to complete the ClauseClock operation.');
}

export function createClauseClockMcpServer(backend: ClauseClockBackendClient): McpServer {
  const server = new McpServer({
    name: 'clauseclock-mcp-server',
    version: '0.1.0',
  });

  server.registerTool(
    'create_obligation',
    {
      title: 'Create Obligation',
      description:
        'Create a new contractual obligation in ClauseClock linked to an existing contract. Use list_contracts first if you need a contractId.',
      inputSchema: createObligationShape,
    },
    async (args) => {
      const parsed = createObligationInputSchema.safeParse(args);
      if (!parsed.success) {
        return errorResult(`Invalid input: ${formatZodError(parsed.error)}`);
      }

      try {
        const input = parsed.data;
        let vendor = input.vendor;
        if (!vendor) {
          const contract = await backend.getContract(input.contractId);
          vendor = contract.vendor;
        }

        const created = await backend.createObligation({
          title: input.title,
          description: input.description ?? '',
          contractId: input.contractId,
          vendor,
          category: input.category ?? 'Deliverable',
          dueDate: input.dueDate,
          reminderDate: input.reminderDate ?? '',
          priority: input.priority ?? 'Medium',
          status: input.status ?? 'Pending',
          assignee: input.assignee ?? 'Alex Morgan',
        });

        return okResult({
          message: 'Obligation created successfully',
          id: created.id,
          obligation: created,
        });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  server.registerTool(
    'list_obligations',
    {
      title: 'List Obligations',
      description:
        'Retrieve contractual obligations from ClauseClock, optionally filtered by status, priority, category, vendor, or contractId.',
      inputSchema: listObligationsShape,
    },
    async (args) => {
      const parsed = listObligationsInputSchema.safeParse(args ?? {});
      if (!parsed.success) {
        return errorResult(`Invalid filters: ${formatZodError(parsed.error)}`);
      }

      try {
        const { status, priority, category, vendor, contractId } = parsed.data;
        let obligations = await backend.listObligations({
          status,
          priority,
          category,
          contractId,
        });

        if (vendor) {
          const needle = vendor.toLowerCase();
          obligations = obligations.filter((o) => o.vendor.toLowerCase().includes(needle));
        }

        return okResult({
          count: obligations.length,
          obligations,
        });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  server.registerTool(
    'get_obligation',
    {
      title: 'Get Obligation',
      description: 'Retrieve a single contractual obligation from ClauseClock by its ID.',
      inputSchema: getObligationShape,
    },
    async (args) => {
      const parsed = getObligationInputSchema.safeParse(args);
      if (!parsed.success) {
        return errorResult(`Invalid input: ${formatZodError(parsed.error)}`);
      }

      try {
        const obligation = await backend.getObligation(parsed.data.id);
        return okResult({ obligation });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  server.registerTool(
    'update_obligation',
    {
      title: 'Update Obligation',
      description:
        'Update one or more fields on an existing contractual obligation in ClauseClock while preserving all fields not supplied.',
      inputSchema: updateObligationShape,
    },
    async (args) => {
      const parsed = updateObligationInputSchema.safeParse(args);
      if (!parsed.success) {
        return errorResult(`Invalid input: ${formatZodError(parsed.error)}`);
      }

      try {
        const { id, ...updates } = parsed.data;
        const existing = await backend.getObligation(id);

        const merged = {
          title: updates.title ?? existing.title,
          description: updates.description ?? existing.description,
          contractId: updates.contractId ?? existing.contractId,
          vendor: updates.vendor ?? existing.vendor,
          category: updates.category ?? existing.category,
          dueDate: updates.dueDate ?? existing.dueDate,
          reminderDate: updates.reminderDate !== undefined ? updates.reminderDate : existing.reminderDate,
          priority: updates.priority ?? existing.priority,
          status: updates.status ?? existing.status,
          assignee: updates.assignee ?? existing.assignee,
        };

        if (merged.reminderDate && merged.reminderDate > merged.dueDate) {
          return errorResult('Invalid input: reminderDate must be on or before dueDate');
        }

        const updated = await backend.updateObligation(id, merged);
        return okResult({
          message: 'Obligation updated successfully',
          obligation: updated,
        });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  server.registerTool(
    'complete_obligation',
    {
      title: 'Complete Obligation',
      description: 'Mark an existing contractual obligation in ClauseClock as Completed.',
      inputSchema: completeObligationShape,
    },
    async (args) => {
      const parsed = completeObligationInputSchema.safeParse(args);
      if (!parsed.success) {
        return errorResult(`Invalid input: ${formatZodError(parsed.error)}`);
      }

      try {
        const obligation = await backend.completeObligation(parsed.data.id);
        return okResult({
          message: 'Obligation marked as completed',
          obligation,
        });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  server.registerTool(
    'create_contract',
    {
      title: 'Create Contract',
      description: 'Create a new contract record in ClauseClock.',
      inputSchema: createContractShape,
    },
    async (args) => {
      const parsed = createContractInputSchema.safeParse(args);
      if (!parsed.success) {
        return errorResult(`Invalid input: ${formatZodError(parsed.error)}`);
      }

      try {
        const created = await backend.createContract(parsed.data);
        return okResult({
          message: 'Contract created successfully',
          id: created.id,
          contract: created,
        });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  server.registerTool(
    'list_contracts',
    {
      title: 'List Contracts',
      description: 'Retrieve all contracts from ClauseClock, optionally filtered by status or vendor.',
      inputSchema: listContractsShape,
    },
    async (args) => {
      const parsed = listContractsInputSchema.safeParse(args ?? {});
      if (!parsed.success) {
        return errorResult(`Invalid filters: ${formatZodError(parsed.error)}`);
      }

      try {
        let contracts = await backend.listContracts();
        if (parsed.data.status) {
          contracts = contracts.filter((c) => c.status === parsed.data.status);
        }
        if (parsed.data.vendor) {
          const needle = parsed.data.vendor.toLowerCase();
          contracts = contracts.filter((c) => c.vendor.toLowerCase().includes(needle));
        }

        return okResult({
          count: contracts.length,
          contracts,
        });
      } catch (err) {
        return handleToolError(err);
      }
    },
  );

  return server;
}
