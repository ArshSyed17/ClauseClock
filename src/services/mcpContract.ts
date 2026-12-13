import type { ContractInput, ObligationInput } from '../types';
import { completeObligation, createObligation, getObligation, getObligations, updateObligation } from './obligationService';
import { createContract, getContracts } from './contractService';

/**
 * MCP tool & endpoint reference matching mcp-server/src/tools/registerTools.ts.
 *
 * ClauseClock contains no embedded AI models or AI APIs. External Claude clients
 * connect to the standalone Streamable HTTP MCP server (`mcp-server/`), which
 * forwards authenticated requests to the Express REST API with `source: "Claude via MCP"`.
 */

export const MCP_ACTIONS = [
  'create_obligation',
  'list_obligations',
  'get_obligation',
  'update_obligation',
  'complete_obligation',
  'create_contract',
  'list_contracts',
] as const;

export type McpAction = (typeof MCP_ACTIONS)[number];

export interface McpActionSpec {
  action: McpAction;
  description: string;
  endpoint: string;
}

export const MCP_ACTION_SPECS: McpActionSpec[] = [
  { action: 'create_obligation', description: 'Create an obligation record', endpoint: 'POST /api/obligations' },
  { action: 'list_obligations', description: 'List obligations with optional filters', endpoint: 'GET /api/obligations' },
  { action: 'get_obligation', description: 'Fetch one obligation by id', endpoint: 'GET /api/obligations/:id' },
  { action: 'update_obligation', description: 'Update fields on an obligation', endpoint: 'PUT /api/obligations/:id' },
  { action: 'complete_obligation', description: 'Mark an obligation as completed', endpoint: 'PATCH /api/obligations/:id/complete' },
  { action: 'create_contract', description: 'Create a contract record', endpoint: 'POST /api/contracts' },
  { action: 'list_contracts', description: 'List contracts', endpoint: 'GET /api/contracts' },
];

/** Typed handler map the future server-side adapter will mirror. Unused by the UI. */
export const mcpHandlers = {
  create_obligation: (d: ObligationInput) => createObligation({ ...d, source: 'Claude via MCP' }),
  list_obligations: () => getObligations(),
  get_obligation: (id: string) => getObligation(id),
  update_obligation: (id: string, d: Partial<ObligationInput>) => updateObligation(id, d),
  complete_obligation: (id: string) => completeObligation(id),
  create_contract: (d: ContractInput) => createContract({ ...d, source: 'Claude via MCP' }),
  list_contracts: () => getContracts(),
};
