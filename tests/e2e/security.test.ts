/**
 * E2E Tests: Security Validations
 *
 * Casos de prueba críticos para la seguridad del sistema:
 *   1. JWT Device Token Validation
 *   2. Ed25519 Signature Verification
 *   3. Nonce Validation (formato, no-replay)
 *   4. Timestamp Skew Detection
 *   5. Authorization & Authentication
 *   6. Input Validation & Injection Prevention
 *   7. Rate Limiting on Heartbeat
 *   8. RLS (Row-Level Security) Enforcement
 *
 * CRÍTICO: Estos tests validan que el sistema rechace intentos de ataque
 * y garantice que un usuario no pueda acceder a datos de otro usuario.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import E2EHarness from './harness';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

// ============================================================================
// TEST FIXTURES
// ============================================================================

const TEST_CONTEXT = {
  harness: null as E2EHarness | null,
  parent_token: '',
  device_token: '',
  device_id: '',
  registration_code: 'SEC_TEST_001',
};

function createMockParentToken(userId: string = 'parent_1'): string {
  return jwt.sign(
    {
      sub: userId,
      email: `parent_${userId}@test.com`,
      role: 'parent',
    },
    process.env.JWT_SECRET || 'test-secret',
    { expiresIn: '24h' }
  );
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Crea una firma válida pero falsa para testing
 */
function createFakeSignature(): string {
  return crypto.randomBytes(64).toString('hex');
}

/**
 * Crea un JWT inválido (con secret errado)
 */
function createInvalidJWT(): string {
  return jwt.sign(
    {
      device_id: 'fake_device',
      device_uuid: 'fake_uuid',
    },
    'wrong-secret', // Secret incorrecto
    { expiresIn: '30d' }
  );
}

/**
 * Crea un nonce inválido (no 64 hex chars)
 */
