import pino from 'pino';

const isProduction = process.env.NODE_ENV === 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level: (label) => ({ level: label.toUpperCase() }),
    bindings: (bindings) => ({
      pid: bindings.pid,
      service: 'crm-api'
    })
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-api-key"]',
      'password',
      'hashedPassword',
      'token',
      'secret',
      'apiKey'
    ],
    censor: '[REDACTED]'
  },
  ...(isProduction ? {} : {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname'
      }
    }
  })
});

export function createChildLogger(bindings: Record<string, unknown>) {
  return logger.child(bindings);
}

export function generateCorrelationId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

export function createRequestLogger(correlationId: string, req: { method: string; url: string }) {
  return logger.child({
    correlationId,
    method: req.method,
    path: req.url
  });
}
