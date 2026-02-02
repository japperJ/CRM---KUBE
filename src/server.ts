import Fastify, { type FastifyRequest } from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import rateLimit, { type errorResponseBuilderContext } from '@fastify/rate-limit';
import jwt from 'jsonwebtoken';
import { getApiKeyPrefix } from './utils/auth';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import cookie from '@fastify/cookie';
import Redis from 'ioredis';
import lookupRoutes from './routes/lookup';
import eventsRoutes from './routes/events';
import contactsRoutes from './routes/contacts';
import companiesRoutes from './routes/companies';
import opportunitiesRoutes from './routes/opportunities';
import usersRoutes from './routes/users';
import activitiesRoutes from './routes/activities';
import reportsRoutes from './routes/reports';
import { verifyApiKey, verifyJwtToken } from './utils/auth';
import { ensureEnv, getRedisUrl } from './utils/env';
import { getPrometheusMetrics, recordHttpRequest, recordHttpError } from './utils/prometheus-metrics';
import { setupCorrelationHooks, addCorrelationHeaders } from './utils/correlation';
import { logger } from './utils/logger';
import { initSentry } from './utils/sentry';

ensureEnv();
initSentry();

const rateLimitRedis = new Redis(getRedisUrl());

const fastify = Fastify({
  loggerInstance: logger,
  pluginTimeout: 30000,
  bodyLimit: 1_048_576,
  requestTimeout: 30000,
  trustProxy: true,
  connectionTimeout: 0,
  genReqId: () => {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }
});

setupCorrelationHooks(fastify);

// Auth middleware for protected routes
const publicRoutes = new Set([
  '/',
  '/healthz',
  '/metrics',
  '/documentation',
  '/v1/users/:id',
  '/v1/reports/dashboard'
]);

fastify.addHook('preHandler', async (request, reply) => {
  const routeKey = request.routeOptions?.url ?? request.url;
  console.log('[DEBUG] preHandler: url=', request.url, 'routeKey=', routeKey);
  if (publicRoutes.has(routeKey)) {
    console.log('[DEBUG] preHandler: skipping public route', routeKey);
    return;
  }
  
  let token: string | null = null;
  
  const auth = request.headers.authorization;
  if (auth?.startsWith('Bearer ')) {
    token = auth.slice('Bearer '.length);
    console.log('[DEBUG] preHandler: token from header, length=', token?.length);
  }
  
  if (!token && request.cookies?.accessToken) {
    token = request.cookies.accessToken;
    console.log('[DEBUG] preHandler: token from cookie, length=', token?.length);
  }
  
  if (!token) {
    console.log('[DEBUG] preHandler: no token found, returning 401');
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  
  // Try API key authentication first
  const key = await verifyApiKey(token);
  console.log('[DEBUG] preHandler: verifyApiKey result=', key ? 'success' : 'null');
  if (key) {
    (request as any).integration = { organizationId: key.organizationId, apiKeyId: key.id, scopes: key.scopes };
    return;
  }
  
  // Try JWT token authentication
  const jwtUser = await verifyJwtToken(token);
  console.log('[DEBUG] preHandler: verifyJwtToken result=', jwtUser ? 'success' : 'null');
  if (jwtUser) {
    (request as any).integration = { organizationId: jwtUser.organizationId, userId: jwtUser.userId, scopes: [] };
    return;
  }

  // Helpful debug: log token prefix (not full token) when verification fails so we can
  // correlate client attempts with server logs without leaking secrets in logs.
  logger.info({ tokenPreview: token ? String(token).slice(0, 12) : undefined }, 'auth: token present but verification failed');

  return reply.code(401).send({ error: 'Unauthorized' });
});

const corsOrigins = (process.env.CORS_ALLOW_ORIGINS ?? 'http://localhost:3000,http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

fastify.register(helmet, {
  global: true,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"]
    }
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  }
});

fastify.register(cors, {
  origin: corsOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  credentials: true,
  maxAge: 86400
});

fastify.register(cookie);

const defaultRateLimit = process.env.NODE_ENV === 'production' ? 100 : 300;
const rateLimitMax = Number(process.env.RATE_LIMIT_MAX ?? defaultRateLimit);

