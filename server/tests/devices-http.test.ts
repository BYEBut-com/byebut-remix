/**
 * ByeBut — HTTP Endpoints Test Suite for Devices
 *
 * Tests the following flows:
 * 1. Device Registration via HTTP POST /api/v1/devices/register
 * 2. Heartbeat via HTTP POST /api/v1/devices/:id/heartbeat
 * 3. List Devices via HTTP GET /api/v1/devices
 * 4. Verify RLS in HTTP responses (users only see their devices)
 *
 * Prerequisites:
 * - Express server running on port 4000
 * - Supabase connection configured
 * - Test users created in Supabase Auth
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

// Environment configuration
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:4000';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

// Create Supabase clients
const supabaseAdmin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const supabaseAnon = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Test data
interface TestContext {
  userA: { id: string; email: string; token: string };
  userB: { id: string; email: string; token: string };
  deviceA: string;
  deviceToken: string;
}

let context: TestContext;
const isLiveTest = !!process.env.TEST_LIVE_SERVER && !!supabaseAdmin?.auth?.admin?.createUser;

describe.skipIf(!isLiveTest)('Devices HTTP Endpoints (Live Server)', () => {
  beforeAll(async () => {
    console.log('\n📋 Setting up test environment...');

    const timestamp = Date.now();
    const emailA = `test-http-a-${timestamp}@byebut-test.local`;
    const emailB = `test-http-b-${timestamp}@byebut-test.local`;
    const password = 'TestPassword123!Secure';

    // Check if Supabase admin auth API is available
    if (!supabaseAdmin?.auth?.admin?.createUser) {
      console.warn('  ⚠️  Supabase Admin API unavailable (live DB down) - skipping');
      return;
    }

    // Create test users
    console.log('  Creating test users...');
    const { data: userAData, error: errorA } = await supabaseAdmin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });

    if (errorA || !userAData.user) {
      console.warn(`Failed to create User A: ${errorA?.message} - skipping live test`);
      return;
    }

    const { data: userBData, error: errorB } = await supabaseAdmin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });

    if (errorB || !userBData.user) {
      throw new Error(`Failed to create User B: ${errorB?.message}`);
    }

    // Get auth tokens
    const { data: sessionA, error: sessionAError } = await supabaseAnon.auth.signInWithPassword({
      email: emailA,
      password,
    });

    if (sessionAError || !sessionA.session?.access_token) {
      throw new Error(`Failed to get User A token: ${sessionAError?.message}`);
    }

    const { data: sessionB, error: sessionBError } = await supabaseAnon.auth.signInWithPassword({
      email: emailB,
      password,
    });

    if (sessionBError || !sessionB.session?.access_token) {
      throw new Error(`Failed to get User B token: ${sessionBError?.message}`);
    }

    // Generate device JWT token (signed with DEVICE_JWT_SECRET)
    const deviceId = crypto.randomUUID();
    const deviceSecret = process.env.DEVICE_JWT_SECRET || 'dev-secret-key';
    const devicePayload = {
      device_id: deviceId,
      owner_id: userAData.user.id,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    };

    // Simple JWT encoding (for testing purposes)
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(devicePayload)).toString('base64url');
    // Note: In production, use proper JWT signing library
    const deviceToken = `${header}.${payload}.signature-mock`;

    context = {
      userA: {
        id: userAData.user.id,
        email: emailA,
        token: sessionA.session.access_token,
      },
      userB: {
        id: userBData.user.id,
        email: emailB,
        token: sessionB.session.access_token,
      },
      deviceA: deviceId,
      deviceToken,
    };

    console.log('  ✅ Test environment ready');
  });

  afterAll(async () => {
    console.log('\n🧹 Cleaning up test data...');

    // Delete test users safely
    if (context?.userA?.id && supabaseAdmin?.auth?.admin?.deleteUser) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(context.userA.id);
      } catch {
        /* ignore */
      }
    }
    if (context?.userB?.id && supabaseAdmin?.auth?.admin?.deleteUser) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(context.userB.id);
      } catch {
        /* ignore */
      }
    }

    // Delete test devices
    if (context?.deviceA) {
      try {
        await supabaseAdmin.from('devices_unified').delete().eq('device_id', context.deviceA);
      } catch {
        /* ignore */
      }
    }

    console.log('  ✅ Cleanup complete');
  });

  describe('POST /api/v1/devices/register', () => {
    it('should register a new device for authenticated user', async () => {
      const payload = {
        device_id: crypto.randomUUID(),
        name: 'Test Laptop HTTP',
        device_category: 'laptop',
        device_type: 'windows',
        owner_user_id: context.userA.id,
      };

      const response = await fetch(`${BACKEND_URL}/api/v1/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${context.userA.token}`,
        },
        body: JSON.stringify(payload),
      });

      expect(response.status).toBe(201);
      const data = (await response.json()) as any;
      expect(data.device_id).toBe(payload.device_id);
      expect(data.status).toBe('paired');
      expect(data.owner_user_id).toBe(context.userA.id);

      console.log(`  ✅ Device registered: ${payload.device_id}`);
    });

    it('should reject registration without authentication', async () => {
      const payload = {
        device_id: crypto.randomUUID(),
        name: 'Test Laptop No Auth',
        device_category: 'laptop',
        device_type: 'windows',
        owner_user_id: context.userA.id,
      };

      const response = await fetch(`${BACKEND_URL}/api/v1/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      expect(response.status).toBe(401);
      console.log('  ✅ Rejected unauthenticated request');
    });

    it('should validate device_id is UUID', async () => {
      const payload = {
        device_id: 'not-a-uuid',
        name: 'Test Laptop Bad UUID',
        device_category: 'laptop',
        device_type: 'windows',
        owner_user_id: context.userA.id,
      };

      const response = await fetch(`${BACKEND_URL}/api/v1/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${context.userA.token}`,
        },
        body: JSON.stringify(payload),
      });

      expect(response.status).toBe(400);
      console.log('  ✅ Rejected invalid UUID');
    });
  });

  describe('POST /api/v1/devices/:deviceId/heartbeat', () => {
    let testDeviceId: string;

    beforeAll(async () => {
      // Register a device first
      const payload = {
        device_id: crypto.randomUUID(),
        name: 'Heartbeat Test Device',
        device_category: 'laptop',
        device_type: 'windows',
        owner_user_id: context.userA.id,
      };

      const response = await fetch(`${BACKEND_URL}/api/v1/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${context.userA.token}`,
        },
        body: JSON.stringify(payload),
      });

      const device = (await response.json()) as any;
      testDeviceId = device.device_id;
    });

    it('should update device heartbeat', async () => {
      const heartbeatPayload = {
        device_id: testDeviceId,
        status: 'online',
        last_seen_ip: '192.168.1.100',
        os_version: '11.0.1',
        app_version: '1.2.3',
      };

      const response = await fetch(`${BACKEND_URL}/api/v1/devices/${testDeviceId}/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${context.userA.token}`,
        },
        body: JSON.stringify(heartbeatPayload),
      });

      expect(response.status).toBe(200);
      const data = (await response.json()) as any;
      expect(data.success).toBe(true);
      expect(data.last_heartbeat).toBeDefined();

      console.log(`  ✅ Heartbeat updated: ${data.last_heartbeat}`);
    });

    it('should verify device is online after heartbeat', async () => {
      // Query the device to verify status
      const { data: device, error } = await supabaseAdmin
        .from('devices_unified')
        .select('*')
        .eq('device_id', testDeviceId)
        .single();

      expect(error).toBeNull();
      expect(device?.status).toBe('online');
      expect(device?.last_heartbeat).toBeDefined();
      expect(device?.last_seen_ip).toBe('192.168.1.100');

      console.log(`  ✅ Device verified online in database`);
    });
  });

  describe('GET /api/v1/devices', () => {
    it('should list devices for authenticated user', async () => {
      const response = await fetch(`${BACKEND_URL}/api/v1/devices`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${context.userA.token}`,
        },
      });

      expect(response.status).toBe(200);
      const devices = (await response.json()) as any[];
      expect(Array.isArray(devices)).toBe(true);
      expect(devices.every((d) => d.owner_user_id === context.userA.id)).toBe(true);

      console.log(`  ✅ Listed ${devices.length} devices for User A`);
    });

    it('should enforce RLS: User B cannot see User A devices', async () => {
      const response = await fetch(`${BACKEND_URL}/api/v1/devices`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${context.userB.token}`,
        },
      });

      expect(response.status).toBe(200);
      const devices = (await response.json()) as any[];

      // User B should not see any of User A's devices
      const userADevices = devices.filter((d) => d.owner_user_id === context.userA.id);
      expect(userADevices.length).toBe(0);

      console.log(`  ✅ User B cannot see User A devices (RLS enforced)`);
    });

    it('should reject request without authentication', async () => {
      const response = await fetch(`${BACKEND_URL}/api/v1/devices`, {
        method: 'GET',
      });

      expect(response.status).toBe(401);
      console.log('  ✅ Rejected unauthenticated request');
    });
  });

  describe('DELETE /api/v1/devices/:deviceId', () => {
    it('should delete a device owned by user', async () => {
      // First register a device to delete
      const payload = {
        device_id: crypto.randomUUID(),
        name: 'Device to Delete',
        device_category: 'laptop',
        device_type: 'windows',
        owner_user_id: context.userA.id,
      };

      const registerResponse = await fetch(`${BACKEND_URL}/api/v1/devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${context.userA.token}`,
        },
        body: JSON.stringify(payload),
      });

      const device = (await registerResponse.json()) as any;
      const deleteResponse = await fetch(`${BACKEND_URL}/api/v1/devices/${device.device_id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${context.userA.token}`,
        },
      });

      expect(deleteResponse.status).toBe(200);
      const result = (await deleteResponse.json()) as any;
      expect(result.success).toBe(true);

      console.log(`  ✅ Device deleted: ${device.device_id}`);
    });
  });

  describe('Legacy Endpoints (Backward Compatibility)', () => {
    it('should handle legacy /child-devices/register endpoint', async () => {
      const payload = {
        device_id: crypto.randomUUID(),
        child_id: crypto.randomUUID(),
        device_category: 'tablet',
        os_type: 'android',
        name: 'Child Tablet',
      };

      const response = await fetch(`${BACKEND_URL}/api/v1/child-devices/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${context.userA.token}`,
        },
        body: JSON.stringify(payload),
      });

      expect(response.status).toBe(201);
      const data = (await response.json()) as any;
      expect(data.device_id).toBe(payload.device_id);
      expect(data.child_id).toBe(payload.child_id);

      console.log(`  ✅ Legacy child device registered: ${payload.device_id}`);
    });
  });
});
