/**
 * Device Registration - Comprehensive Integration Tests
 * 
 * Tests para validar el flujo completo de registro de dispositivos:
 * - Registro exitoso con datos válidos
 * - Upsert idempotente (mismo device_id, mismo owner)
 * - Ownership conflict (device_id registrado a otro usuario)
 * - Validación de inputs (device_id, device_type, storage_mode)
 * - Authentication (JWT requerido)
 * - RLS enforcement (usuarios no ven dispositivos de otros)
 * - Storage mode configuration
 * - Error handling comprehensivo
 * 
 * Run with: npx vitest run server/tests/integration/device-registration.test.ts
 */

import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import express from 'express';
import cookieParser from 'cookie-parser';

// ─── Setup Mocks ───────────────────────────────────────────────────────────
vi.mock('../../services/secretManager.js', () => ({
  secretManager: {
    initialize: vi.fn(() => true),
    getValidationErrors: vi.fn(() => []),
    get: vi.fn((key: string) => process.env[key] ?? null),
  },
}));

vi.mock('../../middleware/rateLimiter.js', () => ({
  generalRateLimiter: (_req: any, _res: any, next: any) => next(),
  authRateLimiter: (_req: any, _res: any, next: any) => next(),
  userRateLimiter: (_req: any, _res: any, next: any) => next(),
  webhookRateLimiter: (_req: any, _res: any, next: any) => next(),
  organizationRateLimiter: (_req: any, _res: any, next: any) => next(),
  closeRedisConnection: vi.fn(() => Promise.resolve()),
}));

vi.mock('../../services/redisCache.js', () => ({
  redisCache: {
    get: vi.fn(() => Promise.resolve(null)),
    set: vi.fn(() => Promise.resolve()),
    del: vi.fn(() => Promise.resolve()),
  },
  setHeartbeat: vi.fn(() => Promise.resolve()),
  getHeartbeat: vi.fn(() => Promise.resolve(null)),
}));

vi.mock('../../services/websocketServer.js', () => ({
  initializeWebSocketServer: vi.fn(),
}));

vi.mock('../../services/storageR2.js', () => ({
  checkR2Health: vi.fn(() => Promise.resolve({ status: 'ok' })),
  r2Config: { bucket: '', accountId: '', endpoint: '', isConfigured: false },
}));

vi.mock('../../services/auditLogger.js', () => ({
  auditLog: vi.fn(() => Promise.resolve()),
  extractIp: vi.fn(() => '127.0.0.1'),
}));

vi.mock('../../services/dbPool.js', () => ({
  initializePool: vi.fn(() => Promise.resolve()),
  closePool: vi.fn(() => Promise.resolve()),
  getPoolStats: vi.fn(() => ({})),
}));

vi.mock('../../services/dbCheck.js', () => ({
  checkDatabaseHealth: vi.fn(() => Promise.resolve({ status: 'healthy', latencyMs: 1 })),
}));

vi.mock('../../services/redisCheck.js', () => ({
  checkRedisHealth: vi.fn(() => Promise.resolve({ status: 'healthy', latencyMs: 1, configured: true })),
}));

// ─── Mock Supabase Client ──────────────────────────────────────────────────
export const supabaseTestStore: Map<string, Record<string, any>[]> = new Map();

