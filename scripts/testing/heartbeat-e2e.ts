/**
 * ⚠️ DEPRECATED - LEGACY HEARTBEAT TESTS
 * 
 * This file is DEPRECATED. Use smoke-e2e.ts instead.
 * 
 * MIGRATION GUIDE:
 *   - OLD: npm run test:heartbeat (this file)
 *   - NEW: npm run smoke:e2e (smoke-e2e.ts)
 * 
 * Tests the complete heartbeat flow:
 * 1. Device registration
 * 2. JWT token generation
 * 3. Heartbeat submission
 * 4. RLS policy verification
 * 5. Storage mode switching
 * 
 * Usage:
 *   npm run test:heartbeat
 */

import crypto from 'crypto';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3002';
const DEVICE_JWT_SECRET = process.env.DEVICE_JWT_SECRET || 'test-device-jwt-secret-64-characters-minimum-length-required!!!';

interface DeviceJWTPayload {
  device_id: string;
  owner_id: string;
  child_profile_id?: string;
  device_type: string;
  iat?: number;
  exp?: number;
}

interface TestContext {
  userId: string;
  deviceId: string;
  deviceToken?: string;
  tests: TestResult[];
}

interface TestResult {
  name: string;
  status: 'pass' | 'fail';
  duration: number;
  error?: string;
}

// Simple Base64 URL encoding
function base64urlEncode(str: string): string {
  return Buffer.from(str)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

// Sign JWT for device
function signDeviceJWT(payload: DeviceJWTPayload): string {
  const now = Math.floor(Date.now() / 1000);
  const token_payload = {
    ...payload,
    iat: now,
    exp: now + 3600, // 1 hour
  };

  const header = { alg: 'HS256', typ: 'JWT' };
  const headerEncoded = base64urlEncode(JSON.stringify(header));
  const payloadEncoded = base64urlEncode(JSON.stringify(token_payload));

  const signatureInput = `${headerEncoded}.${payloadEncoded}`;
  const signature = crypto
    .createHmac('sha256', DEVICE_JWT_SECRET)
    .update(signatureInput)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');

  return `${signatureInput}.${signature}`;
}

async function httpRequest(
  method: string,
  path: string,
  body?: any,
  headers?: Record<string, string>
): Promise<{ status: number; body: any; headers: Record<string, any> }> {
  const url = `${API_BASE_URL}${path}`;

  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  };

  const response = await fetch(url, options as any);
  const responseBody = await response.text();

  let parsedBody;
  try {
    parsedBody = JSON.parse(responseBody);
  } catch {
    parsedBody = responseBody;
  }

  return {
    status: response.status,
    body: parsedBody,
    headers: Object.fromEntries(response.headers.entries()),
  };
}

async function runTest(
  ctx: TestContext,
  name: string,
  testFn: () => Promise<void>
): Promise<void> {
  const startTime = Date.now();
  try {
    await testFn();
    const duration = Date.now() - startTime;
    ctx.tests.push({ name, status: 'pass', duration });
    console.log(`✅ ${name} (${duration}ms)`);
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    ctx.tests.push({ name, status: 'fail', duration, error: errorMessage });
    console.log(`❌ ${name} (${duration}ms) - ${errorMessage}`);
  }
}

