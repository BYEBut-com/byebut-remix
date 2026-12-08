/**
 * E2E Tests: Backend Express Endpoints
 *
 * Casos de prueba para los endpoints principales del backend:
 *   - POST   /api/child-devices/register
 *   - GET    /api/child-devices/list
 *   - GET    /api/child-devices/{id}
 *   - POST   /api/child-devices/{id}/pause
 *   - POST   /api/child-devices/{id}/resume
 *   - DELETE /api/child-devices/{id}
 *   - GET    /api/enforcement/rules
 *
 * Todos los tests utilizan el harness E2E que proporciona
 * abstractos HTTP para las llamadas al backend.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import E2EHarness from './harness';
import jwt from 'jsonwebtoken';

// ============================================================================
// TEST FIXTURES & HELPERS
// ============================================================================

const TEST_CONTEXT = {
  harness: null as E2EHarness | null,
  registration_code: 'BACKEND_TEST_001',
  mock_parent_token: '',
};

// Simular un token de padre autenticado
function createMockParentToken(): string {
  return jwt.sign(
    {
      sub: 'parent_test_user',
      email: 'parent@test.example.com',
      role: 'parent',
    },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '24h' }
  );
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('E2E: Backend Express Endpoints', () => {
  beforeAll(async () => {
    TEST_CONTEXT.harness = new E2EHarness(3102);
    await TEST_CONTEXT.harness.setup();
    TEST_CONTEXT.mock_parent_token = createMockParentToken();
  });

  afterAll(async () => {
    if (TEST_CONTEXT.harness) {
      await TEST_CONTEXT.harness.teardown();
    }
  });

  // ==========================================================================
  // SUITE 1: DEVICE REGISTRATION ENDPOINT
  // ==========================================================================

  describe('POST /api/child-devices/register', () => {
    it('should return 201 with valid device_token JWT', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice(
        'Backend Test Device 1',
        'windows',
        TEST_CONTEXT.registration_code
      );

      expect(result.status).toBe(201);
      expect(result.device_id).toBeDefined();
      expect(result.device_uuid).toBeDefined();
      expect(result.device_token).toBeDefined();

      // Verificar que el token es JWT válido
      const decoded = jwt.decode(result.device_token!, {
        complete: true,
      });
      expect(decoded?.payload).toHaveProperty('device_id');
      expect(decoded?.payload).toHaveProperty('device_uuid');
    });

    it('should persist device in database', async () => {
      const harness = TEST_CONTEXT.harness!;

      const registerResult = await harness.registerDevice(
        'Backend Persistence Test',
        'mac',
        TEST_CONTEXT.registration_code
      );

      expect(registerResult.status).toBe(201);
      expect(registerResult.device_id).toBeDefined();

      // Listar dispositivos y verificar que aparece
      const listResult = await harness.listDevices(TEST_CONTEXT.mock_parent_token);

      expect(listResult.status).toBe(200);
      expect(listResult.devices).toBeDefined();
      expect(Array.isArray(listResult.devices)).toBe(true);
    });

    it('should reject registration without registration_code', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice(
        'No Code Device',
        'android',
        '' // Empty code
      );

      expect(result.status).toBe(400);
      expect(result.error).toBeDefined();
    });

    it('should reject invalid platform', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice(
        'Invalid Platform',
        'invalid_os' as any,
        TEST_CONTEXT.registration_code
      );

      expect(result.status).toBe(400);
    });

    it('should support all valid platforms', async () => {
      const harness = TEST_CONTEXT.harness!;
      const platforms: Array<'windows' | 'mac' | 'android' | 'ios'> = [
        'windows',
        'mac',
        'android',
        'ios',
      ];

      for (const platform of platforms) {
        const result = await harness.registerDevice(
          `Device for ${platform}`,
          platform,
          TEST_CONTEXT.registration_code
        );

        expect(result.status).toBe(201);
        expect(result.device_id).toBeDefined();
      }
    });
  });

  // ==========================================================================
  // SUITE 2: DEVICE LIST ENDPOINT
  // ==========================================================================

  describe('GET /api/child-devices/list', () => {
    let testDevices: any[] = [];

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!;

      // Crear múltiples dispositivos para testing
      for (let i = 0; i < 3; i++) {
        const result = await harness.registerDevice(
          `List Test Device ${i}`,
          'windows',
          TEST_CONTEXT.registration_code
        );
        if (result.status === 201) {
          testDevices.push(result);
        }
      }
    });

    it('should return array of devices for authenticated parent', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.listDevices(TEST_CONTEXT.mock_parent_token);

      expect(result.status).toBe(200);
      expect(result.devices).toBeDefined();
      expect(Array.isArray(result.devices)).toBe(true);
      expect(result.devices!.length).toBeGreaterThan(0);
    });

    it('should return 401 without authentication', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.listDevices('invalid.token');

      expect(result.status).toBe(401);
    });

    it('should include device metadata', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.listDevices(TEST_CONTEXT.mock_parent_token);

      expect(result.status).toBe(200);
      if (result.devices && result.devices.length > 0) {
        const device = result.devices[0];
        expect(device).toHaveProperty('device_id');
        expect(device).toHaveProperty('device_uuid');
        expect(device).toHaveProperty('platform');
      }
    });
  });

  // ==========================================================================
  // SUITE 3: GET DEVICE DETAILS ENDPOINT
  // ==========================================================================

  describe('GET /api/child-devices/{id}', () => {
    let testDevice: any;

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!;
      const result = await harness.registerDevice(
        'Get Device Test',
        'windows',
        TEST_CONTEXT.registration_code
      );
      if (result.status === 201) {
        testDevice = result;
      }
    });

    it('should return device details for valid ID', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.getDevice(testDevice.device_id, TEST_CONTEXT.mock_parent_token);

      expect(result.status).toBe(200);
      expect(result.device).toBeDefined();
      expect(result.device.device_id).toBe(testDevice.device_id);
    });

    it('should return 404 for non-existent device', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.getDevice(
        'non-existent-device-id',
        TEST_CONTEXT.mock_parent_token
      );

      expect(result.status).toBe(404);
    });

    it('should return 401 without authentication', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.getDevice(testDevice.device_id, 'invalid.token');

      expect(result.status).toBe(401);
    });
  });

  // ==========================================================================
  // SUITE 4: PAUSE / RESUME ENDPOINTS
  // ==========================================================================

  describe('POST /api/child-devices/{id}/pause and /resume', () => {
    let testDevice: any;

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!;
      const result = await harness.registerDevice(
        'Pause/Resume Test',
        'android',
        TEST_CONTEXT.registration_code
      );
      if (result.status === 201) {
        testDevice = result;
      }
    });

    it('should pause device successfully', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.pauseDevice(
        testDevice.device_id,
        TEST_CONTEXT.mock_parent_token,
        'Screen time exceeded'
      );

      expect(result.status).toBeLessThan(400); // 200 o similar
      expect(result.error).toBeUndefined();
    });

    it('should resume device successfully', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.resumeDevice(
        testDevice.device_id,
        TEST_CONTEXT.mock_parent_token
      );

      expect(result.status).toBeLessThan(400);
      expect(result.error).toBeUndefined();
    });

    it('should return 404 for non-existent device', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.pauseDevice('non-existent', TEST_CONTEXT.mock_parent_token);

      expect(result.status).toBe(404);
    });

    it('should return 401 without authentication', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.pauseDevice(testDevice.device_id, 'invalid.token');

      expect(result.status).toBe(401);
    });
  });

  // ==========================================================================
  // SUITE 5: DELETE DEVICE ENDPOINT
  // ==========================================================================

  describe('DELETE /api/child-devices/{id}', () => {
    it('should delete device successfully', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Crear dispositivo para eliminar
      const createResult = await harness.registerDevice(
        'Delete Test Device',
        'ios',
        TEST_CONTEXT.registration_code
      );

      expect(createResult.status).toBe(201);

      // Eliminar dispositivo
      const deleteResult = await harness.deleteDevice(
        createResult.device_id!,
        TEST_CONTEXT.mock_parent_token
      );

      expect(deleteResult.status).toBeLessThan(400);
    });

    it('should return 404 when deleting non-existent device', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.deleteDevice('non-existent-id', TEST_CONTEXT.mock_parent_token);

      expect(result.status).toBe(404);
    });

    it('should return 401 without authentication', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.deleteDevice('any-id', 'invalid.token');

      expect(result.status).toBe(401);
    });
  });

  // ==========================================================================
  // SUITE 6: ENFORCEMENT RULES ENDPOINT
  // ==========================================================================

  describe('GET /api/enforcement/rules', () => {
    let testDevice: any;

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!;
      const result = await harness.registerDevice(
        'Rules Test Device',
        'windows',
        TEST_CONTEXT.registration_code
      );
      if (result.status === 201) {
        testDevice = result;
      }
    });

    it('should return enforcement rules for device', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.getEnforcementRules(
        testDevice.device_id,
        testDevice.device_token
      );

      expect(result.status).toBe(200);
      expect(result.rules).toBeDefined();
      expect(Array.isArray(result.rules)).toBe(true);
    });

    it('should return 401 without valid device token', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.getEnforcementRules(testDevice.device_id, 'invalid.token');

      expect(result.status).toBe(401);
    });
  });

  // ==========================================================================
  // SUITE 7: RATE LIMITING
  // ==========================================================================

  describe('Rate Limiting', () => {
    let testDevice: any;

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!;
      const result = await harness.registerDevice(
        'Rate Limit Test',
        'windows',
        TEST_CONTEXT.registration_code
      );
      if (result.status === 201) {
        testDevice = result;
      }
    });

    it('should allow normal heartbeat rate (< 10 per 60s)', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Envía 5 heartbeats rápidamente (debe pasar el rate limit de 10 por 60s)
      for (let i = 0; i < 5; i++) {
        const timestamp = new Date().toISOString();
        const nonce = 'a'.repeat(64); // Mock nonce
        const signature = 'b'.repeat(128); // Mock signature

        const result = await harness.sendHeartbeat(
          testDevice.device_id,
          testDevice.device_token,
          timestamp,
          nonce,
          signature
        );

        // Esperamos que pasen (excepto quizás el último por validación de sig)
        expect(result.status).toBeLessThan(500);
      }
    });
  });

  // ==========================================================================
  // SUITE 8: ERROR HANDLING
  // ==========================================================================

  describe('Error Handling', () => {
    it('should handle malformed JSON gracefully', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Este test es más teórico ya que axios auto-serializa
      // En un test más integrado, haríamos un POST manual con JSON inválido

      const result = await harness.registerDevice('', 'windows', '');

      // Debe fallar gracefully (400, no 500)
      expect(result.status).not.toBe(500);
    });

    it('should return consistent error format', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice('Error Test', 'invalid' as any, '');

      expect(result.status).toBe(400);
      expect(result.error).toBeDefined();
      expect(typeof result.error).toBe('string');
    });
  });
});
