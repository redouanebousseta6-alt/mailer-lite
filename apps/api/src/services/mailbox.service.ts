import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { deleteAttachments } from '../lib/s3.js';
import { ADJECTIVES, NOUNS, LIMITS, ERROR_CODES } from '@mailer-lite/shared';
import type { MailboxResponse } from '@mailer-lite/shared';

export class MailboxError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'MailboxError';
  }
}

function generateRandomAddress(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 1000);
  return `${adj}-${noun}-${num}`;
}

export async function createMailbox(
  userId: string,
  domain: string,
  label?: string,
  customAlias?: string
): Promise<MailboxResponse> {
  // Validate domain is allowed
  if (!config.MAIL_DOMAINS.includes(domain.toLowerCase())) {
    throw new MailboxError(ERROR_CODES.INVALID_DOMAIN, `Domain ${domain} is not configured`);
  }

  // Check mailbox limit per user
  const userMailboxCount = await prisma.mailbox.count({ where: { userId } });
  if (userMailboxCount >= LIMITS.MAX_MAILBOXES_PER_USER) {
    throw new MailboxError(
      ERROR_CODES.MAILBOX_LIMIT_REACHED,
      `Maximum ${LIMITS.MAX_MAILBOXES_PER_USER} mailboxes per user`
    );
  }

  // Generate or validate address
  let address: string;

  if (customAlias) {
    // Validate custom alias format
    if (customAlias.length < LIMITS.MIN_CUSTOM_ALIAS_LENGTH) {
      throw new MailboxError(
        ERROR_CODES.VALIDATION_ERROR,
        `Alias must be at least ${LIMITS.MIN_CUSTOM_ALIAS_LENGTH} characters`
      );
    }
    if (customAlias.length > LIMITS.MAX_CUSTOM_ALIAS_LENGTH) {
      throw new MailboxError(
        ERROR_CODES.VALIDATION_ERROR,
        `Alias must be at most ${LIMITS.MAX_CUSTOM_ALIAS_LENGTH} characters`
      );
    }

    // Check if address is available
    const existing = await prisma.mailbox.findUnique({
      where: { address_domain: { address: customAlias.toLowerCase(), domain: domain.toLowerCase() } },
    });

    if (existing) {
      throw new MailboxError(ERROR_CODES.ADDRESS_EXISTS, 'This address is already taken');
    }

    address = customAlias.toLowerCase();
  } else {
    // Generate random address with retry
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      address = generateRandomAddress();
      const existing = await prisma.mailbox.findUnique({
        where: { address_domain: { address, domain: domain.toLowerCase() } },
      });

      if (!existing) break;
      attempts++;
    }

    if (attempts >= maxAttempts) {
      throw new MailboxError(ERROR_CODES.INTERNAL_ERROR, 'Failed to generate unique address');
    }
  }

  // Create mailbox
  const mailbox = await prisma.mailbox.create({
    data: {
      userId,
      address: address!,
      domain: domain.toLowerCase(),
      label,
    },
  });

  logger.info({ userId, mailboxId: mailbox.id, address: `${address}@${domain}` }, 'Mailbox created');

  return {
    id: mailbox.id,
    address: mailbox.address,
    domain: mailbox.domain,
    fullAddress: `${mailbox.address}@${mailbox.domain}`,
    label: mailbox.label,
    createdAt: mailbox.createdAt.toISOString(),
    isBlocked: mailbox.isBlocked,
    messageCount: 0,
    unreadCount: 0,
  };
}

export async function listMailboxes(userId: string): Promise<MailboxResponse[]> {
  const mailboxes = await prisma.mailbox.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      _count: {
        select: { messages: true },
      },
    },
  });

  // Get unread counts
  const unreadCounts = await prisma.message.groupBy({
    by: ['mailboxId'],
    where: {
      mailboxId: { in: mailboxes.map((m) => m.id) },
      isRead: false,
    },
    _count: true,
  });

  const unreadMap = new Map(unreadCounts.map((u) => [u.mailboxId, u._count]));

  return mailboxes.map((m) => ({
    id: m.id,
    address: m.address,
    domain: m.domain,
    fullAddress: `${m.address}@${m.domain}`,
    label: m.label,
    createdAt: m.createdAt.toISOString(),
    isBlocked: m.isBlocked,
    messageCount: m._count.messages,
    unreadCount: unreadMap.get(m.id) || 0,
  }));
}

export async function getMailbox(mailboxId: string, userId: string): Promise<MailboxResponse> {
  const mailbox = await prisma.mailbox.findFirst({
    where: { id: mailboxId, userId },
    include: {
      _count: {
        select: { messages: true },
      },
    },
  });

  if (!mailbox) {
    throw new MailboxError(ERROR_CODES.MAILBOX_NOT_FOUND, 'Mailbox not found', 404);
  }

  const unreadCount = await prisma.message.count({
    where: { mailboxId: mailbox.id, isRead: false },
  });

  return {
    id: mailbox.id,
    address: mailbox.address,
    domain: mailbox.domain,
    fullAddress: `${mailbox.address}@${mailbox.domain}`,
    label: mailbox.label,
    createdAt: mailbox.createdAt.toISOString(),
    isBlocked: mailbox.isBlocked,
    messageCount: mailbox._count.messages,
    unreadCount,
  };
}

export async function updateMailbox(
  mailboxId: string,
  userId: string,
  label?: string
): Promise<MailboxResponse> {
  const mailbox = await prisma.mailbox.findFirst({
    where: { id: mailboxId, userId },
  });

  if (!mailbox) {
    throw new MailboxError(ERROR_CODES.MAILBOX_NOT_FOUND, 'Mailbox not found', 404);
  }

  const updated = await prisma.mailbox.update({
    where: { id: mailboxId },
    data: { label },
    include: {
      _count: {
        select: { messages: true },
      },
    },
  });

  const unreadCount = await prisma.message.count({
    where: { mailboxId: updated.id, isRead: false },
  });

  return {
    id: updated.id,
    address: updated.address,
    domain: updated.domain,
    fullAddress: `${updated.address}@${updated.domain}`,
    label: updated.label,
    createdAt: updated.createdAt.toISOString(),
    isBlocked: updated.isBlocked,
    messageCount: updated._count.messages,
    unreadCount,
  };
}

export async function deleteMailbox(
  mailboxId: string,
  userId: string,
  deleteMessages = true
): Promise<void> {
  const mailbox = await prisma.mailbox.findFirst({
    where: { id: mailboxId, userId },
  });

  if (!mailbox) {
    throw new MailboxError(ERROR_CODES.MAILBOX_NOT_FOUND, 'Mailbox not found', 404);
  }

  if (deleteMessages) {
    // Get all attachments for deletion from S3
    const attachments = await prisma.attachment.findMany({
      where: {
        message: { mailboxId },
      },
      select: { storageKey: true },
    });

    // Delete from S3
    if (attachments.length > 0) {
      try {
        await deleteAttachments(attachments.map((a) => a.storageKey));
      } catch (error) {
        logger.error(error, 'Failed to delete attachments from S3');
        // Continue with database deletion
      }
    }
  }

  // Delete mailbox (cascade deletes messages and attachments in DB)
  await prisma.mailbox.delete({ where: { id: mailboxId } });

  logger.info({ userId, mailboxId }, 'Mailbox deleted');
}

// Internal function to find mailbox by email address
export async function findMailboxByAddress(email: string) {
  const [address, domain] = email.toLowerCase().split('@');

  if (!address || !domain) return null;

  return prisma.mailbox.findUnique({
    where: { address_domain: { address, domain } },
    include: { user: true },
  });
}
