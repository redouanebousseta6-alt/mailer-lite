import 'dotenv/config';
import { SMTPServer, type SMTPServerSession, type SMTPServerDataStream } from 'smtp-server';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import pino from 'pino';
import { QUEUE_NAMES, LIMITS } from '@mailer-lite/shared';
import type { ParseEmailJobData } from '@mailer-lite/shared';

// Configuration
const config = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  LMTP_HOST: process.env.LMTP_HOST || '0.0.0.0',
  LMTP_PORT: parseInt(process.env.LMTP_PORT || '2525', 10),
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  MAIL_DOMAINS: (process.env.MAIL_DOMAINS || 'example.com').split(',').map((d) => d.trim().toLowerCase()),
  MAX_MESSAGE_SIZE_MB: parseInt(process.env.MAX_MESSAGE_SIZE_MB || '15', 10),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
  // Rate limiting (per source IP)
  MAX_CONNECTIONS_PER_IP: parseInt(process.env.MAX_CONNECTIONS_PER_IP || '10', 10),
  MAX_MESSAGES_PER_CONNECTION: parseInt(process.env.MAX_MESSAGES_PER_CONNECTION || '100', 10),
};

// Logger
const logger = pino({
  level: config.LOG_LEVEL,
  transport:
    config.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
  base: {
    service: 'lmtp',
  },
});

// Redis connection
const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  retryStrategy: (times) => Math.min(times * 50, 2000),
});

redis.on('connect', () => logger.info('Redis connected'));
redis.on('error', (err) => logger.error(err, 'Redis error'));

// Email ingestion queue
const emailQueue = new Queue<ParseEmailJobData>(QUEUE_NAMES.EMAIL_INGEST, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
  },
});

// Connection tracking for rate limiting
const connectionsByIp = new Map<string, number>();

// LMTP Server
const server = new SMTPServer({
  // Use LMTP (required for MDA delivery)
  lmtp: true,

  // Disable auth (internal network only)
  authOptional: true,
  disabledCommands: ['AUTH'],

  // Size limit
  size: config.MAX_MESSAGE_SIZE_MB * 1024 * 1024,

  // Connection handling
  onConnect(session: SMTPServerSession, callback) {
    const clientIp = session.remoteAddress;
    const currentConnections = connectionsByIp.get(clientIp) || 0;

    if (currentConnections >= config.MAX_CONNECTIONS_PER_IP) {
      logger.warn({ clientIp, connections: currentConnections }, 'Too many connections from IP');
      return callback(new Error('Too many connections'));
    }

    connectionsByIp.set(clientIp, currentConnections + 1);
    logger.debug({ clientIp, sessionId: session.id }, 'Client connected');
    callback();
  },

  onClose(session: SMTPServerSession) {
    const clientIp = session.remoteAddress;
    const current = connectionsByIp.get(clientIp) || 1;
    if (current <= 1) {
      connectionsByIp.delete(clientIp);
    } else {
      connectionsByIp.set(clientIp, current - 1);
    }
    logger.debug({ clientIp, sessionId: session.id }, 'Client disconnected');
  },

  // Validate recipient (check domain is configured)
  onRcptTo(address, session: SMTPServerSession, callback) {
    const recipient = address.address.toLowerCase();
    const domain = recipient.split('@')[1];

    if (!domain || !config.MAIL_DOMAINS.includes(domain)) {
      logger.warn({ recipient, domain }, 'Recipient domain not configured');
      return callback(new Error(`Domain ${domain} not accepted`));
    }

    logger.debug({ recipient, sessionId: session.id }, 'Recipient accepted');
    callback();
  },

  // Process incoming mail
  onData(stream: SMTPServerDataStream, session: SMTPServerSession, callback) {
    const chunks: Buffer[] = [];
    let size = 0;
    const maxSize = config.MAX_MESSAGE_SIZE_MB * 1024 * 1024;

    stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= maxSize) {
        chunks.push(chunk);
      }
    });

    stream.on('end', async () => {
      if (size > maxSize) {
        logger.warn({ size, maxSize, sessionId: session.id }, 'Message too large');
        return callback(new Error('Message too large'));
      }

      const rawMessage = Buffer.concat(chunks);
      const sender =
        session.envelope.mailFrom && typeof session.envelope.mailFrom !== 'boolean'
          ? session.envelope.mailFrom.address
          : 'unknown@unknown';

      // Queue job for each recipient
      const recipients = session.envelope.rcptTo.map((r) => r.address.toLowerCase());

      logger.info(
        { sender, recipients, size, sessionId: session.id },
        'Received message'
      );

      try {
        for (const recipient of recipients) {
          const jobData: ParseEmailJobData = {
            recipient,
            sender,
            rawMessage: rawMessage.toString('base64'),
            receivedAt: new Date().toISOString(),
            sourceIp: session.remoteAddress,
            size,
          };

          await emailQueue.add('parse-email', jobData, {
            jobId: `lmtp-${recipient}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          });

          logger.debug({ recipient, sender }, 'Email queued for processing');
        }

        callback();
      } catch (error) {
        logger.error(error, 'Failed to queue email');
        callback(new Error('Internal error'));
      }
    });

    stream.on('error', (err) => {
      logger.error(err, 'Stream error');
      callback(err);
    });
  },

  // Error handling
  onError(err) {
    logger.error(err, 'LMTP server error');
  },
});

// Graceful shutdown
const shutdown = async (signal: string) => {
  logger.info({ signal }, 'Shutting down LMTP server...');

  server.close(() => {
    logger.info('LMTP server closed');
  });

  await emailQueue.close();
  await redis.quit();

  logger.info('Shutdown complete');
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
server.listen(config.LMTP_PORT, config.LMTP_HOST, () => {
  logger.info(
    {
      host: config.LMTP_HOST,
      port: config.LMTP_PORT,
      domains: config.MAIL_DOMAINS,
    },
    'LMTP server started'
  );
});
