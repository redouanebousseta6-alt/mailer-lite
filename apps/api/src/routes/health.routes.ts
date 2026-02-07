import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { s3Client } from '../lib/s3.js';
import { config } from '../config.js';

interface HealthStatus {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  services: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
    s3: 'up' | 'down';
  };
  version: string;
}

export async function healthRoutes(fastify: FastifyInstance) {
  // Basic health check
  fastify.get('/health', async (request, reply) => {
    return reply.send({ status: 'ok' });
  });

  // Detailed health check with service status
  fastify.get('/health/ready', async (request, reply) => {
    const status: HealthStatus = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'down',
        redis: 'down',
        s3: 'down',
      },
      version: '1.0.0',
    };

    // Check database
    try {
      await prisma.$queryRaw`SELECT 1`;
      status.services.database = 'up';
    } catch {
      status.status = 'unhealthy';
    }

    // Check Redis
    try {
      await redis.ping();
      status.services.redis = 'up';
    } catch {
      status.status = 'unhealthy';
    }

    // Check S3
    try {
      await s3Client.bucketExists(config.S3_BUCKET);
      status.services.s3 = 'up';
    } catch {
      status.status = 'unhealthy';
    }

    const statusCode = status.status === 'healthy' ? 200 : 503;
    return reply.status(statusCode).send(status);
  });

  // Prometheus metrics endpoint
  fastify.get('/metrics', async (request, reply) => {
    // Basic metrics - in production, use prom-client
    const metrics = [
      '# HELP mailer_lite_up Service status',
      '# TYPE mailer_lite_up gauge',
      'mailer_lite_up 1',
      '',
      '# HELP mailer_lite_http_requests_total Total HTTP requests',
      '# TYPE mailer_lite_http_requests_total counter',
      'mailer_lite_http_requests_total 0',
    ].join('\n');

    reply.header('Content-Type', 'text/plain; version=0.0.4');
    return reply.send(metrics);
  });
}