vi.mock('../../services/supabaseClient.js', () => {
  const tokenSecret = process.env.JWT_SECRET || 'RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW';
  const tokenVerifier = (token: string) => {
    try {
      const decoded = jwt.verify(token, tokenSecret) as jwt.JwtPayload;
      return Promise.resolve({
        id: decoded.sub,
        email: decoded.email,
        aud: decoded.aud,
        role: decoded.role,
        app_metadata: {},
        user_metadata: {},
      });
    } catch {
      return Promise.resolve(null);
    }
  };

  const makeChain = (table: string, filters: Array<{ field: string; value: any }> = []) => {
    let rangeStart = 0;
    let rangeEnd = Number.POSITIVE_INFINITY;
    const applyFilters = () => {
      const rows: Record<string, any>[] = supabaseTestStore.get(table) ?? [];
      return rows.filter((row) =>
        filters.every((f) => row[f.field] === f.value),
      ).slice(rangeStart, rangeEnd + 1);
    };

    const chain: any = {
      eq: (field: string, value: any) => makeChain(table, [...filters, { field, value }]),
      order: () => chain,
      range: (from: number, to: number) => {
        rangeStart = from;
        rangeEnd = to;
        return chain;
      },
      select: () => chain,
      single: () => {
        const rows = applyFilters();
        const row = rows[0] ?? null;
        return Promise.resolve({
          data: row,
          error: row ? null : { message: 'Row not found', code: 'PGRST116' },
        });
      },
      maybeSingle: () => {
        const rows = applyFilters();
        return Promise.resolve({ data: rows[0] ?? null, error: null });
      },
      then: (fn: any) => Promise.resolve({ data: applyFilters(), error: null }).then(fn),
    };
    return chain;
  };

  const mockAdmin: any = {
    from: (table: string) => ({
      select: (cols?: string) => makeChain(table),
      insert: (data: any) => {
        const rows = supabaseTestStore.get(table) ?? [];
        const item = Array.isArray(data) ? data[0] : data;
        const enriched = {
          id: `mock-id-${randomUUID()}`,
          child_profile_id: null,
          organization_id: null,
          last_heartbeat: new Date().toISOString(),
          last_ip_address: null,
          agent_version: null,
          os_info: null,
          hardware_info: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...item,
          storage_mode: item.storage_mode ?? 'cloud',
        };
        rows.push(enriched);
        supabaseTestStore.set(table, rows);
        return {
          select: () => ({ single: () => Promise.resolve({ data: enriched, error: null }) }),
          then: (fn: any) => Promise.resolve({ data: enriched, error: null }).then(fn),
        };
      },
      upsert: (data: any, opts?: any) => {
        const rows = supabaseTestStore.get(table) ?? [];
        const item = Array.isArray(data) ? data[0] : data;
        const conflictCol: string = opts?.onConflict ?? 'id';
        const idx = rows.findIndex((r) => r[conflictCol] === item[conflictCol]);
        
        const enriched = {
          id: `mock-id-${randomUUID()}`,
          child_profile_id: null,
          organization_id: null,
          last_heartbeat: new Date().toISOString(),
          last_ip_address: null,
          agent_version: null,
          os_info: null,
          hardware_info: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...item,
          storage_mode: item.storage_mode ?? 'cloud',
        };
        
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...enriched };
        } else {
          rows.push(enriched);
        }
        supabaseTestStore.set(table, rows);
        
        const stored = rows.find((r) => r[conflictCol] === item[conflictCol]) ?? enriched;
        return {
          select: () => ({
            single: () => Promise.resolve({ data: stored, error: null }),
            maybeSingle: () => Promise.resolve({ data: stored, error: null }),
          }),
          then: (fn: any) => Promise.resolve({ data: stored, error: null }).then(fn),
        };
      },
      update: (data: any) => ({
        eq: (field: string, value: any) => ({
          select: () => ({
            single: () => {
              const rows = supabaseTestStore.get(table) ?? [];
              const idx = rows.findIndex((r) => r[field] === value);
              if (idx >= 0) {
                rows[idx] = { ...rows[idx], ...data, updated_at: new Date().toISOString() };
              }
              return Promise.resolve({ 
                data: rows[idx] ?? null, 
                error: rows[idx] ? null : { message: 'Not found' } 
              });
            },
          }),
          then: (fn: any) => Promise.resolve({ data, error: null }).then(fn),
        }),
      }),
      delete: () => ({
        eq: () => ({ then: (fn: any) => Promise.resolve({ data: null, error: null }).then(fn) }),
      }),
    }),
    auth: {
      getUser: vi.fn((token: string) => {
        try {
          const decoded = jwt.verify(token, JWT_SECRET) as any;
          return Promise.resolve({
            data: { user: { id: decoded.sub, email: decoded.email } },
            error: null,
          });
        } catch {
          return Promise.resolve({ data: { user: null }, error: { message: 'Invalid token' } });
        }
      }),
      admin: {
        listUsers: vi.fn(() => Promise.resolve({ data: { users: [] }, error: null })),
      },
    },
  };

  return {
    supabaseAdmin: mockAdmin,
    verifySupabaseToken: vi.fn(tokenVerifier),
    createClient: vi.fn(() => mockAdmin),
  };
});

