import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '@mailer-lite/shared';
import { redis } from './redis.js';
import { logger } from './logger.js';
import type { ParseEmailJobData, StoreAttachmentJobData } from '@mailer-lite/shared';

// Email ingestion queue
export const emailIngestQueue = new Queue<ParseEmailJobData>(QUEUE_NAMES.EMAIL_INGEST, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: {
      count: 1000,
      age: 24 * 3600, // 24 hours
    },
    removeOnFail: {
      count: 5000,
      age: 7 * 24 * 3600, // 7 days
    },
  },
});

// Attachment storage queue
export const attachmentQueue = new Queue<StoreAttachmentJobData>(QUEUE_NAMES.ATTACHMENT_STORE, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true,
    removeOnFail: {
      count: 1000,
    },
  },
});

// Retention cleanup queue (only runs if enabled)
export const retentionQueue = new Queue(QUEUE_NAMES.RETENTION_CLEANUP, {
  connection: redis,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: true,
    removeOnFail: {
      count: 100,
    },
  },
});

export async function closeQueues() {
  await emailIngestQueue.close();
  await attachmentQueue.close();
  await retentionQueue.close();
  logger.info('Queues closed');
}

// Helper to enqueue a new email for processing
export async function enqueueEmail(data: ParseEmailJobData) {
  const jobId = `email-${data.recipient}-${Date.now()}`;
  return emailIngestQueue.add('parse-email', data, {
    jobId,
    priority: 1,
  });
}
