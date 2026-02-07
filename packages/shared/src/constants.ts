// ============================================
// QUEUE NAMES
// ============================================

export const QUEUE_NAMES = {
  EMAIL_INGEST: 'email-ingest',
  ATTACHMENT_STORE: 'attachment-store',
  RETENTION_CLEANUP: 'retention-cleanup',
  NOTIFICATIONS: 'notifications',
} as const;

// ============================================
// JOB NAMES
// ============================================

export const JOB_NAMES = {
  PARSE_EMAIL: 'parse-email',
  STORE_ATTACHMENT: 'store-attachment',
  CLEANUP_OLD_MESSAGES: 'cleanup-old-messages',
  PUBLISH_NEW_MESSAGE: 'publish-new-message',
} as const;

// ============================================
// REDIS CHANNELS
// ============================================

export const REDIS_CHANNELS = {
  NEW_MESSAGE: 'new-message',
} as const;

// ============================================
// ERROR CODES
// ============================================

export const ERROR_CODES = {
  // Auth errors
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_EXISTS: 'EMAIL_EXISTS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  UNAUTHORIZED: 'UNAUTHORIZED',

  // Mailbox errors
  MAILBOX_NOT_FOUND: 'MAILBOX_NOT_FOUND',
  MAILBOX_BLOCKED: 'MAILBOX_BLOCKED',
  ADDRESS_EXISTS: 'ADDRESS_EXISTS',
  INVALID_DOMAIN: 'INVALID_DOMAIN',
  MAILBOX_LIMIT_REACHED: 'MAILBOX_LIMIT_REACHED',

  // Message errors
  MESSAGE_NOT_FOUND: 'MESSAGE_NOT_FOUND',
  ATTACHMENT_NOT_FOUND: 'ATTACHMENT_NOT_FOUND',

  // Rate limiting
  RATE_LIMITED: 'RATE_LIMITED',

  // Inbound mail errors
  MESSAGE_TOO_LARGE: 'MESSAGE_TOO_LARGE',
  BLOCKED_SENDER: 'BLOCKED_SENDER',
  BLOCKED_ATTACHMENT_TYPE: 'BLOCKED_ATTACHMENT_TYPE',
  RECIPIENT_NOT_FOUND: 'RECIPIENT_NOT_FOUND',

  // General
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  FORBIDDEN: 'FORBIDDEN',
} as const;

// ============================================
// ATTACHMENT RESTRICTIONS
// ============================================

// Blocked file extensions (dangerous types)
export const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.com', '.bat', '.cmd', '.scr', '.pif', '.msi', '.msp',
  '.dll', '.sys', '.drv', '.vbs', '.vbe', '.js', '.jse', '.ws', '.wsf',
  '.wsc', '.wsh', '.ps1', '.psm1', '.psd1', '.ps1xml', '.reg', '.inf',
  '.scf', '.lnk', '.hta', '.cpl', '.msc', '.jar', '.class',
]);

// Allowed content types (whitelist approach for attachments)
export const ALLOWED_CONTENT_TYPES = new Set([
  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/rtf',
  'text/plain',
  'text/csv',
  'text/html',
  'text/markdown',

  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/bmp',
  'image/tiff',

  // Audio
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',

  // Video
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',

  // Archives (scan before extraction in production)
  'application/zip',
  'application/x-rar-compressed',
  'application/x-7z-compressed',
  'application/gzip',
  'application/x-tar',

  // Other common safe types
  'application/json',
  'application/xml',
  'text/xml',
  'text/calendar',
  'application/ics',
]);

// ============================================
// WORD LISTS FOR RANDOM ADDRESS GENERATION
// ============================================

export const ADJECTIVES = [
  'swift', 'bright', 'calm', 'dark', 'eager', 'fair', 'gentle', 'happy',
  'idle', 'jolly', 'keen', 'lively', 'merry', 'noble', 'proud', 'quiet',
  'rapid', 'sharp', 'tender', 'vivid', 'warm', 'young', 'zealous', 'blue',
  'green', 'red', 'silver', 'golden', 'crystal', 'velvet', 'silent', 'bold',
  'brave', 'clever', 'daring', 'elegant', 'fierce', 'grand', 'humble', 'iron',
  'jade', 'kind', 'lunar', 'mystic', 'nova', 'ocean', 'polar', 'radiant',
];

export const NOUNS = [
  'forest', 'river', 'mountain', 'ocean', 'desert', 'meadow', 'valley', 'canyon',
  'island', 'glacier', 'volcano', 'prairie', 'marsh', 'reef', 'cliff', 'cave',
  'falcon', 'eagle', 'wolf', 'bear', 'tiger', 'lion', 'hawk', 'raven',
  'phoenix', 'dragon', 'griffin', 'unicorn', 'panther', 'serpent', 'whale', 'dolphin',
  'oak', 'pine', 'maple', 'cedar', 'willow', 'birch', 'sequoia', 'palm',
  'star', 'moon', 'sun', 'comet', 'nebula', 'aurora', 'cosmos', 'orbit',
];

// ============================================
// LIMITS
// ============================================

export const LIMITS = {
  MAX_MESSAGE_SIZE_BYTES: 15 * 1024 * 1024, // 15MB
  MAX_ATTACHMENT_SIZE_BYTES: 10 * 1024 * 1024, // 10MB
  MAX_ATTACHMENTS_PER_MESSAGE: 20,
  MAX_MAILBOXES_PER_USER: 50,
  MAX_CUSTOM_ALIAS_LENGTH: 64,
  MIN_CUSTOM_ALIAS_LENGTH: 3,
  MESSAGE_PREVIEW_LENGTH: 150,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
} as const;
