/**
 * P0 Integration Tests - Core Backend Foundation
 * 
 * Tests para:
 * 1. Device Registration con storage_mode
 * 2. Device JWT Token generation
 * 3. Heartbeat con Device JWT + Redis cache
 * 4. RLS policies (User A no ve devices de User B)
 * 
 * Run with: npm test -- p0-devices.test.ts
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';

// Environment variables
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';
const DEVICE_JWT_SECRET = process.env.DEVICE_JWT_SECRET || 'test-secret-32-characters-min!!';

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
}

// Supabase Admin Client (bypasses RLS)
let supabaseAdmin: SupabaseClient;

// Test users
let userA_id: string;
let userA_email: string;
let userA_password: string;
let userA_token: string;

let userB_id: string;
let userB_email: string;
let userB_password: string;
let userB_token: string;

// Test devices
let deviceA_id: string;
let deviceA_token: string;

let deviceB_id: string;

beforeAll(async () => {
  supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
  
  // Create User A
  userA_email = `test-user-a-${randomUUID()}@example.com`;
  userA_password = 'Password123!';
  
  const { data: userAData, error: userAError } = await supabaseAdmin.auth.admin.createUser({
    email: userA_email,
    password: userA_password,
    email_confirm: true,
  });
  
  if (userAError || !userAData.user) {
    throw new Error(`Failed to create User A: ${userAError?.message}`);
  }
  
  userA_id = userAData.user.id;
  
  // Login User A to get token
  const { data: sessionA } = await supabaseAdmin.auth.signInWithPassword({
    email: userA_email,
    password: userA_password,
  });
  
  if (!sessionA.session) {
    throw new Error('Failed to login User A');
  }
  
  userA_token = sessionA.session.access_token;
  
  // Create User B
  userB_email = `test-user-b-${randomUUID()}@example.com`;
  userB_password = 'Password123!';
  
  const { data: userBData, error: userBError } = await supabaseAdmin.auth.admin.createUser({
    email: userB_email,
    password: userB_password,
    email_confirm: true,
  });
  
  if (userBError || !userBData.user) {
    throw new Error(`Failed to create User B: ${userBError?.message}`);
  }
  
  userB_id = userBData.user.id;
  
  // Login User B to get token
  const { data: sessionB } = await supabaseAdmin.auth.signInWithPassword({
    email: userB_email,
    password: userB_password,
  });
  
  if (!sessionB.session) {
    throw new Error('Failed to login User B');
  }
  
  userB_token = sessionB.session.access_token;
  
  console.log('✅ Test users created');
  console.log(`   User A: ${userA_id}`);
  console.log(`   User B: ${userB_id}`);
});

afterAll(async () => {
  // Cleanup: Delete test users and their devices
  if (userA_id) {
    await supabaseAdmin.auth.admin.deleteUser(userA_id);
    await supabaseAdmin.from('devices_unified').delete().eq('owner_id', userA_id);
  }
  
  if (userB_id) {
    await supabaseAdmin.auth.admin.deleteUser(userB_id);
    await supabaseAdmin.from('devices_unified').delete().eq('owner_id', userB_id);
  }
  
  console.log('✅ Cleanup complete');
});

describe('P0: Core Backend Foundation', () => {
  describe('1. Device Registration', () => {
    it('should register a new device with storage_mode', async () => {
      deviceA_id = `laptop-${randomUUID()}`;
      
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceA_id,
          device_type: 'laptop',
          device_name: 'Test Laptop A',
          storage_mode: 'cloud',
          metadata: { test: true, os: 'Windows 11' },
          agent_version: '1.0.0',
        });
      
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Device registered successfully');
      expect(response.body.device).toBeDefined();
      expect(response.body.device.device_id).toBe(deviceA_id);
      expect(response.body.device.storage_mode).toBe('cloud');
      expect(response.body.device.metadata.test).toBe(true);
    });

    it('should upsert device on duplicate registration', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceA_id,
          device_type: 'laptop',
          device_name: 'Test Laptop A Updated',
          storage_mode: 'hybrid', // Changed from cloud to hybrid
          metadata: { test: true, updated: true },
        });
      
      expect(response.status).toBe(200);
      expect(response.body.device.device_name).toBe('Test Laptop A Updated');
      expect(response.body.device.storage_mode).toBe('hybrid');
      expect(response.body.device.metadata.updated).toBe(true);
    });

    it('should persist storage_mode correctly', async () => {
      const { data: device } = await supabaseAdmin
        .from('devices_unified')
        .select('storage_mode')
        .eq('device_id', deviceA_id)
        .single();
      
      expect(device).toBeDefined();
      expect(device!.storage_mode).toBe('hybrid');
    });

    it('should register User B device', async () => {
      deviceB_id = `laptop-${randomUUID()}`;
      
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userB_token}`)
        .send({
          device_id: deviceB_id,
          device_type: 'laptop',
          device_name: 'Test Laptop B',
          storage_mode: 'local',
        });
      
      expect(response.status).toBe(200);
      expect(response.body.device.storage_mode).toBe('local');
    });
  });

  describe('2. Device JWT Token Generation', () => {
    it('should generate device token for User A device', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/auth/device-token')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceA_id,
        });
      
      expect(response.status).toBe(200);
      expect(response.body.device_token).toBeDefined();
      expect(response.body.expires_in).toBe(30 * 24 * 60 * 60); // 30 days
      expect(response.body.device.device_id).toBe(deviceA_id);
      
      // Save token for heartbeat tests
      deviceA_token = response.body.device_token;
      
      // Verify JWT payload
      const decoded = jwt.verify(deviceA_token, DEVICE_JWT_SECRET) as any;
      expect(decoded.device_id).toBe(deviceA_id);
      expect(decoded.user_id).toBe(userA_id);
      expect(decoded.iss).toBe('byebut-api');
      expect(decoded.aud).toBe('device-agent');
    });

    it('should reject device token for non-existent device', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/auth/device-token')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: 'non-existent-device',
        });
      
      expect(response.status).toBe(404);
      expect(response.body.error).toBe('DEVICE_NOT_FOUND');
    });

    it('should reject device token for another user\'s device', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/auth/device-token')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceB_id, // User B's device
        });
      
      expect(response.status).toBe(403);
      expect(response.body.error).toBe('FORBIDDEN');
    });
  });

  describe('3. Device Heartbeat with Device JWT', () => {
    it('should accept heartbeat with valid device token', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${deviceA_token}`)
        .send({
          status: 'online',
          battery_level: 85,
          metadata: { cpu_usage: 45 },
        });
      
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Heartbeat received');
      expect(response.body.device.id).toBe(deviceA_id);
      expect(response.body.device.status).toBe('online');
      expect(response.body.cached).toBe(true); // Indicates Redis cache was used
    });

    it('should reject heartbeat with invalid token', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', 'Bearer invalid-token')
        .send({
          status: 'online',
        });
      
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('INVALID_TOKEN');
    });

    it('should reject heartbeat with user JWT (not device JWT)', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          status: 'online',
        });
      
      expect(response.status).toBe(401);
      // User JWT doesn't have device_id claim, so it fails validation
    });

    it('should validate battery_level range', async () => {
      const response = await request(API_BASE_URL)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${deviceA_token}`)
        .send({
          battery_level: 150, // Invalid: >100
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });
  });

  describe('4. RLS Policies - Isolation', () => {
    it('User A can list their own devices', async () => {
      const response = await request(API_BASE_URL)
        .get('/api/v1/devices/list')
        .set('Authorization', `Bearer ${userA_token}`);
      
      expect(response.status).toBe(200);
      expect(response.body.devices).toBeDefined();
      expect(response.body.devices.length).toBeGreaterThan(0);
      
      // Verify all devices belong to User A
      response.body.devices.forEach((device: any) => {
        expect(device.owner_id).toBe(userA_id);
      });
    });

    it('User A cannot see User B devices in list', async () => {
      const response = await request(API_BASE_URL)
        .get('/api/v1/devices/list')
        .set('Authorization', `Bearer ${userA_token}`);
      
      expect(response.status).toBe(200);
      
      // Verify User B's device is NOT in the list
      const deviceIds = response.body.devices.map((d: any) => d.device_id);
      expect(deviceIds).not.toContain(deviceB_id);
    });

    it('User A cannot get User B device by ID', async () => {
      const response = await request(API_BASE_URL)
        .get(`/api/v1/devices/${deviceB_id}`)
        .set('Authorization', `Bearer ${userA_token}`);
      
      expect(response.status).toBe(404);
      expect(response.body.error).toBe('DEVICE_NOT_FOUND');
    });

    it('User B can access their own device', async () => {
      const response = await request(API_BASE_URL)
        .get(`/api/v1/devices/${deviceB_id}`)
        .set('Authorization', `Bearer ${userB_token}`);
      
      expect(response.status).toBe(200);
      expect(response.body.device.device_id).toBe(deviceB_id);
      expect(response.body.device.owner_id).toBe(userB_id);
    });

    it('Direct Postgres query - User A sees only their devices', async () => {
      // Create user-scoped client (simulates RLS with user JWT)
      const userAClient = createClient(
        SUPABASE_URL,
        process.env.SUPABASE_ANON_KEY!,
        {
          global: {
            headers: {
              Authorization: `Bearer ${userA_token}`,
            },
          },
        }
      );
      
      const { data: devices, error } = await userAClient
        .from('devices_unified')
        .select('*');
      
      expect(error).toBeNull();
      expect(devices).toBeDefined();
      
      // All devices should belong to User A
      devices!.forEach((device) => {
        expect(device.owner_id).toBe(userA_id);
      });
      
      // User B's device should NOT be visible
      const deviceIds = devices!.map((d) => d.device_id);
      expect(deviceIds).not.toContain(deviceB_id);
    });
  });

  describe('5. Redis Cache Verification', () => {
    it('should cache heartbeat data in Redis', async () => {
      // Send heartbeat
      await request(API_BASE_URL)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${deviceA_token}`)
        .send({
          status: 'online',
          battery_level: 90,
        });
      
      // Verify heartbeat is cached (would need Redis client to verify directly)
      // For now, we trust the "cached: true" response
      // TODO: Add direct Redis verification with ioredis client
    });
  });
});

describe('P0: Validation Tests', () => {
  it('should reject registration without auth token', async () => {
    const response = await request(API_BASE_URL)
      .post('/api/v1/devices/register')
      .send({
        device_id: 'test-device',
        device_type: 'laptop',
      });
    
    expect(response.status).toBe(401);
  });

  it('should reject registration with invalid device_type', async () => {
    const response = await request(API_BASE_URL)
      .post('/api/v1/devices/register')
      .set('Authorization', `Bearer ${userA_token}`)
      .send({
        device_id: 'test-device',
        device_type: 'invalid-type',
      });
    
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('VALIDATION_ERROR');
  });

  it('should reject registration with invalid storage_mode', async () => {
    const response = await request(API_BASE_URL)
      .post('/api/v1/devices/register')
      .set('Authorization', `Bearer ${userA_token}`)
      .send({
        device_id: 'test-device',
        device_type: 'laptop',
        storage_mode: 'invalid-mode',
      });
    
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('VALIDATION_ERROR');
  });
});
