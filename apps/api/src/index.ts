import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';

import { config } from './config.js';
import { logger } from './lib/logger.js';
import { connectDatabase, disconnectDatabase } from './lib/prisma.js';
import { disconnectRedis } from './lib/redis.js';
import { ensureBucket } from './lib/s3.js';
import { closeQueues } from './lib/queue.js';

import { authRoutes } from './routes/auth.routes.js';
import { mailboxRoutes } from './routes/mailbox.routes.js';
import { messageRoutes } from './routes/message.routes.js';
import { websocketRoutes } from './routes/websocket.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { adminRoutes } from './routes/admin.routes.js';

const fastify = Fastify({
  logger: false, // We use our own pino instance
  trustProxy: true,
});

// Security headers
await fastify.register(helmet, {
  contentSecurityPolicy: config.NODE_ENV === 'production',
});

// CORS
await fastify.register(cors, {
  origin: config.NODE_ENV === 'production' ? false : true,
  credentials: true,
});

// Cookies
await fastify.register(cookie);

// Rate limiting
await fastify.register(rateLimit, {
  max: 100,
  timeWindow: '1 minute',
  skipOnError: true,
  keyGenerator: (request) => {
    return request.ip;
  },
});

// WebSocket support
await fastify.register(websocket);

// Request logging
fastify.addHook('onRequest', (request, reply, done) => {
  logger.info({ method: request.method, url: request.url, ip: request.ip }, 'Incoming request');
  done();
});

// Error handler
fastify.setErrorHandler((error, request, reply) => {
  logger.error(error, 'Request error');

  if (error.validation) {
    return reply.status(400).send({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: error.validation,
      },
    });
  }

  const statusCode = error.statusCode || 500;
  return reply.status(statusCode).send({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: config.NODE_ENV === 'production' ? 'Internal server error' : error.message,
    },
  });
});

// Register routes
await fastify.register(healthRoutes);
await fastify.register(authRoutes);
await fastify.register(mailboxRoutes);
await fastify.register(messageRoutes);
await fastify.register(websocketRoutes);
await fastify.register(adminRoutes);

// Graceful shutdown
const shutdown = async (signal: string) => {
  logger.info({ signal }, 'Shutting down...');

  await fastify.close();
  await closeQueues();
  await disconnectRedis();
  await disconnectDatabase();

  logger.info('Shutdown complete');
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
async function start() {
  try {
    // Connect to services
    await connectDatabase();
    await ensureBucket();

    // Start server
    await fastify.listen({
      host: config.API_HOST,
      port: config.API_PORT,
    });

    logger.info({ host: config.API_HOST, port: config.API_PORT }, 'API server started');
  } catch (error) {
    logger.error(error, 'Failed to start server');
    process.exit(1);
  }
}

start();
