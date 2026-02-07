import Redis from 'ioredis';
import { config } from '../config.js';
import { logger } from './logger.js';

export const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: null, // Required for BullMQ
  enableReadyCheck: false,
  retryStrategy: (times) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redis.on('connect', () => {
  logger.info('Redis connected');
});

redis.on('error', (err) => {
  logger.error(err, 'Redis connection error');
});

// Subscriber connection for pub/sub
export const redisSub = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

redisSub.on('connect', () => {
  logger.info('Redis subscriber connected');
});

redisSub.on('error', (err) => {
  logger.error(err, 'Redis subscriber error');
});

export async function disconnectRedis() {
  await redis.quit();
  await redisSub.quit();
  logger.info('Redis disconnected');
}
