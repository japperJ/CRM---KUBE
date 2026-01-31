export interface RetryOptions {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  jitter: boolean;
  retryableErrors?: string[];
}

export const defaultRetryOptions: RetryOptions = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  backoffMultiplier: 2,
  jitter: true,
};

function calculateDelay(attempt: number, options: RetryOptions): number {
  const exponentialDelay = options.baseDelay * Math.pow(options.backoffMultiplier, attempt);
  const cappedDelay = Math.min(exponentialDelay, options.maxDelay);
  
  if (options.jitter) {
    const jitter = Math.random() * 0.3 * cappedDelay;
    return Math.floor(cappedDelay + jitter);
  }
  
  return Math.floor(cappedDelay);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isRetryableError(error: unknown, retryableErrors?: string[]): boolean {
  if (!retryableErrors || retryableErrors.length === 0) {
    return true;
  }
  
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorName = error instanceof Error ? error.name : 'Unknown';
  
  return retryableErrors.some(pattern => 
    errorMessage.includes(pattern) || 
    errorName.includes(pattern)
  );
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const opts = { ...defaultRetryOptions, ...options };
  
  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const isLastAttempt = attempt === opts.maxRetries;
      
      if (isLastAttempt) {
        throw error;
      }
      
      if (!isRetryableError(error, opts.retryableErrors)) {
        throw error;
      }
      
      const delay = calculateDelay(attempt, opts);
      await sleep(delay);
    }
  }
  
  throw new Error('Retry loop exited unexpectedly');
}

export class RetryableError extends Error {
  constructor(
    message: string,
    public readonly attempt: number,
    public readonly maxRetries: number
  ) {
    super(message);
    this.name = 'RetryableError';
  }
}
