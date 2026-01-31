const requiredEnv = ['DATABASE_URL', 'JWT_SECRET', 'REFRESH_SECRET', 'REDIS_URL', 'WEBHOOK_SECRET_KEY'];

export function ensureEnv() {
  const missing = requiredEnv.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

export function getRedisUrl() {
  return process.env.REDIS_URL || 'redis://redis:6379';
}

export function getWebhookSecretKey() {
  return process.env.WEBHOOK_SECRET_KEY || '';
}
