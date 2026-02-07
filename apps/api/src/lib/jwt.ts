import * as jose from 'jose';
import { createHash } from 'node:crypto';
import { config } from '../config.js';
import type { JwtPayload } from '@mailer-lite/shared';

const accessSecret = new TextEncoder().encode(config.JWT_ACCESS_SECRET);
const refreshSecret = new TextEncoder().encode(config.JWT_REFRESH_SECRET);

function parseExpiry(expiry: string): number {
  const match = expiry.match(/^(\d+)([smhd])$/);
  if (!match) throw new Error(`Invalid expiry format: ${expiry}`);

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value;
    case 'm':
      return value * 60;
    case 'h':
      return value * 3600;
    case 'd':
      return value * 86400;
    default:
      throw new Error(`Invalid expiry unit: ${unit}`);
  }
}

export async function signAccessToken(payload: {
  sub: string;
  email: string;
  isAdmin: boolean;
}): Promise<{ token: string; expiresIn: number }> {
  const expiresIn = parseExpiry(config.JWT_ACCESS_EXPIRES_IN);

  const token = await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(accessSecret);

  return { token, expiresIn };
}

export async function signRefreshToken(payload: { sub: string }): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const expiresIn = parseExpiry(config.JWT_REFRESH_EXPIRES_IN);
  const expiresAt = new Date(Date.now() + expiresIn * 1000);

  const token = await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(refreshSecret);

  return { token, expiresAt };
}

export async function verifyAccessToken(token: string): Promise<JwtPayload> {
  const { payload } = await jose.jwtVerify(token, accessSecret);
  return payload as unknown as JwtPayload;
}

export async function verifyRefreshToken(token: string): Promise<{ sub: string }> {
  const { payload } = await jose.jwtVerify(token, refreshSecret);
  return { sub: payload.sub as string };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
