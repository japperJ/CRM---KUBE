import client from 'prom-client';

const register = new client.Registry();

client.collectDefaultMetrics({
  register,
  prefix: 'nodejs_',
  gcDurationBuckets: [0.001, 0.01, 0.1, 1, 2, 5],
});

export const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
});

export const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
});

export const httpRequestErrorsTotal = new client.Counter({
  name: 'http_request_errors_total',
  help: 'Total number of HTTP request errors',
  labelNames: ['method', 'route', 'error_type'],
});

export const dbConnectionsActive = new client.Gauge({
  name: 'db_connections_active',
  help: 'Number of active database connections',
  labelNames: ['pool'],
});

export const dbQueryDuration = new client.Histogram({
  name: 'db_query_duration_seconds',
  help: 'Duration of database queries in seconds',
  labelNames: ['operation', 'table'],
  buckets: [0.001, 0.01, 0.1, 0.5, 1, 2, 5],
});

export const businessMetrics = {
  organizationsTotal: new client.Gauge({
    name: 'business_organizations_total',
    help: 'Total number of organizations',
  }),
  usersActive: new client.Gauge({
    name: 'business_users_active',
    help: 'Number of active users (logged in within 24h)',
  }),
  contactsTotal: new client.Gauge({
    name: 'business_contacts_total',
    help: 'Total number of contacts',
  }),
  opportunitiesTotal: new client.Gauge({
    name: 'business_opportunities_total',
    help: 'Total number of opportunities',
  }),
  webhookDeliveriesTotal: new client.Counter({
    name: 'webhook_deliveries_total',
    help: 'Total webhook deliveries',
    labelNames: ['status'],
  }),
};

register.registerMetric(httpRequestDuration);
register.registerMetric(httpRequestsTotal);
register.registerMetric(httpRequestErrorsTotal);
register.registerMetric(dbConnectionsActive);
register.registerMetric(dbQueryDuration);
register.registerMetric(businessMetrics.organizationsTotal);
register.registerMetric(businessMetrics.usersActive);
register.registerMetric(businessMetrics.contactsTotal);
register.registerMetric(businessMetrics.opportunitiesTotal);
register.registerMetric(businessMetrics.webhookDeliveriesTotal);

export function recordHttpRequest(
  method: string,
  route: string,
  statusCode: number,
  durationMs: number
): void {
  const durationSeconds = durationMs / 1000;
  const normalizedRoute = route.replace(/\/([0-9a-f-]+)/g, '/:id');
  
  httpRequestDuration.observe(
    { method, route: normalizedRoute, status_code: statusCode.toString() },
    durationSeconds
  );
  httpRequestsTotal.inc({ method, route: normalizedRoute, status_code: statusCode.toString() });
}

export function recordHttpError(
  method: string,
  route: string,
  errorType: string
): void {
  const normalizedRoute = route.replace(/\/([0-9a-f-]+)/g, '/:id');
  httpRequestErrorsTotal.inc({ method, route: normalizedRoute, error_type: errorType });
}

export function updateDbConnectionsActive(count: number, pool: string = 'default'): void {
  dbConnectionsActive.set({ pool }, count);
}

export function recordDbQuery(operation: string, table: string, durationMs: number): void {
  const durationSeconds = durationMs / 1000;
  dbQueryDuration.observe({ operation, table }, durationSeconds);
}

export async function getPrometheusMetrics(): Promise<string> {
  return register.metrics();
}

export { register };
