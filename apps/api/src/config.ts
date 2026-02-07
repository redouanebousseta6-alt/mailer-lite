import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  // Server
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_HOST: z.string().default('0.0.0.0'),
  API_PORT: z.coerce.number().default(3001),
  API_URL: z.string().default('http://localhost:3001'),

  // Database
  DATABASE_URL: z.string(),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // S3/MinIO
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_ACCESS_KEY: z.string(),
  S3_SECRET_KEY: z.string(),
  S3_BUCKET: z.string().default('mailer-attachments'),
  S3_REGION: z.string().default('us-east-1'),

  // Mail domains (comma-separated)
  MAIL_DOMAINS: z.string().transform((s) => s.split(',').map((d) => d.trim().toLowerCase())),

  // Rate limiting
  RATE_LIMIT_AUTH_PER_MINUTE: z.coerce.number().default(10),
  RATE_LIMIT_MAILBOX_CREATE_PER_DAY: z.coerce.number().default(10),
  RATE_LIMIT_MESSAGE_LIST_PER_MINUTE: z.coerce.number().default(60),

  // Inbound controls
  MAX_MESSAGE_SIZE_MB: z.coerce.number().default(15),
  MAX_ATTACHMENT_SIZE_MB: z.coerce.number().default(10),
  MAX_ATTACHMENTS_PER_MESSAGE: z.coerce.number().default(20),

  // Retention (disabled by default - CRITICAL: no auto-delete)
  RETENTION_ENABLED: z.coerce.boolean().default(false),
  RETENTION_DAYS: z.coerce.number().default(365),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

function loadConfig() {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('❌ Invalid environment variables:');
    console.error(result.error.format());
    process.exit(1);
  }

  return result.data;
}

export const config = loadConfig();

export type Config = typeof config;
