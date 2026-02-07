import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';
import { deleteAttachments } from '../lib/s3.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';
import type { RetentionCleanupJobData } from '@mailer-lite/shared';

/**
 * Retention cleanup job.
 *
 * IMPORTANT: This is DISABLED by default (RETENTION_ENABLED=false).
 * Messages are NOT automatically deleted unless explicitly configured.
 *
 * This job only runs if:
 * 1. RETENTION_ENABLED=true in environment
 * 2. The scheduled job is manually triggered or scheduled
 *
 * When enabled, it deletes messages older than RETENTION_DAYS.
 */
export async function processRetentionCleanup(job: Job<RetentionCleanupJobData>) {
  const { dryRun } = job.data;

  // CRITICAL: Check if retention is enabled
  if (!config.RETENTION_ENABLED) {
    logger.info('Retention cleanup is DISABLED. No messages will be deleted.');
    return { status: 'disabled', deleted: 0 };
  }

  // Also check database config
  const dbConfig = await prisma.systemConfig.findUnique({
    where: { key: 'retention' },
  });

  const retentionConfig = dbConfig?.value as { enabled: boolean; days: number } | undefined;

  if (!retentionConfig?.enabled) {
    logger.info('Retention cleanup is disabled in database config. No messages will be deleted.');
    return { status: 'disabled', deleted: 0 };
  }

  const retentionDays = retentionConfig.days || config.RETENTION_DAYS;
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

  logger.info(
    { cutoffDate, retentionDays, dryRun },
    'Starting retention cleanup'
  );

  // Find messages to delete
  const messagesToDelete = await prisma.message.findMany({
    where: {
      receivedAt: { lt: cutoffDate },
    },
    select: {
      id: true,
      mailboxId: true,
      attachments: {
        select: { storageKey: true },
      },
    },
    take: 1000, // Process in batches
  });

  if (messagesToDelete.length === 0) {
    logger.info('No messages to delete');
    return { status: 'complete', deleted: 0 };
  }

  logger.info({ count: messagesToDelete.length }, 'Found messages to delete');

  if (dryRun) {
    logger.info('Dry run - not actually deleting');
    return { status: 'dry_run', wouldDelete: messagesToDelete.length };
  }

  // Collect all attachment keys
  const attachmentKeys = messagesToDelete.flatMap((m) =>
    m.attachments.map((a) => a.storageKey)
  );

  // Delete attachments from S3
  if (attachmentKeys.length > 0) {
    try {
      await deleteAttachments(attachmentKeys);
      logger.info({ count: attachmentKeys.length }, 'Deleted attachments from S3');
    } catch (error) {
      logger.error(error, 'Failed to delete some attachments from S3');
      // Continue with database deletion
    }
  }

  // Delete messages from database (cascade deletes attachments)
  const result = await prisma.message.deleteMany({
    where: {
      id: { in: messagesToDelete.map((m) => m.id) },
    },
  });

  logger.info({ deleted: result.count }, 'Retention cleanup complete');

  return { status: 'complete', deleted: result.count };
}
