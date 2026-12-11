import { z } from 'zod';
import { CATEGORIES, OBLIGATION_STATUSES, PRIORITIES, SOURCES } from '../types/domain';
import { isoDateSchema, objectIdSchema, optionalIsoDateSchema } from './common';

const obligationFields = {
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(120, 'Title must be 120 characters or fewer'),
  description: z.string().trim().max(5000, 'Description is too long').default(''),
  contractId: objectIdSchema,
  vendor: z.string({ required_error: 'Vendor is required' }).trim().min(1, 'Vendor is required'),
  category: z.enum(CATEGORIES, {
    errorMap: () => ({ message: `Category must be one of: ${CATEGORIES.join(', ')}` }),
  }),
  dueDate: isoDateSchema,
  reminderDate: optionalIsoDateSchema.default(''),
  priority: z
    .enum(PRIORITIES, {
      errorMap: () => ({ message: `Priority must be one of: ${PRIORITIES.join(', ')}` }),
    })
    .default('Medium'),
  status: z
    .enum(OBLIGATION_STATUSES, {
      errorMap: () => ({ message: `Status must be one of: ${OBLIGATION_STATUSES.join(', ')}` }),
    })
    .default('Pending'),
  assignee: z
    .string({ required_error: 'Assigned person is required' })
    .trim()
    .min(1, 'Assigned person is required'),
  source: z
    .enum(SOURCES, {
      errorMap: () => ({ message: `Source must be one of: ${SOURCES.join(', ')}` }),
    })
    .default('Manual'),
};

export const createObligationSchema = z
  .object(obligationFields)
  .superRefine((data, ctx) => {
    if (data.reminderDate && data.reminderDate > data.dueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reminderDate'],
        message: 'Reminder must be on or before the due date',
      });
    }
  });

export const updateObligationSchema = z
  .object({
    title: obligationFields.title.optional(),
    description: z.string().trim().max(5000, 'Description is too long').optional(),
    contractId: obligationFields.contractId.optional(),
    vendor: obligationFields.vendor.optional(),
    category: obligationFields.category.optional(),
    dueDate: obligationFields.dueDate.optional(),
    reminderDate: optionalIsoDateSchema.optional(),
    priority: z.enum(PRIORITIES).optional(),
    status: z.enum(OBLIGATION_STATUSES).optional(),
    assignee: obligationFields.assignee.optional(),
    source: z.enum(SOURCES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  })
  .superRefine((data, ctx) => {
    if (data.reminderDate && data.dueDate && data.reminderDate > data.dueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reminderDate'],
        message: 'Reminder must be on or before the due date',
      });
    }
  });

export type CreateObligationInput = z.infer<typeof createObligationSchema>;
export type UpdateObligationInput = z.infer<typeof updateObligationSchema>;
