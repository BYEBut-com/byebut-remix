import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

// Soak test configuration - long duration at moderate load
export const options = {
  stages: [
    { duration: '5m', target: 50 },   // Ramp up
    { duration: '2h', target: 50 },   // Soak for 2 hours
    { duration: '5m', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000', 'p(99)<2000'],
    http_req_failed: ['rate<0.01'], // Must maintain low error rate over long duration
    errors: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3002';

export default function () {
  // Test various endpoints
  let healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, { 'health status 200': (r) => r.status === 200 }) || errorRate.add(1);

  sleep(1);

  let landingRes = http.get(`${BASE_URL}/`);
  check(landingRes, { 'landing status 200': (r) => r.status === 200 }) || errorRate.add(1);

  sleep(Math.random() * 5); // Variable sleep to simulate real users
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
    'soak-summary.json': JSON.stringify(data),
  };
}
