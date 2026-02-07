import type { FastifyInstance } from 'fastify';
import { createMailboxSchema, updateMailboxSchema, mailboxIdParamSchema } from '@mailer-lite/shared';
import {
  createMailbox,
  listMailboxes,
  getMailbox,
  updateMailbox,
  deleteMailbox,
  MailboxError,
} from '../services/mailbox.service.js';
import { authenticate } from '../middleware/auth.js';
import { config } from '../config.js';

export async function mailboxRoutes(fastify: FastifyInstance) {
  // All mailbox routes require authentication
  fastify.addHook('preHandler', authenticate);

  // List mailboxes
  fastify.get('/mailboxes', async (request, reply) => {
    const mailboxes = await listMailboxes(request.user!.sub);

    return reply.send({
      success: true,
      data: { mailboxes },
    });
  });

  // Get available domains
  fastify.get('/mailboxes/domains', async (request, reply) => {
    return reply.send({
      success: true,
      data: { domains: config.MAIL_DOMAINS },
    });
  });

  // Create mailbox
  fastify.post('/mailboxes', async (request, reply) => {
    const validation = createMailboxSchema.safeParse(request.body);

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

    try {
      const mailbox = await createMailbox(
        request.user!.sub,
        validation.data.domain,
        validation.data.label,
        validation.data.customAlias
      );

      return reply.status(201).send({
        success: true,
        data: { mailbox },
      });
    } catch (error) {
      if (error instanceof MailboxError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Get single mailbox
  fastify.get('/mailboxes/:id', async (request, reply) => {
    const paramValidation = mailboxIdParamSchema.safeParse(request.params);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid mailbox ID' },
      });
    }

    try {
      const mailbox = await getMailbox(paramValidation.data.id, request.user!.sub);

      return reply.send({
        success: true,
        data: { mailbox },
      });
    } catch (error) {
      if (error instanceof MailboxError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Update mailbox
  fastify.patch('/mailboxes/:id', async (request, reply) => {
    const paramValidation = mailboxIdParamSchema.safeParse(request.params);
    const bodyValidation = updateMailboxSchema.safeParse(request.body);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid mailbox ID' },
      });
    }

    if (!bodyValidation.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: bodyValidation.error.format(),
        },
      });
    }

    try {
      const mailbox = await updateMailbox(
        paramValidation.data.id,
        request.user!.sub,
        bodyValidation.data.label
      );

      return reply.send({
        success: true,
        data: { mailbox },
      });
    } catch (error) {
      if (error instanceof MailboxError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Delete mailbox
  fastify.delete('/mailboxes/:id', async (request, reply) => {
    const paramValidation = mailboxIdParamSchema.safeParse(request.params);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid mailbox ID' },
      });
    }

    try {
      await deleteMailbox(paramValidation.data.id, request.user!.sub, true);

      return reply.status(204).send();
    } catch (error) {
      if (error instanceof MailboxError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });
}
