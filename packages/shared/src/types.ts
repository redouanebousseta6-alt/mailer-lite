// ============================================
// USER TYPES
// ============================================

export interface User {
  id: string;
  email: string;
  createdAt: Date;
  isAdmin: boolean;
}

export interface UserResponse {
  id: string;
  email: string;
  createdAt: string;
  isAdmin: boolean;
}

// ============================================
// AUTH TYPES
// ============================================

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface JwtPayload {
  sub: string; // user id
  email: string;
  isAdmin: boolean;
  iat: number;
  exp: number;
}

export interface AuthResponse {
  user: UserResponse;
  accessToken: string;
  expiresIn: number;
}

// ============================================
// MAILBOX TYPES
// ============================================

export interface Mailbox {
  id: string;
  userId: string;
  address: string;
  domain: string;
  label: string | null;
  createdAt: Date;
  isBlocked: boolean;
  messageCount?: number;
  unreadCount?: number;
}

export interface MailboxResponse {
  id: string;
  address: string;
  domain: string;
  fullAddress: string;
  label: string | null;
  createdAt: string;
  isBlocked: boolean;
  messageCount: number;
  unreadCount: number;
}

// ============================================
// MESSAGE TYPES
// ============================================

export interface Message {
  id: string;
  mailboxId: string;
  messageIdHeader: string | null;
  from: string;
  to: string;
  subject: string;
  receivedAt: Date;
  text: string | null;
  html: string | null;
  rawHeadersJson: Record<string, string | string[]>;
  sizeBytes: number;
  isRead: boolean;
  isStarred: boolean;
}

export interface MessageListItem {
  id: string;
  from: string;
  subject: string;
  receivedAt: string;
  isRead: boolean;
  isStarred: boolean;
  hasAttachments: boolean;
  preview: string;
}

export interface MessageDetail {
  id: string;
  mailboxId: string;
  messageIdHeader: string | null;
  from: string;
  to: string;
  subject: string;
  receivedAt: string;
  text: string | null;
  html: string | null;
  headers: Record<string, string | string[]>;
  sizeBytes: number;
  isRead: boolean;
  isStarred: boolean;
  attachments: AttachmentInfo[];
}

export interface MessageListResponse {
  messages: MessageListItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// ============================================
// ATTACHMENT TYPES
// ============================================

export interface Attachment {
  id: string;
  messageId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  storageKey: string;
  createdAt: Date;
}

export interface AttachmentInfo {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
}

// ============================================
// WEBSOCKET TYPES
// ============================================

export interface WsServerMessage {
  type: 'connected' | 'subscribed' | 'unsubscribed' | 'message:new' | 'error';
  payload?: unknown;
}

export interface WsMessageNewPayload {
  mailboxId: string;
  message: MessageListItem;
}

export interface WsErrorPayload {
  code: string;
  message: string;
}

// ============================================
// ADMIN TYPES
// ============================================

export interface BlockedSender {
  id: string;
  pattern: string;
  type: 'domain' | 'address' | 'pattern';
  reason: string | null;
  createdAt: Date;
  createdBy: string;
}

export interface RetentionConfig {
  enabled: boolean;
  days: number;
}

// ============================================
// API RESPONSE TYPES
// ============================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// ============================================
// JOB TYPES
// ============================================

export interface ParseEmailJobData {
  recipient: string;
  sender: string;
  rawMessage: string; // Base64 encoded
  receivedAt: string;
  sourceIp?: string;
  size: number;
}

export interface StoreAttachmentJobData {
  messageId: string;
  attachmentIndex: number;
  content: string; // Base64 encoded
  filename: string;
  contentType: string;
}

export interface RetentionCleanupJobData {
  dryRun: boolean;
}
