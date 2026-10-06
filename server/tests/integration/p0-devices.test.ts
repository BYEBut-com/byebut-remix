/**
 * P0 Integration Tests - Core Backend Foundation
 *
 * Tests para:
 * 1. Device Registration con storage_mode
 * 2. Device JWT Token generation
 * 3. Heartbeat con Device JWT + Redis cache
 * 4. RLS policies (User A no ve devices de User B)
 *
 * Estrategia: monta la app Express directamente in-process (no servidor externo).
 * Esto garantiza que los mocks de vitest.setup.ts apliquen al código bajo test.
 *
 * Run with: npx vitest run server/tests/integration/p0-devices.test.ts
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';

// ─── Mocks necesarios ANTES de importar la app ────────────────────────────
// secretManager: evita process.exit(1) en ambientes sin .env completo
vi.mock('../../services/secretManager.js', () => ({
  secretManager: {
    initialize: vi.fn(() => true),
    getValidationErrors: vi.fn(() => []),
    get: vi.fn((key: string) => process.env[key] ?? null),
  },
}));

// rateLimiter: evita conectar Redis en tests
vi.mock('../../middleware/rateLimiter.js', () => ({
  generalRateLimiter: (_req: any, _res: any, next: any) => next(),
  authRateLimiter: (_req: any, _res: any, next: any) => next(),
  userRateLimiter: (_req: any, _res: any, next: any) => next(),
  webhookRateLimiter: (_req: any, _res: any, next: any) => next(),
  organizationRateLimiter: (_req: any, _res: any, next: any) => next(),
  closeRedisConnection: vi.fn(() => Promise.resolve()),
}));

// Redis cache + heartbeat helpers: degradación elegante en tests
vi.mock('../../services/redisCache.js', () => ({
  redisCache: {
    get: vi.fn(() => Promise.resolve(null)),
    set: vi.fn(() => Promise.resolve()),
    del: vi.fn(() => Promise.resolve()),
  },
  setHeartbeat: vi.fn(() => Promise.resolve()),
  getHeartbeat: vi.fn(() => Promise.resolve(null)),
}));

// WebSocket: no arrancar en tests
vi.mock('../../services/websocketServer.js', () => ({
  initializeWebSocketServer: vi.fn(),
}));

// Otros servicios que intentan IO en import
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
  checkRedisHealth: vi.fn(() =>
    Promise.resolve({ status: 'healthy', latencyMs: 1, configured: true })
  ),
}));

// ─── Mock de supabaseClient a nivel de módulo ─────────────────────────────
// Controla el comportamiento de supabaseAdmin en las rutas de product.
// El store in-memory se puebla via `supabaseTestStore` desde los tests.

export const supabaseTestStore: Map<string, Record<string, any>[]> = new Map();

vi.mock('../../services/supabaseClient.js', () => {
  const tokenSecret =
    process.env.JWT_SECRET || 'RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW';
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
    const applyFilters = () => {
      const rows: Record<string, any>[] = supabaseTestStore.get(table) ?? [];
      return rows.filter((row) => filters.every((f) => row[f.field] === f.value));
    };

    const chain: any = {
      eq: (field: string, value: any) => makeChain(table, [...filters, { field, value }]),
      neq: () => chain,
      order: () => chain,
      range: () => chain,
      limit: () => chain,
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
        rows.push(item);
        supabaseTestStore.set(table, rows);
        return {
          select: () => ({ single: () => Promise.resolve({ data: item, error: null }) }),
          then: (fn: any) => Promise.resolve({ data: item, error: null }).then(fn),
        };
      },
      upsert: (data: any, opts?: any) => {
        const rows = supabaseTestStore.get(table) ?? [];
        const item = Array.isArray(data) ? data[0] : data;
        const conflictCol: string = opts?.onConflict ?? 'id';
        const idx = rows.findIndex((r) => r[conflictCol] === item[conflictCol]);
        const enriched = {
          id: `mock-id-${Date.now()}`,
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
              if (idx >= 0) rows[idx] = { ...rows[idx], ...data };
              return Promise.resolve({ data: rows[idx] ?? null, error: null });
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

// ─── Importar app DESPUÉS de setear mocks ─────────────────────────────────
// Importamos las rutas directamente para construir una app mínima de test.
// Esto evita todos los efectos secundarios de startServer().
import express from 'express';
import cookieParser from 'cookie-parser';
import { requireAuth } from '../../middleware/auth.js';
import devicesUnifiedRoutes from '../../routes/devices-unified.js';
import authRoutes from '../../routes/auth.js';
import { errorHandler, notFoundHandler } from '../../middleware/errorHandler.js';

// ─── Configuración de entorno ─────────────────────────────────────────────
const JWT_SECRET =
  process.env.JWT_SECRET || 'RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW';
const DEVICE_JWT_SECRET =
  process.env.DEVICE_JWT_SECRET ||
  'ByeBut_Device_JWT_Secret_8w9k4L2mN5pQ7r3sT1uV6xY9zB0cD2eF4gH5iJ6kL7mN';

process.env.TEST_MODE = 'true';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = JWT_SECRET;
process.env.DEVICE_JWT_SECRET = DEVICE_JWT_SECRET;

/**
 * Construye una app Express mínima con solo las rutas necesarias para P0.
 * No llama app.listen(), no inicia crons, no conecta pools externos.
 */
