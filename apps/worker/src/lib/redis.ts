import Redis from 'ioredis';
import { config } from '../config.js';
import { logger } from './logger.js';
import { REDIS_CHANNELS } from '@mailer-lite/shared';
import type { WsMessageNewPayload } from '@mailer-lite/shared';

export const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

redis.on('connect', () => {
  logger.info('Redis connected');
});

redis.on('error', (err) => {
  logger.error(err, 'Redis connection error');
});

export async function disconnectRedis() {
  await redis.quit();
  logger.info('Redis disconnected');
}

// Publish new message event to API servers
export async function publishNewMessage(payload: WsMessageNewPayload) {
  await redis.publish(REDIS_CHANNELS.NEW_MESSAGE, JSON.stringify(payload));
  logger.debug({ mailboxId: payload.mailboxId }, 'Published new message event');
}
