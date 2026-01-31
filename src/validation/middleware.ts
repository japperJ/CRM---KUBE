import type { FastifyRequest, FastifyReply } from 'fastify';
import { z, ZodError } from 'zod';
import { logger } from '../utils/logger';

export function validateBody<T>(schema: z.ZodSchema<T>) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const validated = schema.parse(request.body);
      request.body = validated as any;
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue: z.ZodIssue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        
        logger.warn({
          path: request.url,
          method: request.method,
          errors,
        }, 'Validation failed');
        
        return reply.status(400).send({
          error: 'Validation failed',
          details: errors,
        });
      }
      
      throw error;
    }
  };
}

export function validateParams<T>(schema: z.ZodSchema<T>) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const validated = schema.parse(request.params);
      request.params = validated as any;
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue: z.ZodIssue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        
        return reply.status(400).send({
          error: 'Invalid parameters',
          details: errors,
        });
      }
      
      throw error;
    }
  };
}

export function validateQuery<T>(schema: z.ZodSchema<T>) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const validated = schema.parse(request.query);
      request.query = validated as any;
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue: z.ZodIssue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));
        
        return reply.status(400).send({
          error: 'Invalid query parameters',
          details: errors,
        });
      }
      
      throw error;
    }
  };
}