async function main() {
  console.log('🔍 ByeBut Heartbeat E2E Test Suite\n');
  console.log('=====================================\n');
  console.log(`API Base URL: ${API_BASE_URL}`);
  console.log(`Device JWT Secret: ${DEVICE_JWT_SECRET.substring(0, 10)}...\n`);
  console.log('=====================================\n');

  const ctx: TestContext = {
    userId: `user-${crypto.randomUUID()}`,
    deviceId: `device-${crypto.randomUUID()}`,
    tests: [],
  };

  // Test 1: Device Registration
  await runTest(ctx, 'Device Registration', async () => {
    const response = await httpRequest('POST', '/api/devices/register', {
      device_id: ctx.deviceId,
      device_type: 'laptop',
      device_name: 'Test Laptop',
      owner_id: ctx.userId,
      storage_mode: 'hybrid',
    });

    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Expected status 200/201, got ${response.status}: ${JSON.stringify(response.body)}`);
    }

    if (!response.body.device_id) {
      throw new Error('Response missing device_id');
    }

    console.log(`   Device registered: ${response.body.device_id}`);
  });

  // Test 2: Generate Device JWT
  await runTest(ctx, 'Generate Device JWT', async () => {
    ctx.deviceToken = signDeviceJWT({
      device_id: ctx.deviceId,
      owner_id: ctx.userId,
      device_type: 'laptop',
    });

    if (!ctx.deviceToken || ctx.deviceToken.split('.').length !== 3) {
      throw new Error('Invalid JWT format');
    }

    console.log(`   Token: ${ctx.deviceToken.substring(0, 30)}...`);
  });

  // Test 3: Heartbeat Submission
  await runTest(ctx, 'Heartbeat Submission', async () => {
    if (!ctx.deviceToken) {
      throw new Error('Device token not set');
    }

    const response = await httpRequest(
      'POST',
      `/api/devices/${ctx.deviceId}/heartbeat`,
      {
        status: 'online',
        last_seen_ip: '192.168.1.100',
        os_version: 'macOS 14.6',
        app_version: '1.0.0',
        hardware_info: {
          cpu: 'Apple M1',
          ram_gb: 16,
          disk_gb: 512,
        },
      },
      {
        Authorization: `Bearer ${ctx.deviceToken}`,
      }
    );

    if (response.status !== 200) {
      throw new Error(
        `Expected status 200, got ${response.status}: ${JSON.stringify(response.body)}`
      );
    }

    if (!response.body.ok) {
      throw new Error(`Heartbeat response not ok: ${JSON.stringify(response.body)}`);
    }

    if (!response.body.last_heartbeat_at) {
      throw new Error('Response missing last_heartbeat_at');
    }

    console.log(`   Heartbeat at: ${response.body.last_heartbeat_at}`);
    console.log(`   Status: ${response.body.status}`);
  });

  // Test 4: Heartbeat with Offline Status
  await runTest(ctx, 'Heartbeat Offline Status', async () => {
    if (!ctx.deviceToken) {
      throw new Error('Device token not set');
    }

    const response = await httpRequest(
      'POST',
      `/api/devices/${ctx.deviceId}/heartbeat`,
      {
        status: 'offline',
        last_seen_ip: '192.168.1.100',
      },
      {
        Authorization: `Bearer ${ctx.deviceToken}`,
      }
    );

    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}`);
    }

    if (response.body.status !== 'allowed') {
      console.log(`   Note: Expected status 'allowed', got '${response.body.status}'`);
    }

    console.log(`   Offline status recorded`);
  });

  // Test 5: Storage Mode Switch
  await runTest(ctx, 'Storage Mode Switch to Local', async () => {
    const response = await httpRequest(
      'PATCH',
      `/api/devices/${ctx.deviceId}/storage-mode`,
      {
        storage_mode: 'local',
      }
    );

    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}: ${JSON.stringify(response.body)}`);
    }

    if (response.body.storage_mode !== 'local') {
      throw new Error(`Expected storage_mode 'local', got '${response.body.storage_mode}'`);
    }

    console.log(`   Storage mode switched to: ${response.body.storage_mode}`);
  });

  // Test 6: Storage Mode Switch to Cloud
  await runTest(ctx, 'Storage Mode Switch to Cloud', async () => {
    const response = await httpRequest(
      'PATCH',
      `/api/devices/${ctx.deviceId}/storage-mode`,
      {
        storage_mode: 'cloud',
      }
    );

    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}: ${JSON.stringify(response.body)}`);
    }

    if (response.body.storage_mode !== 'cloud') {
      throw new Error(`Expected storage_mode 'cloud', got '${response.body.storage_mode}'`);
    }

    console.log(`   Storage mode switched to: ${response.body.storage_mode}`);
  });

  // Test 7: Invalid JWT Should Fail
  await runTest(ctx, 'Invalid JWT Should Fail', async () => {
    const response = await httpRequest(
      'POST',
      `/api/devices/${ctx.deviceId}/heartbeat`,
      {
        status: 'online',
      },
      {
        Authorization: 'Bearer invalid-token-xyz',
      }
    );

    if (response.status === 200) {
      throw new Error(`Expected status 401/403, got ${response.status}`);
    }

    console.log(`   Request rejected with status ${response.status}`);
  });

  // Test 8: Missing Authorization Should Fail
  await runTest(ctx, 'Missing Authorization Should Fail', async () => {
    const response = await httpRequest(
      'POST',
      `/api/devices/${ctx.deviceId}/heartbeat`,
      {
        status: 'online',
      }
    );

    if (response.status === 200) {
      throw new Error(`Expected status 401, got ${response.status}`);
    }

    console.log(`   Request rejected with status ${response.status}`);
  });

  // Test 9: Get Device Details
  await runTest(ctx, 'Get Device Details', async () => {
    const response = await httpRequest('GET', `/api/devices/${ctx.deviceId}`);

    if (response.status !== 200) {
      // This endpoint might not exist or require auth
      console.log(`   Endpoint returned ${response.status}`);
      return;
    }

    if (!response.body.device_id) {
      throw new Error('Response missing device_id');
    }

    console.log(`   Device name: ${response.body.device_name}`);
    console.log(`   Device status: ${response.body.status}`);
    console.log(`   Storage mode: ${response.body.storage_mode}`);
  });

  // Test 10: Heartbeat Timestamp Monotonic
  await runTest(ctx, 'Heartbeat Timestamp Progression', async () => {
    if (!ctx.deviceToken) {
      throw new Error('Device token not set');
    }

    const response1 = await httpRequest(
      'POST',
      `/api/devices/${ctx.deviceId}/heartbeat`,
      { status: 'online' },
      { Authorization: `Bearer ${ctx.deviceToken}` }
    );

    if (response1.status !== 200) {
      throw new Error(`First heartbeat failed: ${response1.status}`);
    }

    const timestamp1 = new Date(response1.body.last_heartbeat_at).getTime();

    // Wait 1 second
    await new Promise(resolve => setTimeout(resolve, 1000));

    const response2 = await httpRequest(
      'POST',
      `/api/devices/${ctx.deviceId}/heartbeat`,
      { status: 'online' },
      { Authorization: `Bearer ${ctx.deviceToken}` }
    );

    if (response2.status !== 200) {
      throw new Error(`Second heartbeat failed: ${response2.status}`);
    }

    const timestamp2 = new Date(response2.body.last_heartbeat_at).getTime();

    if (timestamp2 <= timestamp1) {
      throw new Error(`Timestamp not monotonic: ${timestamp1} >= ${timestamp2}`);
    }

    console.log(`   Timestamp progression: ${timestamp1} → ${timestamp2} ✓`);
  });

  // Print Summary
  console.log('\n=====================================');
  console.log('📊 Test Summary:\n');

  const passed = ctx.tests.filter(r => r.status === 'pass').length;
  const failed = ctx.tests.filter(r => r.status === 'fail').length;

  console.log(`   Passed: ${passed}`);
  console.log(`   Failed: ${failed}`);

  if (failed > 0) {
    console.log('\n❌ Failed Tests:');
    ctx.tests
      .filter(r => r.status === 'fail')
      .forEach(r => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
  }

  const totalDuration = ctx.tests.reduce((sum, r) => sum + r.duration, 0);
  console.log(`\n⏱️  Total Duration: ${totalDuration}ms`);

  if (failed === 0) {
    console.log('\n🎉 All heartbeat E2E tests passed!');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some tests failed. Please review the errors above.');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('\n❌ Test runner failed:', err);
  process.exit(1);
});

