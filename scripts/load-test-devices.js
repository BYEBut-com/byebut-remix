/**
 * ByeBut Backend - Load Testing Script for Device Endpoints
 *
 * Script para pruebas de carga de endpoints de devices:
 * - POST /api/v1/devices/register
 * - POST /api/v1/devices/heartbeat
 *
 * Usage:
 *   node scripts/load-test-devices.js --endpoint heartbeat --concurrent 50 --duration 30
 *   node scripts/load-test-devices.js --endpoint register --concurrent 20 --duration 60
 *
 * Requirements:
 * - JWT token para autenticación (set DEVICE_JWT env var)
 * - Server corriendo en http://localhost:3102
 */

import http from 'http';
import { URL } from 'url';
import { randomUUID } from 'crypto';

// Parse command line arguments
const args = process.argv.slice(2);
const flags = {};
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    const key = args[i].slice(2);
    const value = args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true;
    flags[key] = value;
    if (value !== true) i++;
  }
}

const endpoint = flags.endpoint || 'heartbeat';
const concurrent = parseInt(flags.concurrent) || 50;
const duration = parseInt(flags.duration) || 30;
const baseUrl = flags.url || 'http://localhost:3102';
const jwtToken = process.env.DEVICE_JWT || process.env.TEST_JWT;

if (!jwtToken) {
  console.error('ERROR: DEVICE_JWT or TEST_JWT environment variable is required');
  console.error('Usage: DEVICE_JWT=your-token node scripts/load-test-devices.js');
  process.exit(1);
}

const endpoints = {
  heartbeat: {
    method: 'POST',
    path: '/api/v1/devices/heartbeat',
    body: JSON.stringify({
      status: 'online',
      battery_level: 85,
      metadata: { test: true },
    }),
  },
  register: {
    method: 'POST',
    path: '/api/v1/devices/register',
    body: JSON.stringify({
      device_id: `test-device-${Date.now()}-${randomUUID().slice(0, 8)}`,
      device_type: 'laptop',
      device_name: 'Test Load Device',
      storage_mode: 'local',
      metadata: { load_test: true },
    }),
  },
};

const config = endpoints[endpoint];
if (!config) {
  console.error(
    `ERROR: Unknown endpoint '${endpoint}'. Available: ${Object.keys(endpoints).join(', ')}`
  );
  process.exit(1);
}

// Load testing metrics
let totalRequests = 0;
let successfulRequests = 0;
let failedRequests = 0;
let totalLatency = 0;
let minLatency = Infinity;
let maxLatency = 0;
const latencyBuckets = {
  '<10ms': 0,
  '10-50ms': 0,
  '50-100ms': 0,
  '100-500ms': 0,
  '500ms-1s': 0,
  '>1s': 0,
};

function makeRequest() {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const url = new URL(config.path, baseUrl);

    const options = {
      method: config.method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwtToken}`,
      },
    };

    const req = http.request(url, options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        const latency = Date.now() - startTime;
        totalRequests++;
        totalLatency += latency;
        minLatency = Math.min(minLatency, latency);
        maxLatency = Math.max(maxLatency, latency);

        // Bucket latency
        if (latency < 10) latencyBuckets['<10ms']++;
        else if (latency < 50) latencyBuckets['10-50ms']++;
        else if (latency < 100) latencyBuckets['50-100ms']++;
        else if (latency < 500) latencyBuckets['100-500ms']++;
        else if (latency < 1000) latencyBuckets['500ms-1s']++;
        else latencyBuckets['>1s']++;

        if (res.statusCode >= 200 && res.statusCode < 300) {
          successfulRequests++;
        } else {
          failedRequests++;
        }

        resolve();
      });
    });

    req.on('error', () => {
      const latency = Date.now() - startTime;
      totalRequests++;
      totalLatency += latency;
      failedRequests++;
      resolve();
    });

    req.write(config.body);
    req.end();
  });
}

async function runLoadTest() {
  console.log('='.repeat(60));
  console.log('ByeBut Load Testing - Device Endpoints');
  console.log('='.repeat(60));
  console.log(`Endpoint:    ${endpoint} ${config.method} ${config.path}`);
  console.log(`URL:         ${baseUrl}`);
  console.log(`Concurrent:  ${concurrent}`);
  console.log(`Duration:    ${duration}s`);
  console.log('='.repeat(60));
  console.log();

  const startTime = Date.now();
  const endTime = startTime + duration * 1000;

  // Start concurrent workers
  const workers = [];
  for (let i = 0; i < concurrent; i++) {
    workers.push(
      (async () => {
        while (Date.now() < endTime) {
          await makeRequest();
          // Small delay to prevent overwhelming the server
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      })()
    );
  }

  await Promise.all(workers);

  const actualDuration = (Date.now() - startTime) / 1000;
  const avgLatency = totalRequests > 0 ? totalLatency / totalRequests : 0;
  const rps = totalRequests / actualDuration;

  console.log();
  console.log('='.repeat(60));
  console.log('Results');
  console.log('='.repeat(60));
  console.log(`Total Requests:     ${totalRequests}`);
  console.log(
    `Successful:         ${successfulRequests} (${((successfulRequests / totalRequests) * 100).toFixed(2)}%)`
  );
  console.log(
    `Failed:             ${failedRequests} (${((failedRequests / totalRequests) * 100).toFixed(2)}%)`
  );
  console.log(`Requests/sec:       ${rps.toFixed(2)}`);
  console.log(`Actual Duration:    ${actualDuration.toFixed(2)}s`);
  console.log();
  console.log('Latency Statistics:');
  console.log(`  Average:           ${avgLatency.toFixed(2)}ms`);
  console.log(`  Min:               ${minLatency === Infinity ? 0 : minLatency}ms`);
  console.log(`  Max:               ${maxLatency}ms`);
  console.log();
  console.log('Latency Distribution:');
  for (const [bucket, count] of Object.entries(latencyBuckets)) {
    const percentage = totalRequests > 0 ? ((count / totalRequests) * 100).toFixed(2) : 0;
    console.log(`  ${bucket.padEnd(12)} ${count.toString().padStart(6)} (${percentage}%)`);
  }
  console.log('='.repeat(60));
}

runLoadTest().catch(console.error);
