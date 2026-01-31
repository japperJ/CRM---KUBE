// src/utils/api-response.ts
// Standardized API response format for all routes

export interface ApiResponse<T = any> {
  data: T | null;
  error: string | null;
  meta?: ResponseMeta;
}

export interface ResponseMeta {
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  timestamp?: string;
  requestId?: string;
}

export interface PaginatedData<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Success response helpers
export function success<T>(data: T, meta?: ResponseMeta): ApiResponse<T> {
  return {
    data,
    error: null,
    meta: {
      ...meta,
      timestamp: new Date().toISOString()
    }
  };
}

export function paginatedSuccess<T>(
  items: T[],
  total: number,
  page: number,
  limit: number
): ApiResponse<T[]> {
  const totalPages = Math.ceil(total / limit);
  
  return {
    data: items,
    error: null,
    meta: {
      total,
      page,
      limit,
      totalPages,
      timestamp: new Date().toISOString()
    }
  };
}

// Error response helpers
export function error(message: string, data: null = null): ApiResponse<null> {
  return {
    data,
    error: message,
    meta: {
      timestamp: new Date().toISOString()
    }
  };
}

export function notFound(resource: string): ApiResponse<null> {
  return error(`${resource} not found`);
}

export function validationError(message: string): ApiResponse<null> {
  return error(message);
}

export function unauthorized(): ApiResponse<null> {
  return error('Unauthorized');
}

export function forbidden(): ApiResponse<null> {
  return error('Forbidden');
}

// HTTP status code helpers for common scenarios
export const HttpStatus = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500
} as const;