// ─── Import Routes ─────────────────────────────────────────────────────────
import devicesUnifiedRoutes from '../../routes/devices-unified.js';
import { errorHandler, notFoundHandler } from '../../middleware/errorHandler.js';

// ─── Environment Setup ─────────────────────────────────────────────────────
const JWT_SECRET = process.env.JWT_SECRET || 'RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW';
const DEVICE_JWT_SECRET = process.env.DEVICE_JWT_SECRET || 'ByeBut_Device_JWT_Secret_8w9k4L2mN5pQ7r3sT1uV6xY9zB0cD2eF4gH5iJ6kL7mN';

process.env.TEST_MODE = 'true';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = JWT_SECRET;
process.env.DEVICE_JWT_SECRET = DEVICE_JWT_SECRET;

// ─── Test App ──────────────────────────────────────────────────────────────
function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/devices', devicesUnifiedRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

// ─── Test State ────────────────────────────────────────────────────────────
const userA_id = 'b7bdb392-1487-4d4a-86f3-f89a37fec8d6';
const userB_id = '1fae075c-2540-4cb8-8b01-effde2222d7e';

let userA_token: string;
let userB_token: string;
let app: ReturnType<typeof createTestApp>;

beforeAll(() => {
  app = createTestApp();
  supabaseTestStore.clear();

  userA_token = jwt.sign(
    { sub: userA_id, email: 'userA@test.com', aud: 'authenticated', role: 'authenticated' },
    JWT_SECRET,
    { expiresIn: '1h' },
  );

  userB_token = jwt.sign(
    { sub: userB_id, email: 'userB@test.com', aud: 'authenticated', role: 'authenticated' },
    JWT_SECRET,
    { expiresIn: '1h' },
  );
});

afterEach(() => {
  // Clear store after each test for isolation
  supabaseTestStore.clear();
});

// ─── Test Suites ───────────────────────────────────────────────────────────

