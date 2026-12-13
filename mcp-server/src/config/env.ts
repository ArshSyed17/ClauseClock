import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((val) => {
    const u = new URL(val);
    return u.protocol === 'http:' || u.protocol === 'https:';
  }, 'URL must use http:// or https://')
  .transform((val) => val.replace(/\/+$/, ''));

const optionalPublicUrlSchema = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  httpUrlSchema
    .refine((val) => {
      const u = new URL(val);
      return !u.search && !u.hash;
    }, 'MCP_PUBLIC_URL must not contain query parameters or fragments')
    .optional(),
);

const optionalNonEmpty = (minLen: number, message: string) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().min(minLen, message).optional(),
  );

const rawBaseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  BACKEND_URL: httpUrlSchema.default('http://localhost:5000'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  ALLOWED_ORIGINS: z.string().trim().optional(),
  MCP_INTERNAL_SECRET: optionalNonEmpty(16, 'MCP_INTERNAL_SECRET must be at least 16 characters'),
  MCP_PUBLIC_URL: optionalPublicUrlSchema,
  MCP_OAUTH_PASSCODE: optionalNonEmpty(12, 'MCP_OAUTH_PASSCODE must be at least 12 characters'),
  MCP_OAUTH_SIGNING_SECRET: optionalNonEmpty(
    32,
    'MCP_OAUTH_SIGNING_SECRET must be at least 32 characters',
  ),
  MCP_CLIENT_TOKEN: optionalNonEmpty(24, 'MCP_CLIENT_TOKEN must be at least 24 characters'),
});

type RawEnv = z.infer<typeof rawBaseEnvSchema>;

function validateCommonEnv(data: RawEnv, ctx: z.RefinementCtx): void {
  const oauthFields = [
    data.MCP_PUBLIC_URL,
    data.MCP_OAUTH_PASSCODE,
    data.MCP_OAUTH_SIGNING_SECRET,
  ];
  const someOauth = oauthFields.some(Boolean);
  const allOauth = oauthFields.every(Boolean);

  if (someOauth && !allOauth) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['MCP_PUBLIC_URL'],
      message:
        'When enabling OAuth 2.1, MCP_PUBLIC_URL, MCP_OAUTH_PASSCODE, and MCP_OAUTH_SIGNING_SECRET must all be set',
    });
  }

  if (data.MCP_INTERNAL_SECRET) {
    if (data.MCP_CLIENT_TOKEN && data.MCP_CLIENT_TOKEN === data.MCP_INTERNAL_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_CLIENT_TOKEN'],
        message: 'MCP_CLIENT_TOKEN must be separate from MCP_INTERNAL_SECRET',
      });
    }
    if (data.MCP_OAUTH_PASSCODE && data.MCP_OAUTH_PASSCODE === data.MCP_INTERNAL_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_OAUTH_PASSCODE'],
        message: 'MCP_OAUTH_PASSCODE must be separate from MCP_INTERNAL_SECRET',
      });
    }
    if (
      data.MCP_OAUTH_SIGNING_SECRET &&
      data.MCP_OAUTH_SIGNING_SECRET === data.MCP_INTERNAL_SECRET
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_OAUTH_SIGNING_SECRET'],
        message: 'MCP_OAUTH_SIGNING_SECRET must be separate from MCP_INTERNAL_SECRET',
      });
    }
  }
}

const baseEnvSchema = rawBaseEnvSchema.superRefine(validateCommonEnv);

const serverEnvSchema = rawBaseEnvSchema
  .extend({
    MCP_INTERNAL_SECRET: z
      .string({ required_error: 'MCP_INTERNAL_SECRET is required in mcp-server/.env' })
      .trim()
      .min(16, 'MCP_INTERNAL_SECRET must be at least 16 characters'),
  })
  .superRefine((data, ctx) => {
    validateCommonEnv(data, ctx);
    const hasOAuth = Boolean(
      data.MCP_PUBLIC_URL && data.MCP_OAUTH_PASSCODE && data.MCP_OAUTH_SIGNING_SECRET,
    );
    const hasBearer = Boolean(data.MCP_CLIENT_TOKEN);

    if (data.NODE_ENV === 'production' && !hasOAuth && !hasBearer) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MCP_CLIENT_TOKEN'],
        message:
          'Production MCP server requires public client auth: configure OAuth 2.1 (MCP_PUBLIC_URL, MCP_OAUTH_PASSCODE, MCP_OAUTH_SIGNING_SECRET) or MCP_CLIENT_TOKEN',
      });
    }

    if (data.NODE_ENV === 'production' && data.MCP_PUBLIC_URL) {
      const protocol = new URL(data.MCP_PUBLIC_URL).protocol;
      if (protocol !== 'https:') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MCP_PUBLIC_URL'],
          message: 'MCP_PUBLIC_URL must use https:// in production',
        });
      }
    }
  });

export type McpAppEnv = z.infer<typeof baseEnvSchema>;
export type McpServerEnv = z.infer<typeof serverEnvSchema>;

export function getMcpAppEnv(): McpAppEnv {
  const parsed = baseEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid MCP environment configuration: ${details}`);
  }
  return parsed.data;
}

export function getMcpServerEnv(): McpServerEnv {
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid MCP environment configuration: ${details}`);
  }
  return parsed.data;
}
