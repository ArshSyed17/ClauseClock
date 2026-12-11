import { z } from 'zod';
import { CONTRACT_STATUSES, SOURCES } from '../types/domain';
import { isoDateSchema } from './common';

const contractFields = {
  name: z
    .string({ required_error: 'Contract name is required' })
    .trim()
    .min(3, 'Contract name must be at least 3 characters')
    .max(120, 'Contract name must be 120 characters or fewer'),
  vendor: z.string({ required_error: 'Vendor is required' }).trim().min(1, 'Vendor is required'),
  reference: z
    .string({ required_error: 'Reference is required' })
    .trim()
    .min(1, 'Reference is required'),
  startDate: isoDateSchema,
  endDate: isoDateSchema,
  renewalDate: isoDateSchema,
  value: z
    .number({ invalid_type_error: 'Contract value must be a number' })
    .finite('Contract value must be a finite number')
    .min(0, 'Contract value must be 0 or more'),
  currency: z.string().trim().min(1, 'Currency is required').max(10).default('USD'),
  status: z
    .enum(CONTRACT_STATUSES, {
      errorMap: () => ({ message: `Status must be one of: ${CONTRACT_STATUSES.join(', ')}` }),
    })
    .default('Draft'),
  source: z
    .enum(SOURCES, {
      errorMap: () => ({ message: `Source must be one of: ${SOURCES.join(', ')}` }),
    })
    .default('Manual'),
  notes: z.string().trim().max(5000, 'Notes are too long').default(''),
};

export const createContractSchema = z
  .object(contractFields)
  .superRefine((data, ctx) => {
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

export const updateContractSchema = z
  .object({
    name: contractFields.name.optional(),
    vendor: contractFields.vendor.optional(),
    reference: contractFields.reference.optional(),
    startDate: contractFields.startDate.optional(),
    endDate: contractFields.endDate.optional(),
    renewalDate: contractFields.renewalDate.optional(),
    value: contractFields.value.optional(),
    currency: z.string().trim().min(1).max(10).optional(),
    status: z.enum(CONTRACT_STATUSES).optional(),
    source: z.enum(SOURCES).optional(),
    notes: z.string().trim().max(5000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'End date must be on or after the start date',
      });
    }
    if (data.startDate && data.renewalDate && data.renewalDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['renewalDate'],
        message: 'Renewal date must be on or after the start date',
      });
    }
  });

export type CreateContractInput = z.infer<typeof createContractSchema>;
export type UpdateContractInput = z.infer<typeof updateContractSchema>;
