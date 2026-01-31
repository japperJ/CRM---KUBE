import { createRequestLogger, logger } from './logger';

export interface CorrelationContext {
  correlationId: string;
  startTime: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    correlationId: string;
    requestLogger: ReturnType<typeof createRequestLogger>;
  }
}

function generateCorrelationId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

export function getCorrelationId(headers: { [key: string]: string | string[] | undefined }): string {
  const incomingId = headers['x-correlation-id'] || headers['x-request-id'];
  if (typeof incomingId === 'string' && incomingId.length > 0) {
    return incomingId;
  }
  return generateCorrelationId();
}

export function setupCorrelationHooks(fastify: any): void {
  fastify.addHook('onRequest', async (request: any) => {
    const correlationId = getCorrelationId(request.headers);
    request.correlationId = correlationId;
    request.requestLogger = createRequestLogger(correlationId, {
      method: request.method,
      url: request.url
    });
    
    request.requestLogger.info({
      req: {
        method: request.method,
        url: request.url,
        headers: {
          'user-agent': request.headers['user-agent'],
          'content-type': request.headers['content-type']
        },
        remoteAddress: request.ip
      }
    }, 'request started');
  });

  fastify.addHook('onResponse', async (request: any, reply: any) => {
    const duration = reply.elapsedTime;
    
    request.requestLogger.info({
      res: {
        statusCode: reply.statusCode
      },
      responseTime: duration
    }, 'request completed');
  });

  fastify.addHook('onError', async (request: any, reply: any, error: any) => {
    request.requestLogger.error({
      err: {
        message: error.message,
        stack: error.stack,
        code: error.code
      },
      res: {
        statusCode: reply.statusCode
      }
    }, 'request error');
  });
}

export function addCorrelationHeaders(reply: any, correlationId: string): void {
  reply.header('x-correlation-id', correlationId);
  reply.header('x-request-id', correlationId);
}
