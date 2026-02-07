import { prisma } from '../lib/prisma.js';
import { deleteAttachment, deleteAttachments, getPresignedUrl } from '../lib/s3.js';
import { logger } from '../lib/logger.js';
import { LIMITS, ERROR_CODES } from '@mailer-lite/shared';
import type { MessageListItem, MessageDetail, MessageListResponse, AttachmentInfo } from '@mailer-lite/shared';

export class MessageError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'MessageError';
  }
}

function createPreview(text: string | null, html: string | null): string {
  const content = text || html?.replace(/<[^>]*>/g, '') || '';
  return content.slice(0, LIMITS.MESSAGE_PREVIEW_LENGTH).trim();
}

export async function listMessages(
  mailboxId: string,
  userId: string,
  page = 1,
  limit = LIMITS.DEFAULT_PAGE_SIZE,
  unreadOnly = false
): Promise<MessageListResponse> {
  // Verify mailbox ownership
  const mailbox = await prisma.mailbox.findFirst({
    where: { id: mailboxId, userId },
  });

  if (!mailbox) {
    throw new MessageError(ERROR_CODES.MAILBOX_NOT_FOUND, 'Mailbox not found', 404);
  }

  const where = {
    mailboxId,
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const [messages, total] = await Promise.all([
    prisma.message.findMany({
      where,
      orderBy: { receivedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        _count: {
          select: { attachments: true },
        },
      },
    }),
    prisma.message.count({ where }),
  ]);

  const items: MessageListItem[] = messages.map((m) => ({
    id: m.id,
    from: m.fromAddress,
    subject: m.subject,
    receivedAt: m.receivedAt.toISOString(),
    isRead: m.isRead,
    isStarred: m.isStarred,
    hasAttachments: m._count.attachments > 0,
    preview: createPreview(m.textBody, m.htmlBody),
  }));

  return {
    messages: items,
    total,
    page,
    limit,
    hasMore: page * limit < total,
  };
}

export async function getMessage(
  messageId: string,
  userId: string
): Promise<MessageDetail> {
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      mailbox: { userId },
    },
    include: {
      attachments: {
        select: {
          id: true,
          filename: true,
          contentType: true,
          sizeBytes: true,
        },
      },
    },
  });

  if (!message) {
    throw new MessageError(ERROR_CODES.MESSAGE_NOT_FOUND, 'Message not found', 404);
  }

  // Mark as read
  if (!message.isRead) {
    await prisma.message.update({
      where: { id: messageId },
      data: { isRead: true },
    });
  }

  return {
    id: message.id,
    mailboxId: message.mailboxId,
    messageIdHeader: message.messageIdHeader,
    from: message.fromAddress,
    to: message.toAddress,
    subject: message.subject,
    receivedAt: message.receivedAt.toISOString(),
    text: message.textBody,
    html: message.htmlBody,
    headers: message.rawHeadersJson as Record<string, string | string[]>,
    sizeBytes: message.sizeBytes,
    isRead: true,
    isStarred: message.isStarred,
    attachments: message.attachments.map((a) => ({
      id: a.id,
      filename: a.filename,
      contentType: a.contentType,
      sizeBytes: a.sizeBytes,
    })),
  };
}

export async function markMessageRead(
  messageId: string,
  userId: string,
  isRead: boolean
): Promise<void> {
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      mailbox: { userId },
    },
  });

  if (!message) {
    throw new MessageError(ERROR_CODES.MESSAGE_NOT_FOUND, 'Message not found', 404);
  }

  await prisma.message.update({
    where: { id: messageId },
    data: { isRead },
  });
}

export async function toggleMessageStar(
  messageId: string,
  userId: string
): Promise<boolean> {
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      mailbox: { userId },
    },
  });

  if (!message) {
    throw new MessageError(ERROR_CODES.MESSAGE_NOT_FOUND, 'Message not found', 404);
  }

  const updated = await prisma.message.update({
    where: { id: messageId },
    data: { isStarred: !message.isStarred },
  });

  return updated.isStarred;
}

export async function deleteMessage(messageId: string, userId: string): Promise<void> {
  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      mailbox: { userId },
    },
    include: {
      attachments: {
        select: { storageKey: true },
      },
    },
  });

  if (!message) {
    throw new MessageError(ERROR_CODES.MESSAGE_NOT_FOUND, 'Message not found', 404);
  }

  // Delete attachments from S3
  if (message.attachments.length > 0) {
    try {
      await deleteAttachments(message.attachments.map((a) => a.storageKey));
    } catch (error) {
      logger.error(error, 'Failed to delete attachments from S3');
    }
  }

  // Delete message (cascade deletes attachments in DB)
  await prisma.message.delete({ where: { id: messageId } });

  logger.info({ messageId }, 'Message deleted');
}

export async function getAttachmentDownloadUrl(
  attachmentId: string,
  userId: string
): Promise<{ url: string; filename: string; contentType: string }> {
  const attachment = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      message: {
        mailbox: { userId },
      },
    },
  });

  if (!attachment) {
    throw new MessageError(ERROR_CODES.ATTACHMENT_NOT_FOUND, 'Attachment not found', 404);
  }

  const url = await getPresignedUrl(attachment.storageKey, 3600); // 1 hour

  return {
    url,
    filename: attachment.filename,
    contentType: attachment.contentType,
  };
}

export async function searchMessages(
  userId: string,
  query: string,
  mailboxId?: string,
  page = 1,
  limit = LIMITS.DEFAULT_PAGE_SIZE
): Promise<MessageListResponse> {
  const where = {
    mailbox: {
      userId,
      ...(mailboxId ? { id: mailboxId } : {}),
    },
    OR: [
      { subject: { contains: query, mode: 'insensitive' as const } },
      { fromAddress: { contains: query, mode: 'insensitive' as const } },
      { textBody: { contains: query, mode: 'insensitive' as const } },
    ],
  };

  const [messages, total] = await Promise.all([
    prisma.message.findMany({
      where,
      orderBy: { receivedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        _count: {
          select: { attachments: true },
        },
      },
    }),
    prisma.message.count({ where }),
  ]);

  const items: MessageListItem[] = messages.map((m) => ({
    id: m.id,
    from: m.fromAddress,
    subject: m.subject,
    receivedAt: m.receivedAt.toISOString(),
    isRead: m.isRead,
    isStarred: m.isStarred,
    hasAttachments: m._count.attachments > 0,
    preview: createPreview(m.textBody, m.htmlBody),
  }));

  return {
    messages: items,
    total,
    page,
    limit,
    hasMore: page * limit < total,
  };
}
