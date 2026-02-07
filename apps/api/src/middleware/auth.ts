import type { FastifyRequest, FastifyReply } from 'fastify';
import { verifyAccessToken } from '../lib/jwt.js';
import { ERROR_CODES } from '@mailer-lite/shared';
import type { JwtPayload } from '@mailer-lite/shared';

declare module 'fastify' {
  interface FastifyRequest {
    user?: JwtPayload;
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.status(401).send({
        success: false,
        error: {
          code: ERROR_CODES.UNAUTHORIZED,
          message: 'Missing or invalid authorization header',
        },
      });
    }

    const token = authHeader.slice(7);
    const payload = await verifyAccessToken(token);

    request.user = payload;
  } catch (error) {
    return reply.status(401).send({
      success: false,
      error: {
        code: ERROR_CODES.TOKEN_EXPIRED,
        message: 'Token expired or invalid',
      },
    });
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  if (!request.user?.isAdmin) {
    return reply.status(403).send({
      success: false,
      error: {
        code: ERROR_CODES.FORBIDDEN,
        message: 'Admin access required',
      },
    });
  }
}

// Optional authentication - doesn't fail if no token
export async function optionalAuth(request: FastifyRequest) {
  try {
    const authHeader = request.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const payload = await verifyAccessToken(token);
      request.user = payload;
    }
  } catch {
    // Ignore errors for optional auth
  }
}
