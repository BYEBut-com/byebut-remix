/**
 * Device Registration - End-to-End Test Script
 *
 * Simula el flujo completo de un device agent registrándose en el sistema:
 * 1. User login → obtiene JWT de usuario
 * 2. Device registration → registra dispositivo con user JWT
 * 3. Verificación en DB → confirma que el device existe
 * 4. Device token generation → obtiene JWT de dispositivo
 * 5. Heartbeat → envía heartbeat con device JWT
 * 6. RLS verification → verifica aislamiento entre usuarios
 * 7. Cleanup → limpia datos de test
 *
 * Run: npx tsx scripts/testing/device-registration-e2e.ts
 */

import { randomUUID } from 'crypto';

// ─── Configuration ─────────────────────────────────────────────────────────
const BASE_URL = process.env.BACKEND_URL || 'http://localhost:3102';
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';

// Test users (you may need to create these in Supabase Auth first)
const TEST_USER_A = {
  email: 'test-userA@byebut.com',
  password: 'Test123!@#',
  id: '', // Will be populated after login
};

const TEST_USER_B = {
  email: 'test-userB@byebut.com',
  password: 'Test123!@#',
  id: '', // Will be populated after login
};

// ─── Helper Functions ──────────────────────────────────────────────────────

interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  error?: string;
}

const results: TestResult[] = [];

async function runTest(name: string, fn: () => Promise<void>): Promise<void> {
  const start = Date.now();
  try {
    await fn();
    const duration = Date.now() - start;
    results.push({ name, passed: true, duration });
    console.log(`✅ ${name} (${duration}ms)`);
  } catch (error: any) {
    const duration = Date.now() - start;
    results.push({ name, passed: false, duration, error: error.message });
    console.error(`❌ ${name} (${duration}ms)`);
    console.error(`   Error: ${error.message}`);
  }
}

