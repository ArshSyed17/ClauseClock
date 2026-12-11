import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_URL: z.string().trim().min(1, 'FRONTEND_URL is required').default('http://localhost:5173'),
  MONGODB_URI: z.string().trim().optional(),
  MCP_INTERNAL_SECRET: z
    .string()
    .trim()
    .min(16, 'MCP_INTERNAL_SECRET must be at least 16 characters')
    .optional(),
});

const serverEnvSchema = baseEnvSchema
  .extend({
    MONGODB_URI: z
      .string({ required_error: 'MONGODB_URI is required in backend/.env' })
      .trim()
      .min(1, 'MONGODB_URI is required in backend/.env')
      .refine(
        (val) => val.startsWith('mongodb://') || val.startsWith('mongodb+srv://'),
        'MONGODB_URI must be a valid mongodb:// or mongodb+srv:// connection string',
      ),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.MCP_INTERNAL_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_INTERNAL_SECRET'],
        message: 'MCP_INTERNAL_SECRET is required in production',
      });
    }
  });

export type AppEnv = z.infer<typeof baseEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getAppEnv(): AppEnv {
  const parsed = baseEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
