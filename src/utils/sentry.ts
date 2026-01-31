import * as Sentry from '@sentry/node';
import { logger } from './logger';

const SENTRY_DSN = process.env.SENTRY_DSN;

export function initSentry(): void {
  if (!SENTRY_DSN) {
    logger.warn('SENTRY_DSN not set, error tracking disabled');
    return;
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    release: process.env.npm_package_version || 'unknown',
    tracesSampleRate: 0.1,
    beforeSend(event) {
      // Don't send events in development
      if (process.env.NODE_ENV === 'development') {
        logger.info({ event }, 'Sentry event (development mode - not sent)');
        return null;
      }
      return event;
    },
  });

  logger.info('Sentry initialized');
}

export function captureError(error: Error, context?: Record<string, any>): void {
  if (!SENTRY_DSN) {
    logger.error({ error, context }, 'Error (Sentry not configured)');
    return;
  }

  Sentry.captureException(error, {
    contexts: {
      error: context,
    },
  });
}

export function captureMessage(message: string, level: Sentry.SeverityLevel = 'info'): void {
  if (!SENTRY_DSN) {
    logger.info(message);
    return;
  }

  Sentry.captureMessage(message, level);
}

export { Sentry };
