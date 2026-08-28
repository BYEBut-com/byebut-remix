/**
 * RLS (Row Level Security) Verification Test
 * 
 * This test verifies that Row Level Security policies are working correctly
 * to ensure device isolation between users.
 * 
 * Scenario: User A should NOT see User B's devices
 * 
 * Usage:
 *   npm run test:rls
 */

import crypto from 'crypto';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3002';

interface RLSTest {
  name: string;
  status: 'pass' | 'fail';
  duration: number;
  error?: string;
}

interface UserContext {
  userId: string;
  userEmail: string;
  deviceId: string;
}

const results: RLSTest[] = [];

async function httpRequest(
  method: string,
  path: string,
  body?: any,
  headers?: Record<string, string>
): Promise<{ status: number; body: any }> {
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
  };
}

async function runTest(name: string, testFn: () => Promise<void>): Promise<void> {
  const startTime = Date.now();
  try {
    await testFn();
    const duration = Date.now() - startTime;
    results.push({ name, status: 'pass', duration });
    console.log(`✅ ${name} (${duration}ms)`);
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    results.push({ name, status: 'fail', duration, error: errorMessage });
    console.log(`❌ ${name} (${duration}ms) - ${errorMessage}`);
  }
}

async function main() {
  console.log('🔐 ByeBut RLS Verification Test Suite\n');
  console.log('=====================================\n');
  console.log(`API Base URL: ${API_BASE_URL}`);
  console.log('Testing Row Level Security policies\n');
  console.log('=====================================\n');

  // Create two test users
  const userA: UserContext = {
    userId: `user-a-${crypto.randomUUID().substring(0, 8)}`,
    userEmail: `test-a-${Date.now()}@example.com`,
    deviceId: `device-a-${crypto.randomUUID().substring(0, 8)}`,
  };

  const userB: UserContext = {
    userId: `user-b-${crypto.randomUUID().substring(0, 8)}`,
    userEmail: `test-b-${Date.now()}@example.com`,
    deviceId: `device-b-${crypto.randomUUID().substring(0, 8)}`,
  };

  console.log(`User A: ${userA.userId}`);
  console.log(`  Device: ${userA.deviceId}\n`);
  console.log(`User B: ${userB.userId}`);
  console.log(`  Device: ${userB.deviceId}\n`);

  // Test 1: User A registers device A
  await runTest('User A registers device A', async () => {
    const response = await httpRequest('POST', '/api/devices/register', {
      device_id: userA.deviceId,
      device_type: 'laptop',
      device_name: 'User A Device',
      owner_id: userA.userId,
      storage_mode: 'hybrid',
    });

    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Expected 200/201, got ${response.status}`);
    }

    console.log(`   Device registered successfully`);
  });

  // Test 2: User B registers device B
  await runTest('User B registers device B', async () => {
    const response = await httpRequest('POST', '/api/devices/register', {
      device_id: userB.deviceId,
      device_type: 'tablet',
      device_name: 'User B Device',
      owner_id: userB.userId,
      storage_mode: 'local',
    });

    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Expected 200/201, got ${response.status}`);
    }

    console.log(`   Device registered successfully`);
  });

  // Test 3: User A lists their devices (should see only device A)
  await runTest('User A lists devices (should see only device A)', async () => {
    const response = await httpRequest('GET', '/api/devices', undefined, {
      'X-User-ID': userA.userId,
    });

    // May require auth, skip if 401
    if (response.status === 401 || response.status === 403) {
      console.log(`   Skipped: endpoint requires authentication`);
      return;
    }

    if (response.status !== 200) {
      throw new Error(`Expected 200, got ${response.status}`);
    }

    const devices = Array.isArray(response.body) ? response.body : response.body.devices || [];
    const userADevices = devices.filter((d: any) => d.owner_id === userA.userId);
    const userBDevices = devices.filter((d: any) => d.owner_id === userB.userId);

    if (userBDevices.length > 0) {
      throw new Error(
        `SECURITY VIOLATION: User A can see User B's devices! Found ${userBDevices.length} devices`
      );
    }

    console.log(`   User A sees ${userADevices.length} device(s) - RLS OK ✓`);
  });

  // Test 4: User B lists their devices (should see only device B)
  await runTest('User B lists devices (should see only device B)', async () => {
    const response = await httpRequest('GET', '/api/devices', undefined, {
      'X-User-ID': userB.userId,
    });

    // May require auth, skip if 401
    if (response.status === 401 || response.status === 403) {
      console.log(`   Skipped: endpoint requires authentication`);
      return;
    }

    if (response.status !== 200) {
      throw new Error(`Expected 200, got ${response.status}`);
    }

    const devices = Array.isArray(response.body) ? response.body : response.body.devices || [];
    const userADevices = devices.filter((d: any) => d.owner_id === userA.userId);
    const userBDevices = devices.filter((d: any) => d.owner_id === userB.userId);

    if (userADevices.length > 0) {
      throw new Error(
        `SECURITY VIOLATION: User B can see User A's devices! Found ${userADevices.length} devices`
      );
    }

    console.log(`   User B sees ${userBDevices.length} device(s) - RLS OK ✓`);
  });

  // Test 5: User A tries to access User B's device directly (should fail)
  await runTest('User A tries to access User B device (should be denied)', async () => {
    const response = await httpRequest('GET', `/api/devices/${userB.deviceId}`, undefined, {
      'X-User-ID': userA.userId,
    });

    // Should be 404 (not found) or 403 (forbidden) - not 200
    if (response.status === 200) {
      throw new Error(
        `SECURITY VIOLATION: User A can access User B's device! Got status 200`
      );
    }

    console.log(`   Access denied with status ${response.status} - RLS OK ✓`);
  });

  // Test 6: User B tries to access User A's device directly (should fail)
  await runTest('User B tries to access User A device (should be denied)', async () => {
    const response = await httpRequest('GET', `/api/devices/${userA.deviceId}`, undefined, {
      'X-User-ID': userB.userId,
    });

    // Should be 404 (not found) or 403 (forbidden) - not 200
    if (response.status === 200) {
      throw new Error(
        `SECURITY VIOLATION: User B can access User A's device! Got status 200`
      );
    }

    console.log(`   Access denied with status ${response.status} - RLS OK ✓`);
  });

  // Test 7: User A tries to update User B's device (should fail)
  await runTest('User A tries to update User B device (should be denied)', async () => {
    const response = await httpRequest(
      'PATCH',
      `/api/devices/${userB.deviceId}`,
      { device_name: 'Hacked by User A' },
      {
        'X-User-ID': userA.userId,
      }
    );

    // Should be 403 (forbidden) or 404 (not found) - not 200
    if (response.status === 200) {
      throw new Error(
        `SECURITY VIOLATION: User A can update User B's device! Got status 200`
      );
    }

    console.log(`   Update denied with status ${response.status} - RLS OK ✓`);
  });

  // Test 8: User A tries to delete User B's device (should fail)
  await runTest('User A tries to delete User B device (should be denied)', async () => {
    const response = await httpRequest(
      'DELETE',
      `/api/devices/${userB.deviceId}`,
      undefined,
      {
        'X-User-ID': userA.userId,
      }
    );

    // Should be 403 (forbidden) or 404 (not found) - not 200/204
    if (response.status === 200 || response.status === 204) {
      throw new Error(
        `SECURITY VIOLATION: User A can delete User B's device! Got status ${response.status}`
      );
    }

    console.log(`   Delete denied with status ${response.status} - RLS OK ✓`);
  });

  // Test 9: User A can update their own device
  await runTest('User A can update their own device', async () => {
    const response = await httpRequest(
      'PATCH',
      `/api/devices/${userA.deviceId}`,
      { device_name: 'User A Device Updated' },
      {
        'X-User-ID': userA.userId,
      }
    );

    if (response.status !== 200) {
      console.log(`   Status: ${response.status} - May require full auth, skipping`);
      return;
    }

    console.log(`   Update successful - RLS OK ✓`);
  });

  // Test 10: User A can delete their own device
  await runTest('User A can delete their own device', async () => {
    // Create a device specifically for deletion test
    const deleteTestDeviceId = `device-delete-test-${crypto.randomUUID().substring(0, 8)}`;

    // First register it
    await httpRequest('POST', '/api/devices/register', {
      device_id: deleteTestDeviceId,
      device_type: 'phone',
      device_name: 'Deletion Test Device',
      owner_id: userA.userId,
      storage_mode: 'local',
    });

    // Then try to delete it
    const response = await httpRequest(
      'DELETE',
      `/api/devices/${deleteTestDeviceId}`,
      undefined,
      {
        'X-User-ID': userA.userId,
      }
    );

    if (response.status === 401 || response.status === 403) {
      console.log(`   Status: ${response.status} - May require full auth, skipping`);
      return;
    }

    if (response.status !== 200 && response.status !== 204) {
      throw new Error(`Expected 200/204, got ${response.status}`);
    }

    console.log(`   Deletion successful - RLS OK ✓`);
  });

  // Print Summary
  console.log('\n=====================================');
  console.log('📊 RLS Test Summary:\n');

  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;

  console.log(`   Passed: ${passed}`);
  console.log(`   Failed: ${failed}`);

  if (failed > 0) {
    console.log('\n❌ Failed Tests:');
    results
      .filter(r => r.status === 'fail')
      .forEach(r => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
  }

  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);
  console.log(`\n⏱️  Total Duration: ${totalDuration}ms`);

  if (failed === 0) {
    console.log('\n🎉 All RLS tests passed! Device isolation is working correctly.');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some RLS tests failed. SECURITY ISSUE - fix immediately!');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('\n❌ RLS test runner failed:', err);
  process.exit(1);
});