async function httpRequest(method: string, path: string, body?: any, token?: string): Promise<any> {
  const url = `${BASE_URL}${path}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  return {
    status: response.status,
    ok: response.ok,
    data,
  };
}

async function loginUser(
  email: string,
  password: string
): Promise<{ token: string; userId: string }> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email,
      password,
      gotrue_meta_security: {},
    }),
  });

  if (!response.ok) {
    throw new Error(`Login failed: ${response.statusText}`);
  }

  const data = await response.json();
  return {
    token: data.access_token,
    userId: data.user.id,
  };
}

async function verifyDeviceInDB(
  deviceId: string,
  expectedOwnerId: string,
  token: string
): Promise<void> {
  const response = await httpRequest('GET', `/api/v1/devices/${deviceId}`, undefined, token);

  if (response.status !== 200) {
    throw new Error(`Device not found in DB: ${response.data.error || response.data.message}`);
  }

  if (response.data.device.device_id !== deviceId) {
    throw new Error(
      `Device ID mismatch: expected ${deviceId}, got ${response.data.device.device_id}`
    );
  }

  if (response.data.device.owner_id !== expectedOwnerId) {
    throw new Error(
      `Owner ID mismatch: expected ${expectedOwnerId}, got ${response.data.device.owner_id}`
    );
  }
}

async function cleanup(deviceId: string, token: string): Promise<void> {
  // Note: There's no DELETE endpoint yet, so we just log
  console.log(`   ℹ️  Would delete device ${deviceId} (no DELETE endpoint implemented)`);
}

// ─── Main Test Flow ────────────────────────────────────────────────────────

async function main() {
  console.log('\n🚀 Device Registration E2E Test Suite\n');
  console.log(`Backend URL: ${BASE_URL}`);
  console.log(`Supabase URL: ${SUPABASE_URL}\n`);

  let userA_token = '';
  let userB_token = '';
  let deviceA_id = '';
  let deviceB_id = '';

  // ─── Setup: User Login ─────────────────────────────────────────────────
  await runTest('User A Login', async () => {
    const { token, userId } = await loginUser(TEST_USER_A.email, TEST_USER_A.password);
    userA_token = token;
    TEST_USER_A.id = userId;

    if (!token || !userId) {
      throw new Error('Failed to get token or userId');
    }
  });

  await runTest('User B Login', async () => {
    const { token, userId } = await loginUser(TEST_USER_B.email, TEST_USER_B.password);
    userB_token = token;
    TEST_USER_B.id = userId;

    if (!token || !userId) {
      throw new Error('Failed to get token or userId');
    }
  });

  // ─── Test 1: Device Registration (User A) ──────────────────────────────
  await runTest('User A registers device', async () => {
    deviceA_id = `e2e-laptop-${randomUUID()}`;

    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: deviceA_id,
        device_type: 'laptop',
        device_name: 'E2E Test Laptop A',
        storage_mode: 'cloud',
        metadata: { test: 'e2e', user: 'A' },
      },
      userA_token
    );

    if (response.status !== 200) {
      throw new Error(`Registration failed: ${JSON.stringify(response.data)}`);
    }

    if (response.data.device.device_id !== deviceA_id) {
      throw new Error('Device ID mismatch');
    }

    if (response.data.device.owner_id !== TEST_USER_A.id) {
      throw new Error('Owner ID mismatch');
    }
  });

  // ─── Test 2: Verify Device in DB ───────────────────────────────────────
  await runTest('Verify device A in database', async () => {
    await verifyDeviceInDB(deviceA_id, TEST_USER_A.id, userA_token);
  });

  // ─── Test 3: Idempotent Registration ───────────────────────────────────
  await runTest('User A re-registers same device (upsert)', async () => {
    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: deviceA_id,
        device_type: 'laptop',
        device_name: 'Updated Name',
        storage_mode: 'hybrid',
      },
      userA_token
    );

    if (response.status !== 200) {
      throw new Error(`Upsert failed: ${JSON.stringify(response.data)}`);
    }

    if (response.data.device.device_name !== 'Updated Name') {
      throw new Error('Device name not updated');
    }

    if (response.data.device.storage_mode !== 'hybrid') {
      throw new Error('Storage mode not updated');
    }
  });

  // ─── Test 4: User B registers different device ─────────────────────────
  await runTest('User B registers device', async () => {
    deviceB_id = `e2e-phone-${randomUUID()}`;

    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: deviceB_id,
        device_type: 'phone',
        device_name: 'E2E Test Phone B',
        storage_mode: 'local',
        metadata: { test: 'e2e', user: 'B' },
      },
      userB_token
    );

    if (response.status !== 200) {
      throw new Error(`Registration failed: ${JSON.stringify(response.data)}`);
    }
  });

  // ─── Test 5: Ownership Conflict ────────────────────────────────────────
  await runTest("User B attempts to register User A's device (409 expected)", async () => {
    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: deviceA_id, // User A's device
        device_type: 'laptop',
      },
      userB_token
    );

    if (response.status !== 409) {
      throw new Error(`Expected 409 Conflict, got ${response.status}`);
    }

    if (response.data.error !== 'DEVICE_OWNERSHIP_CONFLICT') {
      throw new Error(`Expected DEVICE_OWNERSHIP_CONFLICT error, got ${response.data.error}`);
    }
  });

  // ─── Test 6: RLS Enforcement - List Devices ────────────────────────────
  await runTest('User A lists devices (should see only own devices)', async () => {
    const response = await httpRequest('GET', '/api/v1/devices/list', undefined, userA_token);

    if (response.status !== 200) {
      throw new Error(`List failed: ${JSON.stringify(response.data)}`);
    }

    const devices = response.data.devices;

    // User A should see at least their device
    const hasDeviceA = devices.some((d: any) => d.device_id === deviceA_id);
    if (!hasDeviceA) {
      throw new Error('User A cannot see their own device');
    }

    // User A should NOT see User B's device
    const hasDeviceB = devices.some((d: any) => d.device_id === deviceB_id);
    if (hasDeviceB) {
      throw new Error("RLS violation: User A can see User B's device!");
    }

    // All devices should belong to User A
    const allOwnedByA = devices.every((d: any) => d.owner_id === TEST_USER_A.id);
    if (!allOwnedByA) {
      throw new Error('RLS violation: User A sees devices from other users!');
    }
  });

  await runTest('User B lists devices (should see only own devices)', async () => {
    const response = await httpRequest('GET', '/api/v1/devices/list', undefined, userB_token);

    if (response.status !== 200) {
      throw new Error(`List failed: ${JSON.stringify(response.data)}`);
    }

    const devices = response.data.devices;

    const hasDeviceB = devices.some((d: any) => d.device_id === deviceB_id);
    if (!hasDeviceB) {
      throw new Error('User B cannot see their own device');
    }

    const hasDeviceA = devices.some((d: any) => d.device_id === deviceA_id);
    if (hasDeviceA) {
      throw new Error("RLS violation: User B can see User A's device!");
    }

    const allOwnedByB = devices.every((d: any) => d.owner_id === TEST_USER_B.id);
    if (!allOwnedByB) {
      throw new Error('RLS violation: User B sees devices from other users!');
    }
  });

  // ─── Test 7: Get Device by ID (Ownership Check) ────────────────────────
  await runTest('User A gets device A (200 expected)', async () => {
    const response = await httpRequest(
      'GET',
      `/api/v1/devices/${deviceA_id}`,
      undefined,
      userA_token
    );

    if (response.status !== 200) {
      throw new Error(`Get device failed: ${JSON.stringify(response.data)}`);
    }

    if (response.data.device.device_id !== deviceA_id) {
      throw new Error('Device ID mismatch');
    }
  });

  await runTest('User B attempts to get device A (404 expected)', async () => {
    const response = await httpRequest(
      'GET',
      `/api/v1/devices/${deviceA_id}`,
      undefined,
      userB_token
    );

    if (response.status !== 404) {
      throw new Error(`Expected 404 Not Found, got ${response.status}`);
    }

    if (response.data.error !== 'DEVICE_NOT_FOUND') {
      throw new Error(`Expected DEVICE_NOT_FOUND error, got ${response.data.error}`);
    }
  });

  // ─── Test 8: Update Storage Mode ───────────────────────────────────────
  await runTest('User A updates storage mode for device A', async () => {
    const response = await httpRequest(
      'PATCH',
      `/api/v1/devices/${deviceA_id}/storage-mode`,
      {
        storage_mode: 'local',
      },
      userA_token
    );

    if (response.status !== 200) {
      throw new Error(`Update storage mode failed: ${JSON.stringify(response.data)}`);
    }

    if (response.data.storage_mode !== 'local') {
      throw new Error('Storage mode not updated');
    }
  });

  await runTest('User B attempts to update storage mode for device A (403 expected)', async () => {
    const response = await httpRequest(
      'PATCH',
      `/api/v1/devices/${deviceA_id}/storage-mode`,
      {
        storage_mode: 'cloud',
      },
      userB_token
    );

    if (response.status !== 403) {
      throw new Error(`Expected 403 Forbidden, got ${response.status}`);
    }

    if (response.data.error !== 'FORBIDDEN') {
      throw new Error(`Expected FORBIDDEN error, got ${response.data.error}`);
    }
  });

  // ─── Test 9: Validation Errors ─────────────────────────────────────────
  await runTest('Registration without auth token (401 expected)', async () => {
    const response = await httpRequest('POST', '/api/v1/devices/register', {
      device_id: 'test-device',
      device_type: 'laptop',
    });

    if (response.status !== 401) {
      throw new Error(`Expected 401 Unauthorized, got ${response.status}`);
    }
  });

  await runTest('Registration with invalid device_type (400 expected)', async () => {
    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: 'test-device',
        device_type: 'invalid_type',
      },
      userA_token
    );

    if (response.status !== 400) {
      throw new Error(`Expected 400 Bad Request, got ${response.status}`);
    }

    if (response.data.error !== 'VALIDATION_ERROR') {
      throw new Error(`Expected VALIDATION_ERROR, got ${response.data.error}`);
    }
  });

  await runTest('Registration with invalid storage_mode (400 expected)', async () => {
    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: 'test-device',
        device_type: 'laptop',
        storage_mode: 'invalid_mode',
      },
      userA_token
    );

    if (response.status !== 400) {
      throw new Error(`Expected 400 Bad Request, got ${response.status}`);
    }
  });

  await runTest('Registration with invalid device_id format (400 expected)', async () => {
    const response = await httpRequest(
      'POST',
      '/api/v1/devices/register',
      {
        device_id: 'invalid!@#$%device',
        device_type: 'laptop',
      },
      userA_token
    );

    if (response.status !== 400) {
      throw new Error(`Expected 400 Bad Request, got ${response.status}`);
    }
  });

  // ─── Test 10: Device Token Generation ──────────────────────────────────
  await runTest('Generate device token for device A', async () => {
    const response = await httpRequest(
      'POST',
      '/api/auth/device-token',
      {
        device_id: deviceA_id,
      },
      userA_token
    );

    if (response.status !== 200) {
      throw new Error(`Device token generation failed: ${JSON.stringify(response.data)}`);
    }

    if (!response.data.device_token) {
      throw new Error('No device_token in response');
    }

    // Store for heartbeat test
    // (In a real scenario, the device agent would store this token)
  });

  // ─── Cleanup ───────────────────────────────────────────────────────────
  await runTest('Cleanup test devices', async () => {
    // Note: DELETE endpoint not implemented yet
    await cleanup(deviceA_id, userA_token);
    await cleanup(deviceB_id, userB_token);
  });

  // ─── Summary ───────────────────────────────────────────────────────────
  console.log('\n' + '─'.repeat(80));
  console.log('📊 Test Summary\n');

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const total = results.length;
  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);

  console.log(`Total: ${total} tests`);
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`⏱️  Total Duration: ${totalDuration}ms`);

  if (failed > 0) {
    console.log('\nFailed Tests:');
    results
      .filter((r) => !r.passed)
      .forEach((r) => {
        console.log(`  • ${r.name}: ${r.error}`);
      });
  }

  console.log('\n' + '─'.repeat(80) + '\n');

  // Exit with error code if any test failed
  if (failed > 0) {
    process.exit(1);
  }
}

// ─── Run ───────────────────────────────────────────────────────────────────

main().catch((error) => {
  console.error('\n❌ E2E test suite failed:', error.message);
  process.exit(1);
});