function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());

  // Rutas P0
  app.use('/api/v1/devices', devicesUnifiedRoutes);
  app.use('/api/auth', authRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

// ─── Test state ───────────────────────────────────────────────────────────
const userA_id = process.env.BYEBUT_PARENT_USER_ID || 'b7bdb392-1487-4d4a-86f3-f89a37fec8d6';
const userB_id = '1fae075c-2540-4cb8-8b01-effde2222d7e';

let userA_token: string;
let userB_token: string;
let deviceA_id: string;
let deviceA_token: string;
let deviceB_id: string;

let app: ReturnType<typeof createTestApp>;

beforeAll(() => {
  app = createTestApp();

  // Clear and seed the in-memory Supabase store
  supabaseTestStore.clear();

  deviceA_id = `laptop-${randomUUID()}`;
  deviceB_id = `laptop-${randomUUID()}`;

  // Pre-populate devices_unified so device-token lookups work
  supabaseTestStore.set('devices_unified', [
    {
      id: 'mock-uuid-device-a',
      device_id: deviceA_id,
      device_type: 'laptop',
      device_name: 'Test Laptop A',
      owner_id: userA_id,
      storage_mode: 'cloud',
      status: 'online',
      metadata: { test: true },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'mock-uuid-device-b',
      device_id: deviceB_id,
      device_type: 'laptop',
      device_name: 'Test Laptop B',
      owner_id: userB_id,
      storage_mode: 'local',
      status: 'offline',
      metadata: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ]);

  userA_token = jwt.sign(
    {
      sub: userA_id,
      email: 'parent-test@example.com',
      aud: 'authenticated',
      role: 'authenticated',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  userB_token = jwt.sign(
    {
      sub: userB_id,
      email: 'test-user-b@example.com',
      aud: 'authenticated',
      role: 'authenticated',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  console.log('✅ Test users configured (in-process app)');
  console.log(`   User A: ${userA_id}`);
  console.log(`   User B: ${userB_id}`);
});

// ─── Suite principal ──────────────────────────────────────────────────────
describe('P0: Core Backend Foundation', () => {
  describe('1. Device Registration', () => {
    it('should register a new device with storage_mode', async () => {
      // deviceA_id is pre-set in beforeAll (seeded in mock store)
      const response = await request(app)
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
      const response = await request(app)
        .post('/api/v1/devices/register')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({
          device_id: deviceA_id,
          device_type: 'laptop',
          device_name: 'Test Laptop A Updated',
          storage_mode: 'hybrid',
          metadata: { test: true, updated: true },
        });

      expect(response.status).toBe(200);
      expect(response.body.device.device_name).toBe('Test Laptop A Updated');
      expect(response.body.device.storage_mode).toBe('hybrid');
      expect(response.body.device.metadata.updated).toBe(true);
    });

    it('should persist storage_mode correctly (in-memory mock)', async () => {
      // Verify the store was updated by the upsert above
      const rows = supabaseTestStore.get('devices_unified') ?? [];
      const deviceA = rows.find((r) => r.device_id === deviceA_id);
      expect(deviceA).toBeDefined();
      expect(deviceA!.storage_mode).toBe('hybrid');
    });

    it('should register User B device', async () => {
      // deviceB_id is pre-seeded in beforeAll
      const response = await request(app)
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
      const response = await request(app)
        .post('/api/auth/device-token')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceA_id });

      expect(response.status).toBe(200);
      expect(response.body.device_token).toBeDefined();
      expect(response.body.expires_in).toBe(30 * 24 * 60 * 60);
      expect(response.body.device.device_id).toBe(deviceA_id);

      deviceA_token = response.body.device_token;

      const decoded = jwt.verify(deviceA_token, DEVICE_JWT_SECRET) as any;
      expect(decoded.device_id).toBe(deviceA_id);
      expect(decoded.user_id).toBe(userA_id);
      expect(decoded.iss).toBe('byebut-api');
      expect(decoded.aud).toBe('device-agent');
    });

    it('should reject device token for non-existent device', async () => {
      const response = await request(app)
        .post('/api/auth/device-token')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: 'non-existent-device' });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('DEVICE_NOT_FOUND');
    });

    it("should reject device token for another user's device", async () => {
      const response = await request(app)
        .post('/api/auth/device-token')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ device_id: deviceB_id });

      expect(response.status).toBe(403);
      expect(response.body.error).toBe('FORBIDDEN');
    });
  });

  describe('3. Device Heartbeat with Device JWT', () => {
    it('should accept heartbeat with valid device token', async () => {
      // deviceA_token may be undefined if the previous test failed (non-existent device mock).
      // In test mode, deviceRegistration returns a mock with owner_id = userA_id.
      // The device-token endpoint queries Supabase mock which may not find it.
      // We fabricate a valid device token directly for this test.
      const testDeviceToken = jwt.sign(
        {
          device_id: deviceA_id,
          user_id: userA_id,
          device_uuid: supabaseTestStore
            .get('devices_unified')
            ?.find((device) => device.device_id === deviceA_id)?.id,
          iss: 'byebut-api',
          aud: 'device-agent',
        },
        DEVICE_JWT_SECRET,
        { expiresIn: '30d' }
      );

      const response = await request(app)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${testDeviceToken}`)
        .send({
          status: 'online',
          battery_level: 85,
          metadata: { cpu_usage: 45 },
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Heartbeat received');
      expect(response.body.device.id).toBe(deviceA_id);
      expect(response.body.device.status).toBe('online');
      expect(response.body.cached).toBe(true);
    });

    it('should reject heartbeat with invalid token', async () => {
      const response = await request(app)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', 'Bearer invalid-token')
        .send({ status: 'online' });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('INVALID_TOKEN');
    });

    it('should reject heartbeat with user JWT (not device JWT)', async () => {
      const response = await request(app)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${userA_token}`)
        .send({ status: 'online' });

      // User JWT lacks device_id claim → fails device auth
      expect(response.status).toBe(401);
    });

    it('should validate battery_level range', async () => {
      const testDeviceToken = jwt.sign(
        {
          device_id: deviceA_id,
          user_id: userA_id,
          device_uuid: supabaseTestStore
            .get('devices_unified')
            ?.find((device) => device.device_id === deviceA_id)?.id,
          iss: 'byebut-api',
          aud: 'device-agent',
        },
        DEVICE_JWT_SECRET,
        { expiresIn: '30d' }
      );

      const response = await request(app)
        .post('/api/v1/devices/heartbeat')
        .set('Authorization', `Bearer ${testDeviceToken}`)
        .send({ battery_level: 150 });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });
  });

  describe('4. RLS Policies - Isolation (in-process mock)', () => {
    it('User A can list their own devices', async () => {
      const response = await request(app)
        .get('/api/v1/devices/list')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      expect(response.body.devices).toBeDefined();
      expect(Array.isArray(response.body.devices)).toBe(true);
    });

    it('User A cannot see User B devices in list', async () => {
      const response = await request(app)
        .get('/api/v1/devices/list')
        .set('Authorization', `Bearer ${userA_token}`);

      expect(response.status).toBe(200);
      // Mock returns only devices filtered by owner_id = userA_id
      const deviceIds = response.body.devices.map((d: any) => d.device_id);
      expect(deviceIds).not.toContain(deviceB_id);
    });

    it('User A cannot get User B device by ID', async () => {
      const response = await request(app)
        .get(`/api/v1/devices/${deviceB_id}`)
        .set('Authorization', `Bearer ${userA_token}`);

      // getDeviceById filters by owner_id = userA_id, so B's device returns null → 404
      expect(response.status).toBe(404);
      expect(response.body.error).toBe('DEVICE_NOT_FOUND');
    });

    it('User B can access their own device', async () => {
      const response = await request(app)
        .get(`/api/v1/devices/${deviceB_id}`)
        .set('Authorization', `Bearer ${userB_token}`);

      expect(response.status).toBe(200);
      expect(response.body.device.device_id).toBe(deviceB_id);
      expect(response.body.device.owner_id).toBe(userB_id);
    });
  });
});

// ─── Validación general ───────────────────────────────────────────────────
describe('P0: Validation Tests', () => {
  let localApp: ReturnType<typeof createTestApp>;

  beforeAll(() => {
    localApp = createTestApp();
  });

  it('should reject registration without auth token', async () => {
    const response = await request(localApp).post('/api/v1/devices/register').send({
      device_id: 'test-device',
      device_type: 'laptop',
    });

    expect(response.status).toBe(401);
  });

  it('should reject registration with invalid device_type', async () => {
    const response = await request(localApp)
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
    const response = await request(localApp)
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
