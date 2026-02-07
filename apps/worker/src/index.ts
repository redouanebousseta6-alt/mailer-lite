import { Worker } from 'bullmq';
import { QUEUE_NAMES } from '@mailer-lite/shared';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { redis, disconnectRedis } from './lib/redis.js';
import { connectDatabase, disconnectDatabase } from './lib/prisma.js';
import { ensureBucket } from './lib/s3.js';
import { processEmail } from './jobs/parse-email.job.js';
import { processRetentionCleanup } from './jobs/retention-cleanup.job.js';
import type { ParseEmailJobData, RetentionCleanupJobData } from '@mailer-lite/shared';

// Email ingestion worker
const emailWorker = new Worker<ParseEmailJobData>(
  QUEUE_NAMES.EMAIL_INGEST,
  processEmail,
  {
    connection: redis,
    concurrency: config.WORKER_CONCURRENCY,
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  }
);

emailWorker.on('completed', (job, result) => {
  logger.info({ jobId: job.id, result }, 'Email job completed');
});

emailWorker.on('failed', (job, error) => {
  logger.error({ jobId: job?.id, error: error.message }, 'Email job failed');
});

emailWorker.on('error', (error) => {
  logger.error(error, 'Email worker error');
});

// Retention cleanup worker (only if enabled)
let retentionWorker: Worker<RetentionCleanupJobData> | null = null;

if (config.RETENTION_ENABLED) {
  retentionWorker = new Worker<RetentionCleanupJobData>(
    QUEUE_NAMES.RETENTION_CLEANUP,
    processRetentionCleanup,
    {
      connection: redis,
      concurrency: 1,
    }
  );

  retentionWorker.on('completed', (job, result) => {
    logger.info({ jobId: job.id, result }, 'Retention cleanup completed');
  });

  retentionWorker.on('failed', (job, error) => {
    logger.error({ jobId: job?.id, error: error.message }, 'Retention cleanup failed');
  });

  logger.info('Retention cleanup worker started (enabled)');
} else {
  logger.info('Retention cleanup worker NOT started (disabled by default)');
}

// Graceful shutdown
const shutdown = async (signal: string) => {
  logger.info({ signal }, 'Shutting down worker...');

  await emailWorker.close();
  if (retentionWorker) {
    await retentionWorker.close();
  }
  await disconnectRedis();
  await disconnectDatabase();

  logger.info('Worker shutdown complete');
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start worker
async function start() {
  try {
    await connectDatabase();
    await ensureBucket();

    logger.info(
      { concurrency: config.WORKER_CONCURRENCY },
      'Worker started'
    );
  } catch (error) {
    logger.error(error, 'Failed to start worker');
    process.exit(1);
  }
}

start();