describe('Device Registration - Integration Tests', () => {
  
  describe('POST /api/v1/devices/register - Success Cases', () => {
    
    it('should register a new device with valid data', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
          device_name: 'Test Laptop',
          storage_mode: 'cloud',
          metadata: { test: true },
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('Device registered successfully');
      expect(response.body.device).toBeDefined();
      expect(response.body.device.device_id).toBe(deviceId);
      expect(response.body.device.device_type).toBe('laptop');
      expect(response.body.device.owner_id).toBe(userA_id);
      expect(response.body.device.storage_mode).toBe('cloud');
      expect(response.body.device.metadata).toEqual({ test: true });
    });

    it('should register device with minimal required fields', async () => {
      const deviceId = `phone-${randomUUID()}`;
      
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'phone',
        });

      expect(response.status).toBe(200);
      expect(response.body.device.device_id).toBe(deviceId);
      expect(response.body.device.device_type).toBe('phone');
      expect(response.body.device.storage_mode).toBe('cloud'); // Default
    });

    it('should support all device types', async () => {
      const deviceTypes = ['laptop', 'tv', 'tablet', 'phone', 'other'];
      
      for (const deviceType of deviceTypes) {
        const deviceId = `${deviceType}-${randomUUID()}`;
        
        const response = await request(app)
          .post('/api/v1/devices/register')
          .set('Authorization', `Bearer ${userA_token}`)
          .send({
            device_id: deviceId,
            device_type: deviceType,
          });

        expect(response.status).toBe(200);
        expect(response.body.device.device_type).toBe(deviceType);
      }
    });

    it('should support all storage modes', async () => {
      const storageModes = ['local', 'cloud', 'hybrid'];
      
      for (const storageMode of storageModes) {
        const deviceId = `laptop-${storageMode}-${randomUUID()}`;
        
        const response = await request(app)
          .post('/api/v1/devices/register')
          .set('Authorization', `Bearer ${userA_token}`)
          .send({
            device_id: deviceId,
            device_type: 'laptop',
            storage_mode: storageMode,
          });

        expect(response.status).toBe(200);
        expect(response.body.device.storage_mode).toBe(storageMode);
      }
    });

    it('should accept optional metadata, agent_version, os_info, hardware_info', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
          metadata: { custom_field: 'value', battery: 85 },
          agent_version: 'v1.2.3',
          os_info: 'Windows 11 Pro',
          hardware_info: { cpu: 'Intel i7', ram: '16GB' },
        });

      expect(response.status).toBe(200);
      expect(response.body.device.metadata).toEqual({ custom_field: 'value', battery: 85 });
      expect(response.body.device.agent_version).toBe('v1.2.3');
      expect(response.body.device.os_info).toBe('Windows 11 Pro');
      expect(response.body.device.hardware_info).toEqual({ cpu: 'Intel i7', ram: '16GB' });
    });
  });

  describe('POST /api/v1/devices/register - Idempotency (Upsert)', () => {
    
    it('should update existing device on duplicate registration (same owner)', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      // First registration
      const response1 = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
          device_name: 'Original Name',
          storage_mode: 'cloud',
        });

      expect(response1.status).toBe(200);
      expect(response1.body.device.device_name).toBe('Original Name');
      
      // Second registration (upsert)
      const response2 = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
          device_name: 'Updated Name',
          storage_mode: 'hybrid',
        });

      expect(response2.status).toBe(200);
      expect(response2.body.device.device_name).toBe('Updated Name');
      expect(response2.body.device.storage_mode).toBe('hybrid');
    });

    it('should handle multiple registration retries without creating duplicates', async () => {
      const deviceId = `phone-${randomUUID()}`;
      
      // Simulate 3 retries (network issues)
      const responses = await Promise.all([
        request(app)
          .post('/api/v1/devices/register')
          .set('Authorization', `Bearer ${userA_token}`)
          .send({ device_id: deviceId, device_type: 'phone' }),
        request(app)
          .post('/api/v1/devices/register')
          .set('Authorization', `Bearer ${userA_token}`)
          .send({ device_id: deviceId, device_type: 'phone' }),
        request(app)
          .post('/api/v1/devices/register')
          .set('Authorization', `Bearer ${userA_token}`)
          .send({ device_id: deviceId, device_type: 'phone' }),
      ]);

      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body.device.device_id).toBe(deviceId);
      });

      // Verify only one device in store
      const devices = supabaseTestStore.get('devices_unified') ?? [];
      const matchingDevices = devices.filter(d => d.device_id === deviceId);
      expect(matchingDevices.length).toBe(1);
    });
  });

  describe('POST /api/v1/devices/register - Ownership Conflict', () => {
    
    it('should reject registration if device belongs to another user (409)', async () => {
      const deviceId = `shared-laptop-${randomUUID()}`;
      
      // User A registers device
      const response1 = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
        });

      expect(response1.status).toBe(200);
      
      // User B attempts to register same device_id
      const response2 = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userB_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
        });

      expect(response2.status).toBe(409);
      expect(response2.body.error).toBe('DEVICE_OWNERSHIP_CONFLICT');
      expect(response2.body.message).toContain('already registered to another user');
    });

    it('should allow same device_id if owner is same (upsert)', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      // First registration
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });
      
      // Second registration (same user)
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });

      expect(response.status).toBe(200);
    });
  });

  describe('POST /api/v1/devices/register - Validation Errors', () => {
    
    it('should reject missing device_id (400)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_type: 'laptop',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should reject missing device_type (400)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: 'test-device',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid device_id format (400)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: 'invalid!@#$%device',
          device_type: 'laptop',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid device_type (400)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: 'test-device',
          device_type: 'invalid_type',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid storage_mode (400)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: 'test-device',
          device_type: 'laptop',
          storage_mode: 'invalid_mode',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should reject invalid owner_user_id format (400)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: 'test-device',
          device_type: 'laptop',
          owner_user_id: 'not-a-uuid',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/v1/devices/register - Authentication', () => {
    
    it('should reject request without Authorization header (401)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .send({
          device_id: 'test-device',
          device_type: 'laptop',
        });

      expect(response.status).toBe(401);
    });

    it('should reject request with invalid JWT token (401)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', 'Bearer invalid_token_12345')
        .send({
          device_id: 'test-device',
          device_type: 'laptop',
        });

      expect(response.status).toBe(401);
    });

    it('should reject request with expired JWT token (401)', async () => {
      const expiredToken = jwt.sign(
        { sub: userA_id, email: 'userA@test.com', aud: 'authenticated', role: 'authenticated' },
        JWT_SECRET,
        { expiresIn: '-1h' }, // Expired 1 hour ago
      );

      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${expiredToken}`)
        .send({
          device_id: 'test-device',
          device_type: 'laptop',
        });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/v1/devices/list - RLS Enforcement', () => {
    
    it('should return only devices owned by authenticated user', async () => {
      // User A registers 2 devices
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: 'userA-device-1', device_type: 'laptop' });
      
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: 'userA-device-2', device_type: 'phone' });
      
      // User B registers 1 device
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userB_token}`)
        .send({ device_id: 'userB-device-1', device_type: 'tablet' });
      
      // User A lists devices (should see only their 2 devices)
      const response = await request(app)
        .get('/api/v1/devices/list')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      expect(response.body.devices).toHaveLength(2);
      expect(response.body.devices.every((d: any) => d.owner_id === userA_id)).toBe(true);
      expect(response.body.devices.some((d: any) => d.device_id === 'userB-device-1')).toBe(false);
    });

    it('should support filtering by device_type', async () => {
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: 'laptop-1', device_type: 'laptop' });
      
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: 'phone-1', device_type: 'phone' });
      
      const response = await request(app)
        .get('/api/v1/devices/list?device_type=laptop')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      expect(response.body.devices).toHaveLength(1);
      expect(response.body.devices[0].device_type).toBe('laptop');
    });

    it('should support filtering by status', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });
      
      const response = await request(app)
        .get('/api/v1/devices/list?status=online')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      expect(response.body.devices.every((d: any) => d.status === 'online')).toBe(true);
    });

    it('should support pagination with limit and offset', async () => {
      // Register 5 devices
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/v1/devices/register')
          .set('Authorization', `Bearer ${userA_token}`)
          .send({ device_id: `device-${i}`, device_type: 'laptop' });
      }
      
      const response = await request(app)
        .get('/api/v1/devices/list?limit=2&offset=1')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      expect(response.body.devices).toHaveLength(2);
      expect(response.body.limit).toBe(2);
      expect(response.body.offset).toBe(1);
    });
  });

  describe('GET /api/v1/devices/:device_id - Ownership Check', () => {
    
    it('should return device if owned by authenticated user', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });
      
      const response = await request(app)
        .get(`/api/v1/devices/${deviceId}`)
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      expect(response.body.device.device_id).toBe(deviceId);
      expect(response.body.device.owner_id).toBe(userA_id);
    });

    it('should return 404 if device not owned by authenticated user', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      // User A registers device
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });
      
      // User B attempts to get device
      const response = await request(app)
        .get(`/api/v1/devices/${deviceId}`)
        .set('Authorization', `Bearer ${userB_token}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('DEVICE_NOT_FOUND');
    });

    it('should return 404 if device does not exist', async () => {
      const response = await request(app)
        .get('/api/v1/devices/nonexistent-device')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('DEVICE_NOT_FOUND');
    });
  });

  describe('PATCH /api/v1/devices/:id/storage-mode - Update Storage Mode', () => {
    
    it('should update storage_mode for owned device', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      const registerResponse = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceId,
          device_type: 'laptop',
          storage_mode: 'cloud',
        });

      expect(registerResponse.status).toBe(200);
      
      const response = await request(app)
        .patch(`/api/v1/devices/${deviceId}/storage-mode`)
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ storage_mode: 'hybrid' });

      expect(response.status).toBe(200);
      expect(response.body.storage_mode).toBe('hybrid');
      expect(response.body.device.storage_mode).toBe('hybrid');
    });

    it('should reject update for device not owned by user (403)', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      // User A registers device
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });
      
      // User B attempts to update storage mode
      const response = await request(app)
        .patch(`/api/v1/devices/${deviceId}/storage-mode`)
        .set('Authorization', `Bearer ${userB_token}`)
        .send({ storage_mode: 'local' });

      expect(response.status).toBe(403);
      expect(response.body.error).toBe('FORBIDDEN');
    });

    it('should reject invalid storage_mode value (400)', async () => {
      const deviceId = `laptop-${randomUUID()}`;
      
      await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceId, device_type: 'laptop' });
      
      const response = await request(app)
        .patch(`/api/v1/devices/${deviceId}/storage-mode`)
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ storage_mode: 'invalid_mode' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });
  });
});
