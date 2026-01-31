// Simple metrics collection (no external dependencies)
// For production Prometheus metrics, install: npm install prom-client

interface RequestMetrics {
  method: string;
  route: string;
  statusCode: number;
  durationMs: number;
  timestamp: number;
}

interface ErrorMetrics {
  route: string;
  errorType: string;
  timestamp: number;
}

// In-memory storage (resets on restart)
const requestMetrics: RequestMetrics[] = [];
const errorMetrics: ErrorMetrics[] = [];
const MAX_STORED_REQUESTS = 10000;

// Buckets for response time histogram (in ms)
const durationBuckets = [10, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

export function incrementRequestCount(method: string, route: string, statusCode: number, durationMs: number) {
  requestMetrics.push({
    method,
    route,
    statusCode,
    durationMs,
    timestamp: Date.now()
  });

  // Prevent memory bloat
  if (requestMetrics.length > MAX_STORED_REQUESTS) {
    requestMetrics.splice(0, requestMetrics.length - MAX_STORED_REQUESTS);
  }
}

export function recordError(route: string, errorType: string) {
  errorMetrics.push({
    route,
    errorType,
    timestamp: Date.now()
  });

  if (errorMetrics.length > 1000) {
    errorMetrics.splice(0, errorMetrics.length - 1000);
  }
}

function getDurationBucket(durationMs: number): string {
  for (const bucket of durationBuckets) {
    if (durationMs <= bucket) return `<=${bucket}ms`;
  }
  return '>10000ms';
}

export function getMetrics(): string {
  const now = Date.now();
  const oneMinuteAgo = now - 60 * 1000;
  const fiveMinutesAgo = now - 5 * 60 * 1000;

  // Calculate stats
  const totalRequests = requestMetrics.length;
  const requestsLastMinute = requestMetrics.filter(r => r.timestamp > oneMinuteAgo).length;
  const requestsLast5Minutes = requestMetrics.filter(r => r.timestamp > fiveMinutesAgo).length;

  // Status code distribution
  const statusCodes: Record<string, number> = {};
  requestMetrics.forEach(r => {
    const bucket = Math.floor(r.statusCode / 100) + 'xx';
    statusCodes[bucket] = (statusCodes[bucket] || 0) + 1;
  });

  // Duration distribution
  const durations: Record<string, number> = {};
  requestMetrics.forEach(r => {
    const bucket = getDurationBucket(r.durationMs);
    durations[bucket] = (durations[bucket] || 0) + 1;
  });

  // Error count
  const totalErrors = errorMetrics.length;
  const errorsLastMinute = errorMetrics.filter(e => e.timestamp > oneMinuteAgo).length;

  // Generate Prometheus-style output
  return `# Simple API Metrics (In-Memory)
# Note: Install prom-client for production Prometheus integration

# Total requests
total_requests ${totalRequests}
requests_last_minute ${requestsLastMinute}
requests_last_5_minutes ${requestsLast5Minutes}

# Status code distribution
${Object.entries(statusCodes).map(([code, count]) => `status_code_${code} ${count}`).join('\n')}

# Response time distribution (ms)
${Object.entries(durations).map(([bucket, count]) => `response_time_${bucket.replace(/[^a-z0-9]/g, '_')} ${count}`).join('\n')}

# Error metrics
error_count ${totalErrors}
errors_last_minute ${errorsLastMinute}

# Memory usage (Node.js)
memory_used_mb ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}
memory_total_mb ${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}
`;
}

export function registerMetrics() {
  // Placeholder for prom-client integration
  // To enable Prometheus: npm install prom-client
  // Then replace this file with proper Prometheus implementation
}

// Get recent errors for health checks
export function getRecentErrors(minutes: number = 5): ErrorMetrics[] {
  const cutoff = Date.now() - minutes * 60 * 1000;
  return errorMetrics.filter(e => e.timestamp > cutoff);
}
