import argon2 from 'argon2';
import { prisma } from '../lib/prisma.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken, hashToken } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import { ERROR_CODES } from '@mailer-lite/shared';
import type { AuthResponse, UserResponse } from '@mailer-lite/shared';

export class AuthError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 401
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export async function registerUser(
  email: string,
  password: string
): Promise<{ user: UserResponse; accessToken: string; refreshToken: string; expiresIn: number }> {
  // Check if user exists
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AuthError(ERROR_CODES.EMAIL_EXISTS, 'Email already registered', 409);
  }

  // Hash password with argon2
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      isAdmin: false,
    },
  });

  logger.info({ userId: user.id, email }, 'User registered');

  // Generate tokens
  const { token: accessToken, expiresIn } = await signAccessToken({
    sub: user.id,
    email: user.email,
    isAdmin: user.isAdmin,
  });

  const { token: refreshToken, expiresAt } = await signRefreshToken({ sub: user.id });

  // Store refresh token hash
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      isAdmin: user.isAdmin,
    },
    accessToken,
    refreshToken,
    expiresIn,
  };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ user: UserResponse; accessToken: string; refreshToken: string; expiresIn: number }> {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new AuthError(ERROR_CODES.INVALID_CREDENTIALS, 'Invalid email or password');
  }

  // Verify password
  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) {
    throw new AuthError(ERROR_CODES.INVALID_CREDENTIALS, 'Invalid email or password');
  }

  logger.info({ userId: user.id, email }, 'User logged in');

  // Generate tokens
  const { token: accessToken, expiresIn } = await signAccessToken({
    sub: user.id,
    email: user.email,
    isAdmin: user.isAdmin,
  });

  const { token: refreshToken, expiresAt } = await signRefreshToken({ sub: user.id });

  // Store refresh token hash
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      isAdmin: user.isAdmin,
    },
    accessToken,
    refreshToken,
    expiresIn,
  };
}

export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresIn: number }> {
  // Verify JWT
  let payload: { sub: string };
  try {
    payload = await verifyRefreshToken(refreshToken);
  } catch {
    throw new AuthError(ERROR_CODES.TOKEN_INVALID, 'Invalid refresh token');
  }

  // Check if token is in database and not revoked
  const tokenHash = hashToken(refreshToken);
  const storedToken = await prisma.refreshToken.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { user: true },
  });

  if (!storedToken) {
    throw new AuthError(ERROR_CODES.TOKEN_INVALID, 'Refresh token not found or revoked');
  }

  // Generate new access token
  const { token: accessToken, expiresIn } = await signAccessToken({
    sub: storedToken.user.id,
    email: storedToken.user.email,
    isAdmin: storedToken.user.isAdmin,
  });

  return { accessToken, expiresIn };
}

export async function logoutUser(refreshToken: string): Promise<void> {
  const tokenHash = hashToken(refreshToken);

  // Revoke the refresh token
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  logger.info('User logged out');
}

export async function revokeAllUserTokens(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  logger.info({ userId }, 'All user tokens revoked');
}

export async function getUserById(userId: string): Promise<UserResponse | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
    isAdmin: user.isAdmin,
  };
}