function createInvalidNonce(): string {
  return 'invalid_nonce_' + Math.random().toString(36).substring(7);
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('E2E: Security Validations', () => {
  beforeAll(async () => {
    TEST_CONTEXT.harness = new E2EHarness(3002);
    await TEST_CONTEXT.harness.setup();
    TEST_CONTEXT.parent_token = createMockParentToken('parent_1');

    // Crear un dispositivo de test
    const result = await TEST_CONTEXT.harness.registerDevice(
      'Security Test Device',
      'windows',
      TEST_CONTEXT.registration_code
    );

    if (result.status === 201) {
      TEST_CONTEXT.device_id = result.device_id!;
      TEST_CONTEXT.device_token = result.device_token!;
    }
  });

  afterAll(async () => {
    if (TEST_CONTEXT.harness) {
      await TEST_CONTEXT.harness.teardown();
    }
  });

  // ==========================================================================
  // SUITE 1: JWT DEVICE TOKEN VALIDATION
  // ==========================================================================

  describe('JWT Device Token Validation', () => {
    it('should reject request with no token', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        '', // Empty token
        new Date().toISOString(),
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(401);
      expect(result.error).toMatch(/missing|no|token|unauthorized/i);
    });

    it('should reject malformed JWT', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        'not.a.valid.jwt.format',
        new Date().toISOString(),
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(401);
      expect(result.error).toMatch(/invalid|malformed|jwt/i);
    });

    it('should reject JWT with wrong signature', async () => {
      const harness = TEST_CONTEXT.harness!;

      const invalidToken = createInvalidJWT();

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        invalidToken,
        new Date().toISOString(),
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(401);
    });

    it('should reject expired JWT', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Crea un JWT que expiró hace 1 hora
      const expiredToken = jwt.sign(
        {
          device_id: TEST_CONTEXT.device_id,
          device_uuid: 'test_uuid',
        },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '-1h' } // Negative = ya expiró
      );

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        expiredToken,
        new Date().toISOString(),
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(401);
      expect(result.error).toMatch(/expired|token/i);
    });

    it('should validate JWT device_id matches URL parameter', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Usa un token válido pero para un device_id diferente
      // (Este test es más teórico; la validación real requiere múltiples devices)
      const result = await harness.sendHeartbeat(
        'different_device_id',
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(401);
    });
  });

  // ==========================================================================
  // SUITE 2: NONCE VALIDATION
  // ==========================================================================

  describe('Nonce Validation', () => {
    it('should reject nonce with invalid format (not 64 hex)', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        createInvalidNonce(), // Invalid format
        'b'.repeat(128)
      );

      expect(result.status).toBe(400);
      expect(result.error).toMatch(/nonce|format/i);
    });

    it('should reject too-short nonce', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        'abc123', // Too short
        'b'.repeat(128)
      );

      expect(result.status).toBe(400);
    });

    it('should reject nonce with non-hex characters', async () => {
      const harness = TEST_CONTEXT.harness!;

      const invalidNonce = 'g'.repeat(64); // 'g' is not valid hex
      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        invalidNonce,
        'b'.repeat(128)
      );

      expect(result.status).toBe(400);
    });

    it('should reject replay of same nonce within 5-minute window', async () => {
      const harness = TEST_CONTEXT.harness!;

      const timestamp = new Date().toISOString();
      const nonce = crypto.randomBytes(32).toString('hex'); // Valid 64-char nonce
      const signature = crypto.randomBytes(64).toString('hex');

      // Primer intento (puede fallar por sig inválida, pero pasa validación de nonce)
      await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        timestamp,
        nonce,
        signature
      );

      // Segundo intento con el mismo nonce (debe rechazarse por replay)
      const result2 = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        timestamp,
        nonce,
        signature
      );

      expect(result2.status).toBe(400);
      expect(result2.error).toMatch(/replay|already|used|duplicate/i);
    });
  });

  // ==========================================================================
  // SUITE 3: TIMESTAMP VALIDATION
  // ==========================================================================

  describe('Timestamp Skew Detection', () => {
    it('should reject timestamp > 60 seconds in past', async () => {
      const harness = TEST_CONTEXT.harness!;

      // 2 minutos en el pasado
      const skewedTimestamp = new Date(Date.now() - 120 * 1000).toISOString();

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        skewedTimestamp,
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(400);
      expect(result.error).toMatch(/timestamp|skew|clock|time/i);
    });

    it('should reject timestamp > 60 seconds in future', async () => {
      const harness = TEST_CONTEXT.harness!;

      // 2 minutos en el futuro
      const futuristicTimestamp = new Date(Date.now() + 120 * 1000).toISOString();

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        futuristicTimestamp,
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(400);
      expect(result.error).toMatch(/timestamp|skew|clock|time/i);
    });

    it('should accept timestamp within ±60 second window', async () => {
      const harness = TEST_CONTEXT.harness!;

      // 30 segundos en el pasado (dentro del window)
      const validTimestamp = new Date(Date.now() - 30 * 1000).toISOString();

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        validTimestamp,
        'a'.repeat(64),
        'b'.repeat(128)
      );

      // Puede fallar por firma inválida, pero no por timestamp
      expect(result.status).not.toBe(400);
      expect(result.error).not.toMatch(/timestamp|skew|clock/i);
    });

    it('should reject invalid ISO 8601 timestamp format', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        'not-a-valid-timestamp', // Invalid format
        'a'.repeat(64),
        'b'.repeat(128)
      );

      expect(result.status).toBe(400);
    });
  });

  // ==========================================================================
  // SUITE 4: SIGNATURE VALIDATION
  // ==========================================================================

  describe('Ed25519 Signature Validation', () => {
    it('should reject missing signature', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        'a'.repeat(64),
        '' // Empty signature
      );

      expect(result.status).toBe(401);
      expect(result.error).toMatch(/signature|unauthorized/i);
    });

    it('should reject invalid signature format', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        'a'.repeat(64),
        'not_hex_format_@#$%' // Invalid hex
      );

      expect(result.status).toBe(401);
    });

    it('should reject signature that does not verify', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Usa una firma válida en formato pero que no matchea el payload
      const invalidSignature = crypto.randomBytes(64).toString('hex');

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        TEST_CONTEXT.device_token,
        new Date().toISOString(),
        'a'.repeat(64),
        invalidSignature
      );

      expect(result.status).toBe(401);
      expect(result.error).toMatch(/signature|unauthorized/i);
    });
  });

  // ==========================================================================
  // SUITE 5: AUTHORIZATION & RLS
  // ==========================================================================

  describe('Authorization & Row-Level Security (RLS)', () => {
    let parentToken1: string;
    let parentToken2: string;
    let device1: any;
    let device2: any;

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!;

      // Simula dos padres diferentes
      parentToken1 = createMockParentToken('parent_1');
      parentToken2 = createMockParentToken('parent_2');

      // Padre 1 crea un dispositivo
      const result1 = await harness.registerDevice(
        'Parent1 Device',
        'windows',
        TEST_CONTEXT.registration_code
      );
      device1 = result1;

      // Padre 2 crea otro dispositivo
      const result2 = await harness.registerDevice(
        'Parent2 Device',
        'mac',
        TEST_CONTEXT.registration_code
      );
      device2 = result2;
    });

    it('should not allow parent1 to see parent2 devices', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Padre 1 lista sus dispositivos
      const result = await harness.listDevices(parentToken1);

      expect(result.status).toBe(200);
      expect(result.devices).toBeDefined();

      // Verifica que device2 no está en la lista de padre1
      const device2InList = result.devices?.some((d: any) => d.device_id === device2.device_id);
      expect(device2InList).toBe(false);
    });

    it('should not allow parent1 to access parent2 device details', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Padre 1 intenta obtener details de device2
      const result = await harness.getDevice(device2.device_id, parentToken1);

      expect(result.status).toBe(404);
    });

    it('should not allow parent1 to pause parent2 device', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Padre 1 intenta pausar device2
      const result = await harness.pauseDevice(device2.device_id, parentToken1);

      expect(result.status).toBe(404);
    });

    it('should not allow parent1 to delete parent2 device', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Padre 1 intenta eliminar device2
      const result = await harness.deleteDevice(device2.device_id, parentToken1);

      expect(result.status).toBe(404);
    });
  });

  // ==========================================================================
  // SUITE 6: INPUT VALIDATION & INJECTION PREVENTION
  // ==========================================================================

  describe('Input Validation & Injection Prevention', () => {
    it('should reject oversized device_name', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Nombre excesivamente largo (e.g., > 255 chars)
      const longName = 'a'.repeat(1000);

      const result = await harness.registerDevice(
        longName,
        'windows',
        TEST_CONTEXT.registration_code
      );

      expect(result.status).toBe(400);
    });

    it('should handle SQL injection attempts in device_name', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice(
        "'; DROP TABLE devices; --",
        'windows',
        TEST_CONTEXT.registration_code
      );

      expect(result.status).toBe(400);
    });

    it('should handle XSS attempts in device_name', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice(
        '<script>alert("xss")</script>',
        'windows',
        TEST_CONTEXT.registration_code
      );

      expect(result.status).toBe(400);
    });

    it('should reject empty device_name', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.registerDevice('', 'windows', TEST_CONTEXT.registration_code);

      expect(result.status).toBe(400);
    });
  });

  // ==========================================================================
  // SUITE 7: RATE LIMITING ON HEARTBEAT
  // ==========================================================================

  describe('Rate Limiting on Heartbeat', () => {
    it('should allow up to 10 heartbeats per 60 seconds per device', async () => {
      const harness = TEST_CONTEXT.harness!;

      let successCount = 0;

      for (let i = 0; i < 10; i++) {
        const result = await harness.sendHeartbeat(
          TEST_CONTEXT.device_id,
          TEST_CONTEXT.device_token,
          new Date().toISOString(),
          crypto.randomBytes(32).toString('hex'),
          crypto.randomBytes(64).toString('hex')
        );

        if (result.status !== 429) {
          successCount++;
        }
      }

      // Debería permitir al menos algunos (la mayoría fallará por sig inválida, no rate limit)
      expect(successCount).toBeGreaterThan(0);
    });

    it('should return 429 when exceeding rate limit', async () => {
      const harness = TEST_CONTEXT.harness!;

      // Intenta enviar 15 heartbeats muy rápido
      let rateLimitHit = false;

      for (let i = 0; i < 15; i++) {
        const result = await harness.sendHeartbeat(
          TEST_CONTEXT.device_id,
          TEST_CONTEXT.device_token,
          new Date().toISOString(),
          crypto.randomBytes(32).toString('hex'),
          crypto.randomBytes(64).toString('hex')
        );

        if (result.status === 429) {
          rateLimitHit = true;
          break;
        }
      }

      expect(rateLimitHit).toBe(true);
    });
  });

  // ==========================================================================
  // SUITE 8: CONFIDENTIALITY & INTEGRITY
  // ==========================================================================

  describe('Confidentiality & Integrity', () => {
    it('should not expose internal error details in responses', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.sendHeartbeat(
        TEST_CONTEXT.device_id,
        'invalid.token',
        new Date().toISOString(),
        'a'.repeat(64),
        'b'.repeat(128)
      );

      // El error no debe exponer stack traces o detalles internos
      expect(result.error).not.toMatch(/stack|trace|at /i);
    });

    it('should not expose user IDs or secrets in API responses', async () => {
      const harness = TEST_CONTEXT.harness!;

      const result = await harness.listDevices(TEST_CONTEXT.parent_token);

      expect(result.status).toBe(200);
      const responseString = JSON.stringify(result.devices);

      // No debe contener secrets o tokens
      expect(responseString).not.toMatch(/secret|password|token|key/i);
    });
  });
});
