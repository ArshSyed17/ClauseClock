import { z } from 'zod';

const notificationsUpdateSchema = z
  .object({
    emailDigest: z.boolean().optional(),
    dueSoon: z.boolean().optional(),
    overdue: z.boolean().optional(),
    renewals: z.boolean().optional(),
    mcpActivity: z.boolean().optional(),
    reminderLeadDays: z
      .number({ invalid_type_error: 'Reminder lead days must be a number' })
      .int('Reminder lead days must be a whole number')
      .min(1, 'Reminder lead days must be at least 1')
      .max(365, 'Reminder lead days must be 365 or fewer')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Notifications update cannot be empty',
  });

export const updateSettingsSchema = z
  .object({
    workspaceName: z.string().trim().min(1, 'Workspace name is required').max(120).optional(),
    industry: z.string().trim().max(120).optional(),
    timezone: z.string().trim().min(1, 'Timezone is required').max(100).optional(),
    fiscalYearStart: z.string().trim().min(1, 'Fiscal year start is required').max(40).optional(),
    profileName: z.string().trim().min(1, 'Name is required').max(120).optional(),
    profileEmail: z.string().trim().email('Enter a valid email address').optional(),
    profileRole: z.string().trim().min(1).max(80).optional(),
    profileTitle: z.string().trim().max(120).optional(),
    notifications: notificationsUpdateSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one setting field must be provided',
  });

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
