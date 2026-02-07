import type { FastifyInstance } from 'fastify';
import { registerSchema, loginSchema } from '@mailer-lite/shared';
import { registerUser, loginUser, refreshAccessToken, logoutUser, getUserById, AuthError } from '../services/auth.service.js';
import { authenticate } from '../middleware/auth.js';
import { config } from '../config.js';

export async function authRoutes(fastify: FastifyInstance) {
  // Register
  fastify.post('/auth/register', async (request, reply) => {
    const validation = registerSchema.safeParse(request.body);

    if (!validation.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: validation.error.format(),
        },
      });
    }

    try {
      const result = await registerUser(validation.data.email, validation.data.password);

      // Set refresh token in httpOnly cookie
      reply.setCookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: config.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/auth',
        maxAge: 7 * 24 * 60 * 60, // 7 days
      });

      return reply.status(201).send({
        success: true,
        data: {
          user: result.user,
          accessToken: result.accessToken,
          expiresIn: result.expiresIn,
        },
      });
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Login
  fastify.post('/auth/login', async (request, reply) => {
    const validation = loginSchema.safeParse(request.body);

    if (!validation.success) {
      return reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: validation.error.format(),
        },
      });
    }

    try {
      const result = await loginUser(validation.data.email, validation.data.password);

      // Set refresh token in httpOnly cookie
      reply.setCookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: config.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/auth',
        maxAge: 7 * 24 * 60 * 60, // 7 days
      });

      return reply.send({
        success: true,
        data: {
          user: result.user,
          accessToken: result.accessToken,
          expiresIn: result.expiresIn,
        },
      });
    } catch (error) {
      if (error instanceof AuthError) {
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Refresh token
  fastify.post('/auth/refresh', async (request, reply) => {
    const refreshToken = request.cookies.refreshToken;

    if (!refreshToken) {
      return reply.status(401).send({
        success: false,
        error: { code: 'TOKEN_MISSING', message: 'Refresh token not found' },
      });
    }

    try {
      const result = await refreshAccessToken(refreshToken);

      return reply.send({
        success: true,
        data: {
          accessToken: result.accessToken,
          expiresIn: result.expiresIn,
        },
      });
    } catch (error) {
      if (error instanceof AuthError) {
        // Clear invalid cookie
        reply.clearCookie('refreshToken', { path: '/auth' });
        return reply.status(error.statusCode).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // Logout
  fastify.post('/auth/logout', async (request, reply) => {
    const refreshToken = request.cookies.refreshToken;

    if (refreshToken) {
      await logoutUser(refreshToken);
    }

    reply.clearCookie('refreshToken', { path: '/auth' });

    return reply.send({
      success: true,
      data: { message: 'Logged out successfully' },
    });
  });

  // Get current user
  fastify.get('/auth/me', { preHandler: [authenticate] }, async (request, reply) => {
    const user = await getUserById(request.user!.sub);

    if (!user) {
      return reply.status(404).send({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found' },
      });
    }

    return reply.send({
      success: true,
      data: { user },
    });
  });
}
