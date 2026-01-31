import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const JWT_SECRET_RAW = process.env.JWT_SECRET;
const REFRESH_SECRET_RAW = process.env.REFRESH_SECRET;

if (!JWT_SECRET_RAW || JWT_SECRET_RAW === 'dev-secret-change-in-production') {
  throw new Error('FATAL: JWT_SECRET must be set to a secure random value');
}

if (!REFRESH_SECRET_RAW || REFRESH_SECRET_RAW === 'dev-refresh-secret-change-in-production') {
  throw new Error('FATAL: REFRESH_SECRET must be set to a secure random value');
}

const JWT_SECRET: string = JWT_SECRET_RAW;
const REFRESH_SECRET: string = REFRESH_SECRET_RAW;
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '7d';

export interface TokenPayload {
  userId: string;
  email: string;
  organizationId: string;
  jti?: string;
  fid?: string;
}

export function generateAccessToken(payload: TokenPayload): string {
  const p = { ...payload } as any;
  // set explicit iat/exp to avoid using jwt.sign expiresIn option which may conflict
  const now = Math.floor(Date.now() / 1000);
  delete p.exp;
  delete p.iat;
  p.iat = now;
  p.exp = now + 15 * 60; // 15 minutes
  return jwt.sign(p, JWT_SECRET);
}

export function generateRefreshToken(payload: TokenPayload): string {
  const jti = (payload as any).jti ?? crypto.randomUUID();
  const fid = (payload as any).fid ?? crypto.randomUUID();
  const p = { ...payload, jti, fid } as any;
  const now = Math.floor(Date.now() / 1000);
  delete p.exp;
  delete p.iat;
  p.iat = now;
  p.exp = now + 7 * 24 * 60 * 60; // 7 days
  return jwt.sign(p, REFRESH_SECRET);
}

export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, REFRESH_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
