import type { FastifyInstance } from 'fastify';
import {
  mailboxIdParamSchema,
  messageIdParamSchema,
  attachmentIdParamSchema,
  listMessagesQuerySchema,
  markReadSchema,
  searchMessagesSchema,
} from '@mailer-lite/shared';
import {
  listMessages,
  getMessage,
  markMessageRead,
  toggleMessageStar,
  deleteMessage,
  getAttachmentDownloadUrl,
  searchMessages,
  MessageError,
} from '../services/message.service.js';
import { authenticate } from '../middleware/auth.js';

export async function messageRoutes(fastify: FastifyInstance) {
  // All message routes require authentication
  fastify.addHook('preHandler', authenticate);

  // List messages in mailbox
  fastify.get('/mailboxes/:id/messages', async (request, reply) => {
    const paramValidation = mailboxIdParamSchema.safeParse(request.params);
    const queryValidation = listMessagesQuerySchema.safeParse(request.query);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid mailbox ID' },
      });
    }

    if (!queryValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid query parameters' },
      });
    }

    try {
      const result = await listMessages(
        paramValidation.data.id,
        request.user!.sub,
        queryValidation.data.page,
        queryValidation.data.limit,
        queryValidation.data.unreadOnly
      );

      return reply.send({
        success: true,
        data: result,
      });
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Search messages
  fastify.get('/messages/search', async (request, reply) => {
    const queryValidation = searchMessagesSchema.safeParse(request.query);

    if (!queryValidation.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid search parameters',
          details: queryValidation.error.format(),
        },
      });
    }

    try {
      const result = await searchMessages(
        request.user!.sub,
        queryValidation.data.query,
        queryValidation.data.mailboxId,
        queryValidation.data.page,
        queryValidation.data.limit
      );

      return reply.send({
        success: true,
        data: result,
      });
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Get single message
  fastify.get('/messages/:messageId', async (request, reply) => {
    const paramValidation = messageIdParamSchema.safeParse(request.params);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid message ID' },
      });
    }

    try {
      const message = await getMessage(paramValidation.data.messageId, request.user!.sub);

      return reply.send({
        success: true,
        data: { message },
      });
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Mark message read/unread
  fastify.patch('/messages/:messageId/read', async (request, reply) => {
    const paramValidation = messageIdParamSchema.safeParse(request.params);
    const bodyValidation = markReadSchema.safeParse(request.body);

    if (!paramValidation.success || !bodyValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid input' },
      });
    }

    try {
      await markMessageRead(
        paramValidation.data.messageId,
        request.user!.sub,
        bodyValidation.data.isRead
      );

      return reply.send({
        success: true,
        data: { isRead: bodyValidation.data.isRead },
      });
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Toggle star
  fastify.post('/messages/:messageId/star', async (request, reply) => {
    const paramValidation = messageIdParamSchema.safeParse(request.params);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid message ID' },
      });
    }

    try {
      const isStarred = await toggleMessageStar(paramValidation.data.messageId, request.user!.sub);

      return reply.send({
        success: true,
        data: { isStarred },
      });
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Delete message
  fastify.delete('/messages/:messageId', async (request, reply) => {
    const paramValidation = messageIdParamSchema.safeParse(request.params);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid message ID' },
      });
    }

    try {
      await deleteMessage(paramValidation.data.messageId, request.user!.sub);

      return reply.status(204).send();
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Get attachment download URL
  fastify.get('/attachments/:attachmentId/download', async (request, reply) => {
    const paramValidation = attachmentIdParamSchema.safeParse(request.params);

    if (!paramValidation.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid attachment ID' },
      });
    }

    try {
      const result = await getAttachmentDownloadUrl(
        paramValidation.data.attachmentId,
        request.user!.sub
      );

      return reply.send({
        success: true,
        data: result,
      });
    } catch (error) {
      if (error instanceof MessageError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });
}
