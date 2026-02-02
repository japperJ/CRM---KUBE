import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { generateAccessToken, generateRefreshToken, verifyAccessToken, verifyRefreshToken, hashPassword, comparePassword } from './auth.js';
import { Redis } from 'ioredis';
import crypto from 'crypto';

const app = express();
const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://redis:6379');
const PORT = Number(process.env.PORT || 4000);
const DEBUG_AUTH = process.env.DEBUG_AUTH === '1';

const isProduction = process.env.NODE_ENV === 'production';
// Allow forcing insecure (non-Secure) cookies for local testing via env var
const allowHttpCookies = process.env.AUTH_ALLOW_HTTP_COOKIES === '1';

// CORS configuration - credentials true allows cookies
// Parse CORS origins from environment or use dev defaults
const corsOrigins = (process.env.CORS_ALLOW_ORIGINS ?? 'http://localhost:8080,http://localhost:3000,http://localhost:5173')
  .split(',')
  .map((origin: string) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: corsOrigins,
  credentials: true
}));
app.use(express.json());

import cookieParser from 'cookie-parser';

app.use(cookieParser());

// Resolve tenant via slug mapping (subdomain or header). We maintain a lightweight
// mapping table `organization_slugs(slug text primary key, organization_id text)` so
// we don't need to change Prisma schema or rely on org names.
function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 128);
}

