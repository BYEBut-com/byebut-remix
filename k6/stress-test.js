import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('errors');

// Stress test configuration - high load
export const options = {
  stages: [
    { duration: '1m', target: 100 },  // Ramp up to 100 users
    { duration: '3m', target: 200 },  // Ramp up to 200 users
    { duration: '3m', target: 500 },  // Ramp up to 500 users
    { duration: '5m', target: 500 },  // Stay at 500 users (stress)
    { duration: '3m', target: 1000 }, // Ramp up to 1000 users (extreme stress)
    { duration: '5m', target: 1000 }, // Stay at 1000 users
    { duration: '3m', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000', 'p(99)<5000'], // More lenient thresholds for stress test
    http_req_failed: ['rate<0.05'], // Allow up to 5% errors under stress
    errors: ['rate<0.05'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3002';

export default function () {
  // Simulate realistic user behavior
  const scenarios = [
    () => {
      // Scenario 1: Health check
      let res = http.get(`${BASE_URL}/health`);
      check(res, { 'health status 200': (r) => r.status === 200 }) || errorRate.add(1);
    },
    () => {
      // Scenario 2: Landing page
      let res = http.get(`${BASE_URL}/`);
      check(res, { 'landing status 200': (r) => r.status === 200 }) || errorRate.add(1);
    },
    () => {
      // Scenario 3: API endpoint (simulated)
      let res = http.get(`${BASE_URL}/api/organizations`, {
        headers: { 'Content-Type': 'application/json' },
      });
      check(res, { 'api status < 500': (r) => r.status < 500 }) || errorRate.add(1);
    },
  ];

  // Execute random scenario
  const scenario = scenarios[Math.floor(Math.random() * scenarios.length)];
  scenario();

  sleep(Math.random() * 2);
}

export function handleSummary(data) {
  return {
    'stdout': textSummary(data, { indent: ' ', enableColors: true }),
    'stress-summary.json': JSON.stringify(data),
  };
}
