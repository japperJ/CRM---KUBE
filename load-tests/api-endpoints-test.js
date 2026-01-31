import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('errors');
const requestDuration = new Trend('request_duration');

export const options = {
  stages: [
    { duration: '2m', target: 200 },
    { duration: '5m', target: 200 },
    { duration: '5m', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.1'],
    errors: ['rate<0.1'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3001';

export function setup() {
  const loginRes = http.post(`${BASE_URL}/auth/login`, {
    email: __ENV.TEST_EMAIL || 'admin@crm.local',
    password: __ENV.TEST_PASSWORD || 'Admin123!',
    organizationId: __ENV.TEST_ORG_ID || '00000000-0000-0000-0000-000000000001',
  });

  check(loginRes, {
    'login successful': (r) => r.status === 200,
  });

  return { token: loginRes.json('accessToken') };
}

export default function (data) {
  const response = http.get(`${BASE_URL}/v1/contacts`, {
    headers: {
      'Authorization': `Bearer ${data.token}`,
    },
  });

  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  errorRate.add(!success);
  requestDuration.add(response.timings.duration);

  sleep(1);
}
