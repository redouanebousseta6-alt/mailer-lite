import type { FastifyInstance } from 'fastify';
import { blockedSenderSchema, retentionConfigSchema } from '@mailer-lite/shared';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { logger } from '../lib/logger.js';

export async function adminRoutes(fastify: FastifyInstance) {
  // All admin routes require authentication and admin role
  fastify.addHook('preHandler', authenticate);
  fastify.addHook('preHandler', requireAdmin);

  // ============================================
  // BLOCKED SENDERS
  // ============================================

  // List blocked senders
  fastify.get('/admin/blocked-senders', async (request, reply) => {
    const blockedSenders = await prisma.blockedSender.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        creator: {
          select: { email: true },
        },
      },
    });

    return reply.send({
      success: true,
      data: { blockedSenders },
    });
  });

  // Add blocked sender
  fastify.post('/admin/blocked-senders', async (request, reply) => {
    const validation = blockedSenderSchema.safeParse(request.body);

    if (!validation.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: validation.error.format(),
        },
      });
    }

    const { pattern, type, reason } = validation.data;

    // Check for duplicate
    const existing = await prisma.blockedSender.findFirst({
      where: { pattern, type },
    });

    if (existing) {
      return reply.status(409).send({
        success: false,
        error: { code: 'ALREADY_EXISTS', message: 'Pattern already blocked' },
      });
    }

    const blockedSender = await prisma.blockedSender.create({
      data: {
        pattern: pattern.toLowerCase(),
        type,
        reason,
        createdBy: request.user!.sub,
      },
    });

    logger.info({ pattern, type }, 'Added blocked sender');

    return reply.status(201).send({
      success: true,
      data: { blockedSender },
    });
  });

  // Remove blocked sender
  fastify.delete('/admin/blocked-senders/:id', async (request, reply) => {
    const { id } = request.params as { id: string };

    const blockedSender = await prisma.blockedSender.findUnique({
      where: { id },
    });

    if (!blockedSender) {
      return reply.status(404).send({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Blocked sender not found' },
      });
    }

    await prisma.blockedSender.delete({ where: { id } });

    logger.info({ id, pattern: blockedSender.pattern }, 'Removed blocked sender');

    return reply.status(204).send();
  });

  // ============================================
  // RETENTION CONFIG
  // ============================================

  // Get retention config
  fastify.get('/admin/retention', async (request, reply) => {
    const config = await prisma.systemConfig.findUnique({
      where: { key: 'retention' },
    });

    const retentionConfig = (config?.value as { enabled: boolean; days: number }) || {
      enabled: false,
      days: 365,
    };

    return reply.send({
      success: true,
      data: { retention: retentionConfig },
    });
  });

  // Update retention config
  fastify.put('/admin/retention', async (request, reply) => {
    const validation = retentionConfigSchema.safeParse(request.body);

    if (!validation.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: validation.error.format(),
        },
      });
    }

    const { enabled, days } = validation.data;

    // IMPORTANT: Log this change as it affects data retention
    logger.warn(
      { enabled, days, updatedBy: request.user!.sub },
      'Retention config updated'
    );

    const config = await prisma.systemConfig.upsert({
      where: { key: 'retention' },
      update: {
        value: { enabled, days: days || 365 },
      },
      create: {
        key: 'retention',
        value: { enabled, days: days || 365 },
      },
    });

    return reply.send({
      success: true,
      data: { retention: config.value },
    });
  });

  // ============================================
  // SYSTEM STATS
  // ============================================

  fastify.get('/admin/stats', async (request, reply) => {
    const [userCount, mailboxCount, messageCount, attachmentCount] = await Promise.all([
      prisma.user.count(),
      prisma.mailbox.count(),
      prisma.message.count(),
      prisma.attachment.count(),
    ]);

    // Get storage usage (approximate from attachment sizes)
    const storageResult = await prisma.attachment.aggregate({
      _sum: { sizeBytes: true },
    });

    return reply.send({
      success: true,
      data: {
        stats: {
          users: userCount,
          mailboxes: mailboxCount,
          messages: messageCount,
          attachments: attachmentCount,
          storageBytesUsed: storageResult._sum.sizeBytes || 0,
        },
      },
    });
  });
}
