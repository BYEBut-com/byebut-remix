import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

// Spike test configuration - sudden load spike
export const options = {
  stages: [
    { duration: '2m', target: 10 },   // Normal load
    { duration: '30s', target: 500 },  // SPIKE: sudden jump to 500 users
    { duration: '1m', target: 500 },   // Stay at spike level
    { duration: '30s', target: 10 },   // Drop back to normal
    { duration: '2m', target: 10 },   // Recovery period
  ],
  thresholds: {
    http_req_duration: ['p(95)<3000'], // Very lenient during spike
    http_req_failed: ['rate<0.10'],    // Allow up to 10% errors during spike
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3002';

export default function () {
  // Focus on critical endpoints during spike
  let res = http.get(`${BASE_URL}/health`);
  check(res, {
    'health status 200': (r) => r.status === 200,
    'response time < 3s': (r) => r.timings.duration < 3000,
  }) || errorRate.add(1);
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
    'spike-summary.json': JSON.stringify(data),
  };
}