fastify.register(rateLimit, {
  global: true,
  max: rateLimitMax,
  timeWindow: process.env.RATE_LIMIT_WINDOW ?? '1 minute',
  redis: rateLimitRedis,
  ban: Number(process.env.RATE_LIMIT_BAN ?? 10),
  keyGenerator: (request: FastifyRequest) => {
    try {
      const auth = request.headers.authorization;
      if (auth?.startsWith('Bearer ')) {
        const token = auth.slice('Bearer '.length);
        // Try to decode JWT to extract userId (no verification) to key per-user
        try {
          const decoded = jwt.decode(token) as any;
          if (decoded && decoded.userId) {
            return `user:${decoded.userId}`;
          }
        } catch (e) {
          // ignore decode errors
        }

        // Fallback: use API key prefix if available to separate different API keys
        const prefix = getApiKeyPrefix(token);
        if (prefix) {
          return `apikey:${prefix}`;
        }

        return token.slice(0, 12);
      }
    } catch (e) {
      // fallthrough
    }
    return request.ip;
  },
  errorResponseBuilder: (_request: FastifyRequest, context: errorResponseBuilderContext) => {
    const retryAfterSeconds = Math.max(1, Math.ceil(context.ttl / 1000));
    return {
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Rate limit exceeded; try again in ${context.after}`,
      retryAfter: retryAfterSeconds
    };
  },
  skipOnError: true
});

fastify.addHook('onClose', async () => {
  await rateLimitRedis.quit();
});

// Swagger documentation
fastify.register(swagger, {
  openapi: {
    info: {
      title: 'CRM API',
      description: 'API-first CRM with multi-tenancy, webhooks, and real-time capabilities',
      version: '1.0.0'
    },
    servers: [
      { url: 'http://localhost:3001', description: 'Development' },
      { url: 'http://localhost:8080/api', description: 'Production' }
    ],
    tags: [
      { name: 'Contacts', description: 'Contact management' },
      { name: 'Companies', description: 'Company management' },
      { name: 'Opportunities', description: 'Sales pipeline' },
      { name: 'Activities', description: 'Tasks and meetings' },
      { name: 'Users', description: 'User management' },
      { name: 'Reports', description: 'Analytics' },
      { name: 'System', description: 'Health and metrics' }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    }
  }
});

fastify.register(swaggerUi, {
  routePrefix: '/documentation'
});

// register routes
fastify.register(lookupRoutes);
fastify.register(eventsRoutes);
fastify.register(contactsRoutes);
fastify.register(companiesRoutes);
fastify.register(opportunitiesRoutes);
fastify.register(usersRoutes);
fastify.register(activitiesRoutes);
fastify.register(reportsRoutes);

// Metrics tracking hook
fastify.addHook('onResponse', async (request, reply) => {
  const duration = reply.elapsedTime;
  const route = request.routeOptions?.url || 'unknown';
  recordHttpRequest(request.method, route, reply.statusCode, duration);
  addCorrelationHeaders(reply, request.correlationId || 'unknown');
});

// Error tracking hook
fastify.addHook('onError', async (request, reply, error) => {
  const route = request.routeOptions?.url || 'unknown';
  const errorType = error.name || 'UnknownError';
  recordHttpError(request.method, route, errorType);
  request.requestLogger?.error({ err: error }, 'request failed');
});

fastify.get('/', async (request, reply) => {
  return {
    name: 'CRM API',
    version: process.env.npm_package_version || 'unknown',
    status: 'running'
  };
});

// health
fastify.get('/healthz', async () => ({ status: 'ok' }));

fastify.get('/metrics', async (request, reply) => {
  reply.type('text/plain');
  return getPrometheusMetrics();
});

fastify.setNotFoundHandler((request, reply) => {
  reply.code(404).send({
    error: 'Not Found',
    message: `Route ${request.method}:${request.url} not found`,
    statusCode: 404
  });
});

const PORT = Number(process.env.PORT || 3000);
fastify.listen({ port: PORT, host: '0.0.0.0' }).then(() => {
  fastify.log.info(`listening on ${PORT}`);
}).catch(err => {
  fastify.log.error(err);
  process.exit(1);
});
