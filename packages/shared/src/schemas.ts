import { z } from 'zod';

// ============================================
// AUTH SCHEMAS
// ============================================

export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .regex(/[A-Z]/, 'Password must contain uppercase letter')
    .regex(/[a-z]/, 'Password must contain lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

export const loginSchema = z.object({
  email: z.string().min(3, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().optional(), // Can come from cookie
});

// ============================================
// MAILBOX SCHEMAS
// ============================================

export const createMailboxSchema = z.object({
  domain: z.string().min(1, 'Domain is required'),
  label: z.string().max(100).optional(),
  customAlias: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9._-]*[a-z0-9]$/, 'Invalid alias format')
    .optional(),
});

export const updateMailboxSchema = z.object({
  label: z.string().max(100).optional(),
});

export const mailboxIdParamSchema = z.object({
  id: z.string().uuid('Invalid mailbox ID'),
});

// ============================================
// MESSAGE SCHEMAS
// ============================================

export const listMessagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: z.coerce.boolean().optional(),
});

export const messageIdParamSchema = z.object({
  messageId: z.string().uuid('Invalid message ID'),
});

export const attachmentIdParamSchema = z.object({
  attachmentId: z.string().uuid('Invalid attachment ID'),
});

export const markReadSchema = z.object({
  isRead: z.boolean(),
});

// ============================================
// SEARCH SCHEMAS
// ============================================

export const searchMessagesSchema = z.object({
  query: z.string().min(1).max(200),
  mailboxId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// ============================================
// ADMIN SCHEMAS
// ============================================

export const blockedSenderSchema = z.object({
  pattern: z.string().min(1).max(255),
  type: z.enum(['domain', 'address', 'pattern']),
  reason: z.string().max(500).optional(),
});

export const retentionConfigSchema = z.object({
  enabled: z.boolean(),
  days: z.number().int().min(1).max(3650).optional(),
});

// ============================================
// WEBSOCKET SCHEMAS
// ============================================

export const wsAuthMessageSchema = z.object({
  type: z.literal('auth'),
  token: z.string(),
});

export const wsSubscribeSchema = z.object({
  type: z.literal('subscribe'),
  mailboxId: z.string().uuid(),
});

export const wsUnsubscribeSchema = z.object({
  type: z.literal('unsubscribe'),
  mailboxId: z.string().uuid(),
});

export const wsClientMessageSchema = z.discriminatedUnion('type', [
  wsAuthMessageSchema,
  wsSubscribeSchema,
  wsUnsubscribeSchema,
]);

// ============================================
// INBOUND MESSAGE SCHEMA (Internal)
// ============================================

export const inboundEmailJobSchema = z.object({
  recipient: z.string().email(),
  sender: z.string(),
  rawMessage: z.string(), // Base64 encoded
  receivedAt: z.string().datetime(),
  sourceIp: z.string().optional(),
  size: z.number().int(),
});

// Type exports
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateMailboxInput = z.infer<typeof createMailboxSchema>;
export type UpdateMailboxInput = z.infer<typeof updateMailboxSchema>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
export type SearchMessagesInput = z.infer<typeof searchMessagesSchema>;
export type BlockedSenderInput = z.infer<typeof blockedSenderSchema>;
export type WsClientMessage = z.infer<typeof wsClientMessageSchema>;
export type InboundEmailJob = z.infer<typeof inboundEmailJobSchema>;
