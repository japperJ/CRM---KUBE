import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from './prisma';

const JWT_SECRET_RAW = process.env.JWT_SECRET;
if (!JWT_SECRET_RAW || JWT_SECRET_RAW === 'dev-secret-change-in-production') {
  throw new Error('FATAL: JWT_SECRET must be set to a secure random value. Use: openssl rand -base64 32');
}
const JWT_SECRET: string = JWT_SECRET_RAW;

export const COOKIE_CONFIG = {
  accessToken: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    maxAge: 900000,
    path: '/',
  },
  refreshToken: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    maxAge: 604800000,
    path: '/auth/refresh',
  },
};

const API_KEY_FALLBACK_PREFIX_LENGTH = 12;

// Rate limiting cache for API key validation attempts
const validationAttempts = new Map<string, { count: number; lastAttempt: number }>();
const MAX_VALIDATION_ATTEMPTS = 5;
const VALIDATION_WINDOW_MS = 60000; // 1 minute

function extractApiKeyPrefix(token: string) {
  if (!token) return '';
  const cleaned = token.trim();
  const segments = cleaned.split('_');
  if (segments.length >= 2) {
    return `${segments[0]}_${segments[1]}`;
  }
  return cleaned.slice(0, API_KEY_FALLBACK_PREFIX_LENGTH);
}

function checkRateLimit(prefix: string): boolean {
  const now = Date.now();
  const attempt = validationAttempts.get(prefix);

  if (!attempt) {
    validationAttempts.set(prefix, { count: 1, lastAttempt: now });
    return true;
  }

  // Reset if window has passed
  if (now - attempt.lastAttempt > VALIDATION_WINDOW_MS) {
    validationAttempts.set(prefix, { count: 1, lastAttempt: now });
    return true;
  }

  // Check limit
  if (attempt.count >= MAX_VALIDATION_ATTEMPTS) {
    return false;
  }

  attempt.count++;
  attempt.lastAttempt = now;
  return true;
}

function cleanRateLimitCache() {
  const now = Date.now();
  for (const [prefix, attempt] of validationAttempts.entries()) {
    if (now - attempt.lastAttempt > VALIDATION_WINDOW_MS) {
      validationAttempts.delete(prefix);
    }
  }
}

export async function verifyApiKey(token: string) {
  const prefix = extractApiKeyPrefix(token);
  if (!prefix) return null;

  // Rate limiting check
  if (!checkRateLimit(prefix)) {
    console.warn(`API key validation rate limit exceeded for prefix: ${prefix}`);
    return null;
  }

  // SECURITY FIX: Use findFirst instead of findMany + loop
  // The prefix + bcrypt combination should uniquely identify a key
  // If multiple keys share a prefix, this returns the most recently created one
  const candidate = await prisma.aPIKey.findFirst({
    where: {
      revoked: false,
      prefix: { equals: prefix }
    },
    orderBy: { createdAt: 'desc' }
  });

  if (!candidate) return null;

  // Single bcrypt comparison instead of looping through candidates
  const matched = await bcrypt.compare(token, candidate.hashedSecret);

  // Clean old rate limit entries periodically (1% chance per request)
  if (Math.random() < 0.01) {
    cleanRateLimitCache();
  }

  return matched ? candidate : null;
}

export function getApiKeyPrefix(token: string) {
  return extractApiKeyPrefix(token);
}

interface JwtPayload {
  userId: string;
  email: string;
  organizationId: string;
}

export async function verifyJwtToken(token: string): Promise<{ userId: string; organizationId: string } | null> {
  try {
    const debug = process.env.DEBUG_AUTH === '1';
    if (debug) {
      console.log('JWT: Verifying token (first 20 chars):', token.substring(0, 20));
    }
    const payload = jwt.verify(token, JWT_SECRET) as JwtPayload;
    
    // Trust organizationId from JWT payload - no need to query database
    // This avoids the RLS bootstrap problem where we can't query User table without org context
    if (!payload.organizationId) {
      if (debug) {
        console.log('JWT: No organizationId in token payload');
      }
      return null;
    }

    if (debug) {
      console.log('JWT: Auth successful for user:', payload.userId, 'org:', payload.organizationId);
    }
    return {
      userId: payload.userId,
      organizationId: payload.organizationId
    };
  } catch (error) {
    // Keep this visible for ops; it's useful signal when auth is misconfigured.
    console.warn('JWT verification error:', error instanceof Error ? error.message : error);
    return null;
  }
}
