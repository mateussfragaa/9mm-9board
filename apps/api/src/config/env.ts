import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalEmail = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().email().toLowerCase().optional(),
);

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(3333),
    API_HOST: z.string().min(1).default('0.0.0.0'),
    CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    WEB_APP_URL: z.string().url().default('http://localhost:5173'),
    DATABASE_URL: optionalNonEmptyString,
    SLACK_CLIENT_ID: optionalNonEmptyString,
    SLACK_CLIENT_SECRET: optionalNonEmptyString,
    SLACK_REDIRECT_URI: z.string().url().default('http://localhost:3333/auth/slack/callback'),
    ALLOWED_EMAIL_DOMAINS: z
      .string()
      .default('9mm.com.br')
      .transform((value) =>
        value
          .split(',')
          .map((domain) => domain.trim().toLowerCase())
          .filter((domain) => domain.length > 0),
      )
      .refine((domains) => domains.length > 0, {
        message: 'ALLOWED_EMAIL_DOMAINS deve conter ao menos um domínio válido.',
      }),
    INITIAL_ADMIN_EMAIL: optionalEmail,
    SESSION_SECRET: z
      .string()
      .min(16, 'SESSION_SECRET deve ter pelo menos 16 caracteres.')
      .default('dev_session_secret_change_in_production'),
  })
  .superRefine((env, ctx) => {
    if (
      env.NODE_ENV === 'production' &&
      env.SESSION_SECRET === 'dev_session_secret_change_in_production'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET padrão não pode ser usado em produção.',
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(): Env {
  const rootEnvPath = resolve(import.meta.dirname, '../../../../.env');
  if (existsSync(rootEnvPath)) {
    process.loadEnvFile(rootEnvPath);
  }
  return EnvSchema.parse(process.env);
}
