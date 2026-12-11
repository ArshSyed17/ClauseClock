import { z } from 'zod';

export const CATEGORIES = [
  'Payment',
  'Deliverable',
  'Notice Period',
  'Compliance',
  'Renewal',
  'Reporting',
] as const;

export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const OBLIGATION_STATUSES = ['Pending', 'In Progress', 'Completed', 'Overdue'] as const;
export const CONTRACT_STATUSES = ['Active', 'Expiring Soon', 'Expired', 'Draft'] as const;

export function isValidObjectId(value: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(value);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

export const objectIdSchema = z
  .string()
  .trim()
  .refine(isValidObjectId, 'Must be a valid 24-character MongoDB ObjectId');

export const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidISODate, 'Must be a valid YYYY-MM-DD date');

export const optionalIsoDateSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || isValidISODate(v), 'Must be empty or a valid YYYY-MM-DD date');

export const createObligationShape = {
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(5000).optional(),
  contractId: objectIdSchema.describe('Existing ClauseClock contract ID (call list_contracts first if needed)'),
  vendor: z.string().trim().min(1).optional().describe('Vendor name; auto-filled from the contract if omitted'),
  category: z.enum(CATEGORIES).optional(),
  dueDate: isoDateSchema.describe('Due date in YYYY-MM-DD format'),
  reminderDate: optionalIsoDateSchema.optional().describe('Optional reminder date in YYYY-MM-DD format (on or before dueDate)'),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(['Pending', 'In Progress', 'Completed'] as const).optional(),
  assignee: z.string().trim().min(1).optional(),
};

export const createObligationInputSchema = z.object(createObligationShape).superRefine((data, ctx) => {
  if (data.reminderDate && data.reminderDate > data.dueDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['reminderDate'],
      message: 'Reminder date must be on or before the due date',
    });
  }
});

export const listObligationsShape = {
  status: z.enum(OBLIGATION_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  category: z.enum(CATEGORIES).optional(),
  vendor: z.string().trim().min(1).optional(),
  contractId: objectIdSchema.optional(),
};

export const listObligationsInputSchema = z.object(listObligationsShape);

export const getObligationShape = {
  id: objectIdSchema.describe('Obligation ID'),
};

export const getObligationInputSchema = z.object(getObligationShape);

export const updateObligationShape = {
  id: objectIdSchema.describe('Obligation ID to update'),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(5000).optional(),
  contractId: objectIdSchema.optional(),
  vendor: z.string().trim().min(1).optional(),
  category: z.enum(CATEGORIES).optional(),
  dueDate: isoDateSchema.optional(),
  reminderDate: optionalIsoDateSchema.optional(),
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(['Pending', 'In Progress', 'Completed'] as const).optional(),
  assignee: z.string().trim().min(1).optional(),
};

export const updateObligationInputSchema = z
  .object(updateObligationShape)
  .refine(
    (data) => {
      const { id: _id, ...rest } = data;
      return Object.values(rest).some((v) => v !== undefined);
    },
    { message: 'At least one editable obligation field must be supplied' },
  );

export const completeObligationShape = {
  id: objectIdSchema.describe('Obligation ID to mark as completed'),
};

export const completeObligationInputSchema = z.object(completeObligationShape);

export const createContractShape = {
  name: z.string().trim().min(3, 'Contract name must be at least 3 characters').max(120),
  vendor: z.string().trim().min(1, 'Vendor is required'),
  reference: z.string().trim().min(1, 'Contract reference is required'),
  startDate: isoDateSchema.describe('Start date in YYYY-MM-DD format'),
  endDate: isoDateSchema.describe('End date in YYYY-MM-DD format'),
  renewalDate: isoDateSchema.describe('Renewal date in YYYY-MM-DD format'),
  value: z.number().finite().min(0).default(0),
  currency: z.string().trim().min(1).max(10).default('USD'),
  status: z.enum(CONTRACT_STATUSES).default('Draft'),
  notes: z.string().trim().max(5000).default(''),
};

export const createContractInputSchema = z.object(createContractShape).superRefine((data, ctx) => {
  if (data.endDate < data.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      message: 'End date must be on or after the start date',
    });
  }
  if (data.renewalDate < data.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['renewalDate'],
      message: 'Renewal date must be on or after the start date',
    });
  }
});

export const listContractsShape = {
  status: z.enum(CONTRACT_STATUSES).optional(),
  vendor: z.string().trim().min(1).optional(),
};

export const listContractsInputSchema = z.object(listContractsShape);
