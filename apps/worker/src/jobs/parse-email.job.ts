import { Job } from 'bullmq';
import { simpleParser, type ParsedMail, type Attachment } from 'mailparser';
import { nanoid } from 'nanoid';
import { prisma } from '../lib/prisma.js';
import { uploadAttachment } from '../lib/s3.js';
import { publishNewMessage } from '../lib/redis.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';
import {
  BLOCKED_EXTENSIONS,
  ALLOWED_CONTENT_TYPES,
  LIMITS,
} from '@mailer-lite/shared';
import type { ParseEmailJobData, MessageListItem } from '@mailer-lite/shared';

function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot === -1) return '';
  return filename.slice(lastDot).toLowerCase();
}

function isAttachmentAllowed(attachment: Attachment): boolean {
  // Check extension
  const ext = getFileExtension(attachment.filename || '');
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return false;
  }

  // Check content type (if available)
  if (attachment.contentType && !ALLOWED_CONTENT_TYPES.has(attachment.contentType)) {
    // Allow if no extension but seems safe
    if (attachment.contentType.startsWith('text/') || attachment.contentType.startsWith('image/')) {
      return true;
    }
    return false;
  }

  return true;
}

function createPreview(text: string | null, html: string | null): string {
  const content = text || html?.replace(/<[^>]*>/g, '') || '';
  return content.slice(0, LIMITS.MESSAGE_PREVIEW_LENGTH).trim();
}

export async function processEmail(job: Job<ParseEmailJobData>) {
  const { recipient, sender, rawMessage, receivedAt, sourceIp, size } = job.data;

  logger.info({ recipient, sender, size, jobId: job.id }, 'Processing email');

  // Check message size
  if (size > config.MAX_MESSAGE_SIZE_MB * 1024 * 1024) {
    logger.warn({ recipient, size }, 'Message too large, rejecting');
    throw new Error('Message exceeds maximum size');
  }

  // Find mailbox by recipient address
  const [address, domain] = recipient.toLowerCase().split('@');
  const mailbox = await prisma.mailbox.findUnique({
    where: { address_domain: { address, domain } },
    include: { user: true },
  });

  if (!mailbox) {
    logger.warn({ recipient }, 'Mailbox not found');
    throw new Error('Recipient mailbox not found');
  }

  if (mailbox.isBlocked) {
    logger.warn({ recipient, mailboxId: mailbox.id }, 'Mailbox is blocked');
    throw new Error('Mailbox is blocked');
  }

  // Check if sender is blocked
  const blockedSender = await prisma.blockedSender.findFirst({
    where: {
      OR: [
        { type: 'address', pattern: sender.toLowerCase() },
        {
          type: 'domain',
          pattern: sender.toLowerCase().split('@')[1] || '',
        },
      ],
    },
  });

  if (blockedSender) {
    logger.warn({ sender, blockedPattern: blockedSender.pattern }, 'Sender is blocked');
    throw new Error('Sender is blocked');
  }

  // Decode and parse email
  const rawBuffer = Buffer.from(rawMessage, 'base64');
  let parsed: ParsedMail;

  try {
    parsed = await simpleParser(rawBuffer);
  } catch (error) {
    logger.error(error, 'Failed to parse email');
    throw error;
  }

  // Extract message-id for deduplication
  const messageIdHeader = parsed.messageId || null;

  // Check for duplicate (same message-id + mailbox)
  if (messageIdHeader) {
    const existing = await prisma.message.findFirst({
      where: {
        mailboxId: mailbox.id,
        messageIdHeader,
      },
    });

    if (existing) {
      logger.info({ messageIdHeader, mailboxId: mailbox.id }, 'Duplicate message, skipping');
      return { status: 'duplicate', messageId: existing.id };
    }
  }

  // Extract headers (sanitized)
  const rawHeaders: Record<string, string | string[]> = {};
  if (parsed.headers) {
    for (const [key, value] of parsed.headers) {
      // Skip sensitive headers
      if (['received', 'dkim-signature', 'arc-seal', 'arc-message-signature'].includes(key.toLowerCase())) {
        continue;
      }
      rawHeaders[key] = value as string | string[];
    }
  }

  // Create message
  const message = await prisma.message.create({
    data: {
      mailboxId: mailbox.id,
      messageIdHeader,
      fromAddress: parsed.from?.text || sender,
      toAddress: recipient,
      subject: parsed.subject || '(No Subject)',
      textBody: parsed.text || null,
      htmlBody: parsed.html || null,
      rawHeadersJson: rawHeaders,
      sizeBytes: size,
      isRead: false,
      isStarred: false,
      receivedAt: new Date(receivedAt),
    },
  });

  logger.info({ messageId: message.id, mailboxId: mailbox.id }, 'Message stored');

  // Process attachments
  const attachments = parsed.attachments || [];
  let attachmentCount = 0;
  let totalAttachmentSize = 0;

  for (const attachment of attachments) {
    // Check limits
    if (attachmentCount >= config.MAX_ATTACHMENTS_PER_MESSAGE) {
      logger.warn({ messageId: message.id }, 'Too many attachments, skipping remaining');
      break;
    }

    const attachmentSize = attachment.content.length;
    if (attachmentSize > config.MAX_ATTACHMENT_SIZE_MB * 1024 * 1024) {
      logger.warn(
        { filename: attachment.filename, size: attachmentSize },
        'Attachment too large, skipping'
      );
      continue;
    }

    if (totalAttachmentSize + attachmentSize > config.MAX_ATTACHMENT_SIZE_MB * 1024 * 1024) {
      logger.warn({ messageId: message.id }, 'Total attachment size exceeded, skipping remaining');
      break;
    }

    // Check if attachment type is allowed
    if (!isAttachmentAllowed(attachment)) {
      logger.warn(
        { filename: attachment.filename, contentType: attachment.contentType },
        'Blocked attachment type'
      );
      continue;
    }

    // Generate storage key
    const storageKey = `attachments/${mailbox.id}/${message.id}/${nanoid()}-${attachment.filename || 'unnamed'}`;

    try {
      // Upload to S3
      await uploadAttachment(storageKey, attachment.content, attachment.contentType);

      // Store metadata
      await prisma.attachment.create({
        data: {
          messageId: message.id,
          filename: attachment.filename || 'unnamed',
          contentType: attachment.contentType,
          sizeBytes: attachmentSize,
          storageKey,
        },
      });

      attachmentCount++;
      totalAttachmentSize += attachmentSize;
      logger.debug({ storageKey, filename: attachment.filename }, 'Attachment stored');
    } catch (error) {
      logger.error(error, 'Failed to store attachment');
      // Continue with other attachments
    }
  }

  // Publish real-time event
  const messagePreview: MessageListItem = {
    id: message.id,
    from: message.fromAddress,
    subject: message.subject,
    receivedAt: message.receivedAt.toISOString(),
    isRead: false,
    isStarred: false,
    hasAttachments: attachmentCount > 0,
    preview: createPreview(message.textBody, message.htmlBody),
  };

  await publishNewMessage({
    mailboxId: mailbox.id,
    message: messagePreview,
  });

  logger.info(
    { messageId: message.id, attachments: attachmentCount },
    'Email processing complete'
  );

  return {
    status: 'success',
    messageId: message.id,
    attachments: attachmentCount,
  };
}
