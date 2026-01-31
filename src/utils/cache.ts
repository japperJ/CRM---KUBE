import Redis from 'ioredis';
import { logger } from './logger';

const DEFAULT_TTL = 300; // 5 minutes
const CACHE_PREFIX = 'crm:';

export interface CacheOptions {
  ttl?: number; // seconds
  tags?: string[];
}

export class CacheService {
  private redis: Redis;
  private defaultTtl: number;

  constructor(redisUrl?: string, defaultTtl: number = DEFAULT_TTL) {
    // connect with conservative options so tests without Redis fail fast
    this.redis = new Redis(redisUrl || process.env.REDIS_URL || 'redis://redis:6379', {
      connectTimeout: 1000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false
    });
    // attach error handler to avoid unhandled errors (tests may not have Redis available)
    this.redis.on('error', (err) => {
      logger.warn({ err }, 'Redis client error');
    });
    this.defaultTtl = defaultTtl;
  }

  private key(key: string): string {
    return `${CACHE_PREFIX}${key}`;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get(this.key(key));
      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (error) {
      logger.error({ error, key }, 'Cache get failed');
      return null;
    }
  }

  async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<void> {
    try {
      const ttl = options.ttl ?? this.defaultTtl;
      const serialized = JSON.stringify(value);
      await this.redis.setex(this.key(key), ttl, serialized);

      if (options.tags) {
        for (const tag of options.tags) {
          await this.redis.sadd(`${CACHE_PREFIX}tag:${tag}`, this.key(key));
        }
      }
    } catch (error) {
      logger.error({ error, key }, 'Cache set failed');
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.redis.del(this.key(key));
    } catch (error) {
      logger.error({ error, key }, 'Cache delete failed');
    }
  }

  async invalidateTag(tag: string): Promise<void> {
    try {
      const keys = await this.redis.smembers(`${CACHE_PREFIX}tag:${tag}`);
      if (keys.length > 0) {
        await this.redis.del(...keys);
        await this.redis.del(`${CACHE_PREFIX}tag:${tag}`);
      }
      logger.info({ tag, count: keys.length }, 'Cache tag invalidated');
    } catch (error) {
      logger.error({ error, tag }, 'Cache invalidate tag failed');
    }
  }

  async getOrSet<T>(key: string, factory: () => Promise<T>, options: CacheOptions = {}): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    const value = await factory();
    await this.set(key, value, options);
    return value;
  }

  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.redis.exists(this.key(key));
      return result === 1;
    } catch (error) {
      logger.error({ error, key }, 'Cache exists check failed');
      return false;
    }
  }

  async flush(): Promise<void> {
    try {
      const keys = await this.redis.keys(`${CACHE_PREFIX}*`);
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
      logger.info({ count: keys.length }, 'Cache flushed');
    } catch (error) {
      logger.error({ error }, 'Cache flush failed');
    }
  }

  async disconnect(): Promise<void> {
    await this.redis.quit();
  }
}

export const cache = new CacheService();