async function ensureSlugMappings(): Promise<void> {
  // create mapping table if missing - safe to use Unsafe here as no user input
  await prisma.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS organization_slugs (slug text PRIMARY KEY, organization_id text NOT NULL)`);

  const orgs = await prisma.organization.findMany();
  for (const org of orgs) {
    const base = slugify(org.name || org.id);
    let candidate = base;
    let suffix = 0;
    while (true) {
      // use parameterized query to avoid injection
      await prisma.$executeRaw`INSERT INTO organization_slugs (slug, organization_id) VALUES (${candidate}, ${org.id}) ON CONFLICT (slug) DO NOTHING`;

      const rows = await prisma.$queryRaw`SELECT organization_id FROM organization_slugs WHERE slug = ${candidate} LIMIT 1` as Array<{ organization_id: string }>;
      if (rows.length > 0 && rows[0]!.organization_id === org.id) break;

      // collision with different org — bump suffix and retry
      suffix += 1;
      candidate = `${base}-${suffix}`;
    }
  }
}

async function resolveOrgFromRequest(req: import('express').Request): Promise<string | null> {
  // header preferred: x-organization-slug or x-tenant
  const hdrSlug = req.headers['x-organization-slug'] || req.headers['x-tenant'] || req.headers['x-organization'];
  let slug: string | undefined;
  if (hdrSlug && typeof hdrSlug === 'string') {
    slug = hdrSlug.trim().toLowerCase();
  }

  // if not in header, try subdomain (left-most part of host)
  if (!slug && req.headers.host && typeof req.headers.host === 'string') {
    const host = req.headers.host;
    // if host starts with uuid or slug as subdomain
    const parts = host.split('.');
    if (parts.length > 1 && parts[0]) {
      slug = parts[0].toLowerCase();
    }
  }

  if (!slug) return null;

  // look up mapping table
  const rows = await prisma.$queryRaw`SELECT organization_id FROM organization_slugs WHERE slug = ${slug} LIMIT 1` as Array<{ organization_id: string }>;
  if (rows.length === 0) return null;
  return rows[0]!.organization_id;
}

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
const REFRESH_TOKEN_PREFIX = 'crm:refresh:';
const REFRESH_FAMILY_PREFIX = 'crm:refresh-family:';

interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict' | 'lax' | 'none';
  maxAge: number;
  path: string;
  // Optional domain to allow cookies to be shared across hosts (useful for local testing)
  domain?: string | undefined;
}

// Optional explicit cookie domain (e.g., "localhost") to make cookies visible when
// port-forwarding multiple services to the same host. Leave undefined for default host-only cookies.
const COOKIE_DOMAIN = process.env.AUTH_COOKIE_DOMAIN || undefined;

const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  // In production we set Secure and Strict; allow override for local testing
  secure: isProduction && !allowHttpCookies,
  sameSite: isProduction && !allowHttpCookies ? 'strict' : 'lax',
  maxAge: 15 * 60 * 1000,
  path: '/',
  domain: COOKIE_DOMAIN
};

const REFRESH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: isProduction && !allowHttpCookies,
  sameSite: isProduction && !allowHttpCookies ? 'strict' : 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days for refresh token
  path: '/',
  domain: COOKIE_DOMAIN
};

async function storeRefreshToken(jti: string, userId: string, familyId: string): Promise<void> {
  const tokenKey = `${REFRESH_TOKEN_PREFIX}${jti}`;
  const familyKey = `${REFRESH_FAMILY_PREFIX}${familyId}`;
  await redis.set(tokenKey, 'valid', 'EX', REFRESH_TOKEN_TTL_SECONDS);
  await redis.sadd(familyKey, jti);
  await redis.expire(familyKey, REFRESH_TOKEN_TTL_SECONDS);
  await redis.set(`${tokenKey}:user`, userId, 'EX', REFRESH_TOKEN_TTL_SECONDS);
}

async function revokeRefreshToken(jti: string): Promise<void> {
  const tokenKey = `${REFRESH_TOKEN_PREFIX}${jti}`;
  await redis.del(tokenKey);
  await redis.del(`${tokenKey}:user`);
}

async function isRefreshTokenValid(jti: string): Promise<boolean> {
  const tokenKey = `${REFRESH_TOKEN_PREFIX}${jti}`;
  const exists = await redis.get(tokenKey);
  return Boolean(exists);
}

async function revokeRefreshTokenFamily(familyId: string): Promise<void> {
  const familyKey = `${REFRESH_FAMILY_PREFIX}${familyId}`;
  const tokens = await redis.smembers(familyKey);
  if (tokens.length > 0) {
    const keys = tokens.flatMap((token: string) => [
      `${REFRESH_TOKEN_PREFIX}${token}`,
      `${REFRESH_TOKEN_PREFIX}${token}:user`
    ]);
    await redis.del(...keys);
  }
  await redis.del(familyKey);
}

// Helper to extract token from Authorization header or cookies (dual-mode)
function extractTokenFromRequest(req: express.Request): string | null {
  // Check Authorization header first (legacy/localStorage mode)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length);
    if (DEBUG_AUTH) {
      console.log('Auth: token extracted from Authorization header');
    }
    return token;
  }

  // Check cookies (new HTTP-only cookie mode)
  if (req.headers.cookie) {
    const cookieMatch = req.headers.cookie.match(/accessToken=([^;]+)/);
    if (cookieMatch && cookieMatch[1]) {
      if (DEBUG_AUTH) {
        console.log('Auth: token extracted from cookie');
      }
      return decodeURIComponent(cookieMatch[1]);
    }
  }

  return null;
}

app.get('/healthz', (req: express.Request, res: express.Response) => {
  res.json({ status: 'ok' });
});

app.post('/auth/register', async (req: express.Request, res: express.Response) => {
  const { email, password, name, phone } = req.body as any;
  let organizationId: string | null = req.body?.organizationId as string | null;

  if (!organizationId) {
    organizationId = await resolveOrgFromRequest(req);
  }

  if (!email || !password || !organizationId) {
    return res.status(400).json({ error: 'Email, password, and organizationId required' });
  }

  try {
    // Only allow registration when performed by an authenticated admin user.
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const token = authHeader.slice('Bearer '.length);
    const payload = verifyAccessToken(token as string);
    if (!payload) return res.status(401).json({ error: 'Invalid token' });

    const requester = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!requester || requester.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    const existingUser = await prisma.user.findUnique({
      where: { organizationId_email: { organizationId, email } }
    });

    if (existingUser) {
      return res.status(409).json({ error: 'User already exists' });
    }

    const hashedPassword = await hashPassword(password);
    
    const requestedRole = (req.body && req.body.role) ? String(req.body.role) : 'user';
    const roleToCreate = requestedRole === 'admin' ? 'admin' : 'user';

     const user = await prisma.user.create({
       data: {
         email,
         hashedPassword,
         name: name || null,
         phone: phone || null,
         organizationId,
         role: roleToCreate
       }
     });

     const accessToken = generateAccessToken({ userId: user.id, email: user.email, organizationId });
     const refreshToken = generateRefreshToken({ userId: user.id, email: user.email, organizationId });

    res.status(201).json({ 
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role
      },
      accessToken, 
      refreshToken 
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

app.post('/auth/login', async (req: express.Request, res: express.Response) => {
  const { email, password } = req.body as any;
  let organizationId: string | null = req.body?.organizationId as string | null;

  if (!organizationId) {
    organizationId = await resolveOrgFromRequest(req);
  }

  if (DEBUG_AUTH) {
    console.log('Auth: login request received:', { email, organizationId });
  }

  if (!email || !password || !organizationId) {
    return res.status(400).json({ error: 'Email, password, and organizationId required' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { organizationId_email: { organizationId, email } }
    });

    if (!user || !user.hashedPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

     const validPassword = await comparePassword(password, user.hashedPassword);
     if (!validPassword) {
       return res.status(401).json({ error: 'Invalid credentials' });
     }

    const familyId = crypto.randomUUID();
    const jti = crypto.randomUUID();
    const accessToken = generateAccessToken({ userId: user.id, email: user.email, organizationId: user.organizationId });
    const refreshToken = generateRefreshToken({ userId: user.id, email: user.email, organizationId: user.organizationId, jti, fid: familyId });
    await storeRefreshToken(jti, user.id, familyId);

    if (DEBUG_AUTH) {
      console.log('Auth: login ok, sending tokens (first 20):', accessToken.substring(0, 20));
    }

    // DUAL-MODE: Set HTTP-only cookies (new secure way) while still returning JSON (legacy localStorage way)
    // This allows gradual transition from localStorage to cookies
    res.cookie('accessToken', accessToken, COOKIE_OPTIONS);
    res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role
      },
      // Still return tokens in response for localStorage (legacy) support during transition
      accessToken,
      refreshToken
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

app.post('/auth/refresh', async (req: express.Request, res: express.Response) => {
  // DUAL-MODE: Check for refreshToken in body (legacy) or cookies (new)
  let refreshToken: string | undefined = req.body.refreshToken;

  // If not in body, check cookies
  if (!refreshToken && req.headers.cookie) {
    const cookieMatch = req.headers.cookie.match(/refreshToken=([^;]+)/);
    if (cookieMatch && cookieMatch[1]) {
      refreshToken = decodeURIComponent(cookieMatch[1]);
    }
  }

  if (!refreshToken) {
    return res.status(400).json({ error: 'Refresh token required' });
  }

  const payload = verifyRefreshToken(refreshToken);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  if (!payload.jti || !payload.fid) {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }

  const valid = await isRefreshTokenValid(payload.jti);
  if (!valid) {
    await revokeRefreshTokenFamily(payload.fid);
    return res.status(401).json({ error: 'Refresh token revoked' });
  }

  const newJti = crypto.randomUUID();
  await revokeRefreshToken(payload.jti);
  await storeRefreshToken(newJti, payload.userId, payload.fid);

  const accessToken = generateAccessToken({ userId: payload.userId, email: payload.email, organizationId: payload.organizationId });
  const newRefreshToken = generateRefreshToken({ userId: payload.userId, email: payload.email, organizationId: payload.organizationId, jti: newJti, fid: payload.fid });
  res.cookie('accessToken', accessToken, COOKIE_OPTIONS);
  res.cookie('refreshToken', newRefreshToken, REFRESH_COOKIE_OPTIONS);
  res.json({ accessToken });
});

app.post('/auth/logout', async (req: express.Request, res: express.Response) => {
  const refreshToken = req.cookies?.refreshToken;
  if (refreshToken) {
    const payload = verifyRefreshToken(refreshToken);
    if (payload?.jti) {
      await revokeRefreshToken(payload.jti);
    }
  }
  // Clear both cookies
  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/' });

  res.json({ message: 'Logged out successfully' });
});

// ensure slug mappings exist, then start
(async () => {
  try {
    await ensureSlugMappings();
  } catch (err) {
    console.error('Failed to ensure slug mappings:', err);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Auth service listening on port ${PORT}`);
  });
})();
