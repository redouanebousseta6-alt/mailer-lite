import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Database
  DATABASE_URL: z.string(),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // S3/MinIO
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_ACCESS_KEY: z.string(),
  S3_SECRET_KEY: z.string(),
  S3_BUCKET: z.string().default('mailer-attachments'),
  S3_REGION: z.string().default('us-east-1'),

  // Inbound controls
  MAX_MESSAGE_SIZE_MB: z.coerce.number().default(15),
  MAX_ATTACHMENT_SIZE_MB: z.coerce.number().default(10),
  MAX_ATTACHMENTS_PER_MESSAGE: z.coerce.number().default(20),

  // Retention (disabled by default - CRITICAL: no auto-delete)
  RETENTION_ENABLED: z.coerce.boolean().default(false),
  RETENTION_DAYS: z.coerce.number().default(365),

  // Worker settings
  WORKER_CONCURRENCY: z.coerce.number().default(5),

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
