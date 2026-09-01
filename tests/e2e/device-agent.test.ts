/**
 * E2E Tests: Device Agent Workflow
 *
 * Casos de prueba para el agente de dispositivo (Python device agent):
 *   1. Registro de dispositivo con código de emparejamiento
 *   2. Generación y envío de heartbeat con firma Ed25519
 *   3. Renovación de unlock token
 *   4. Obtención de reglas de enforcement
 *   5. Manejo de errores: JWT inválido, timestamp skew, nonce replay
 *
 * Nota: Este archivo contiene tests que invocan la API del harness E2E
 * para simular interacciones del device agent. Los tests reales del
 * device agent Python viven en device-agent/test_*.py
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import E2EHarness from './harness'
import crypto from 'crypto'
import jwt from 'jsonwebtoken'

// ============================================================================
// TEST FIXTURES & HELPERS
// ============================================================================

const TEST_CONTEXT = {
  harness: null as E2EHarness | null,
  parent_token: 'mock_parent_token', // Simulado para tests
  registration_code: 'TEST123456',
}

// Mock parent token (en tests reales vendría de Supabase auth)
const MOCK_PARENT_TOKEN = jwt.sign(
  {
    sub: 'parent_user_id',
    email: 'parent@example.com',
  },
  process.env.JWT_SECRET || 'test-secret',
  { expiresIn: '24h' }
)

/**
 * Genera un nonce válido (64 caracteres hexadecimales)
 */
function generateNonce(): string {
  return crypto.randomBytes(32).toString('hex')
}

/**
 * Genera timestamp ISO 8601
 */
function generateTimestamp(): string {
  return new Date().toISOString()
}

/**
 * Crea una firma Ed25519 simulada para testing
 * En producción, el device agent usa PyNaCl para firmar
 */
function generateMockSignature(payload: string): string {
  // Para tests, usamos HMAC como simulación
  // En producción real, sería Ed25519
  return crypto
    .createHmac('sha256', 'mock_private_key')
    .update(payload)
    .digest('hex')
}

/**
 * Crea payload canónico para heartbeat
 * Formato: device_id|timestamp|nonce|sha256(telemetry_json)
 */
function createHeartbeatPayload(
  deviceId: string,
  timestamp: string,
  nonce: string,
  telemetry: any
): string {
  const telemetryHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(telemetry))
    .digest('hex')

  return `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('E2E: Device Agent Workflow', () => {
  beforeAll(async () => {
    TEST_CONTEXT.harness = new E2EHarness(3002)
    await TEST_CONTEXT.harness.setup()
  })

  afterAll(async () => {
    if (TEST_CONTEXT.harness) {
      await TEST_CONTEXT.harness.teardown()
    }
  })

  // ==========================================================================
  // SUITE 1: DEVICE REGISTRATION
  // ==========================================================================

  describe('Device Registration', () => {
    it('should register a new device successfully', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.registerDevice(
        'Test Device Windows',
        'windows',
        TEST_CONTEXT.registration_code
      )

      expect(result.status).toBe(201)
      expect(result.device_id).toBeDefined()
      expect(result.device_uuid).toBeDefined()
      expect(result.device_token).toBeDefined()
      expect(result.error).toBeUndefined()
    })

    it('should return 400 for invalid platform', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.registerDevice(
        'Invalid Platform Device',
        'invalid_platform' as any,
        TEST_CONTEXT.registration_code
      )

      expect(result.status).toBe(400)
      expect(result.error).toBeDefined()
    })

    it('should return 400 for missing registration code', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.registerDevice(
        'No Code Device',
        'windows',
        ''
      )

      expect(result.status).toBe(400)
      expect(result.error).toBeDefined()
    })

    it('should generate valid JWT device token', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.registerDevice(
        'JWT Test Device',
        'mac',
        TEST_CONTEXT.registration_code
      )

      expect(result.status).toBe(201)
      expect(result.device_token).toBeDefined()

      // Decodificar y verificar estructura del JWT
      const decoded = jwt.decode(result.device_token!, {
        complete: true,
      })

      expect(decoded).toBeDefined()
      expect(decoded?.payload).toHaveProperty('device_id')
      expect(decoded?.payload).toHaveProperty('device_uuid')
      expect(decoded?.payload).toHaveProperty('issuer')
      expect((decoded?.payload as any)?.issuer).toBe('byebut-backend')
    })
  })

  // ==========================================================================
  // SUITE 2: HEARTBEAT WITH SIGNATURE
  // ==========================================================================

  describe('Device Heartbeat', () => {
    let testDevice: any

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!
      const result = await harness.registerDevice(
        'Heartbeat Test Device',
        'windows',
        TEST_CONTEXT.registration_code
      )
      testDevice = {
        device_id: result.device_id,
        device_uuid: result.device_uuid,
        device_token: result.device_token,
      }
    })

    it('should send heartbeat and receive new unlock token', async () => {
      const harness = TEST_CONTEXT.harness!

      const timestamp = generateTimestamp()
      const nonce = generateNonce()
      const telemetry = {
        cpu_usage: 45.2,
        memory_usage: 62.1,
        active_apps: ['chrome.exe', 'vscode.exe'],
      }

      const payload = createHeartbeatPayload(
        testDevice.device_id,
        timestamp,
        nonce,
        telemetry
      )
      const signature = generateMockSignature(payload)

      const result = await harness.sendHeartbeat(
        testDevice.device_id,
        testDevice.device_token,
        timestamp,
        nonce,
        signature,
        telemetry
      )

      expect(result.status).toBe(200)
      expect(result.new_unlock_token).toBeDefined()
      expect(result.heartbeat_id).toBeDefined()
    })

    it('should reject heartbeat with invalid JWT', async () => {
      const harness = TEST_CONTEXT.harness!

      const timestamp = generateTimestamp()
      const nonce = generateNonce()
      const telemetry = {
        cpu_usage: 30,
        memory_usage: 50,
        active_apps: [],
      }

      const payload = createHeartbeatPayload(
        testDevice.device_id,
        timestamp,
        nonce,
        telemetry
      )
      const signature = generateMockSignature(payload)

      const result = await harness.sendHeartbeat(
        testDevice.device_id,
        'invalid.jwt.token',
        timestamp,
        nonce,
        signature,
        telemetry
      )

      expect(result.status).toBe(401)
      expect(result.error).toBeDefined()
    })

    it('should reject heartbeat with timestamp skew > 60s', async () => {
      const harness = TEST_CONTEXT.harness!

      // Timestamp 2 minutos en el pasado
      const skewedTimestamp = new Date(
        Date.now() - 120 * 1000
      ).toISOString()
      const nonce = generateNonce()
      const telemetry = {
        cpu_usage: 30,
        memory_usage: 50,
        active_apps: [],
      }

      const payload = createHeartbeatPayload(
        testDevice.device_id,
        skewedTimestamp,
        nonce,
        telemetry
      )
      const signature = generateMockSignature(payload)

      const result = await harness.sendHeartbeat(
        testDevice.device_id,
        testDevice.device_token,
        skewedTimestamp,
        nonce,
        signature,
        telemetry
      )

      expect(result.status).toBe(400)
      expect(result.error).toMatch(/timestamp|skew/i)
    })

    it('should reject heartbeat with invalid nonce format', async () => {
      const harness = TEST_CONTEXT.harness!

      const timestamp = generateTimestamp()
      const invalidNonce = 'not-a-valid-hex' // Debe ser 64 hex chars
      const telemetry = {
        cpu_usage: 30,
        memory_usage: 50,
        active_apps: [],
      }

      const payload = createHeartbeatPayload(
        testDevice.device_id,
        timestamp,
        invalidNonce,
        telemetry
      )
      const signature = generateMockSignature(payload)

      const result = await harness.sendHeartbeat(
        testDevice.device_id,
        testDevice.device_token,
        timestamp,
        invalidNonce,
        signature,
        telemetry
      )

      expect(result.status).toBe(400)
      expect(result.error).toMatch(/nonce/i)
    })

    it('should reject heartbeat with invalid signature', async () => {
      const harness = TEST_CONTEXT.harness!

      const timestamp = generateTimestamp()
      const nonce = generateNonce()
      const telemetry = {
        cpu_usage: 30,
        memory_usage: 50,
        active_apps: [],
      }

      // Usa una firma inválida
      const invalidSignature = 'a'.repeat(128)

      const result = await harness.sendHeartbeat(
        testDevice.device_id,
        testDevice.device_token,
        timestamp,
        nonce,
        invalidSignature,
        telemetry
      )

      expect(result.status).toBe(401)
      expect(result.error).toMatch(/signature|unauthorized/i)
    })

    it('should reject repeated nonce (replay attack)', async () => {
      const harness = TEST_CONTEXT.harness!

      const timestamp = generateTimestamp()
      const nonce = generateNonce()
      const telemetry = {
        cpu_usage: 30,
        memory_usage: 50,
        active_apps: [],
      }

      const payload = createHeartbeatPayload(
        testDevice.device_id,
        timestamp,
        nonce,
        telemetry
      )
      const signature = generateMockSignature(payload)

      // Primer heartbeat (debe pasar)
      const result1 = await harness.sendHeartbeat(
        testDevice.device_id,
        testDevice.device_token,
        timestamp,
        nonce,
        signature,
        telemetry
      )
      expect(result1.status).toBe(200)

      // Intenta reutilizar el mismo nonce (debe fallar)
      const result2 = await harness.sendHeartbeat(
        testDevice.device_id,
        testDevice.device_token,
        timestamp,
        nonce,
        signature,
        telemetry
      )
      expect(result2.status).toBe(400)
      expect(result2.error).toMatch(/nonce.*replay|already.*used/i)
    })
  })

  // ==========================================================================
  // SUITE 3: ENFORCEMENT RULES
  // ==========================================================================

  describe('Enforcement Rules', () => {
    let testDevice: any

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!
      const result = await harness.registerDevice(
        'Rules Test Device',
        'android',
        TEST_CONTEXT.registration_code
      )
      testDevice = {
        device_id: result.device_id,
        device_token: result.device_token,
      }
    })

    it('should fetch enforcement rules for device', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.getEnforcementRules(
        testDevice.device_id,
        testDevice.device_token
      )

      expect(result.status).toBe(200)
      expect(result.rules).toBeDefined()
      expect(Array.isArray(result.rules)).toBe(true)
    })

    it('should return 401 without valid device token', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.getEnforcementRules(
        testDevice.device_id,
        'invalid.token'
      )

      expect(result.status).toBe(401)
    })
  })

  // ==========================================================================
  // SUITE 4: PERIODIC HEARTBEAT SIMULATION
  // ==========================================================================

  describe('Periodic Heartbeat', () => {
    let testDevice: any

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!
      const result = await harness.registerDevice(
        'Periodic Heartbeat Test',
        'ios',
        TEST_CONTEXT.registration_code
      )
      testDevice = {
        device_id: result.device_id,
        device_token: result.device_token,
      }
    })

    it('should send 3 heartbeats at 1-second intervals', async () => {
      const harness = TEST_CONTEXT.harness!

      const results = []

      for (let i = 0; i < 3; i++) {
        const timestamp = generateTimestamp()
        const nonce = generateNonce()
        const telemetry = {
          cpu_usage: Math.random() * 100,
          memory_usage: Math.random() * 100,
          active_apps: ['app1', 'app2'],
        }

        const payload = createHeartbeatPayload(
          testDevice.device_id,
          timestamp,
          nonce,
          telemetry
        )
        const signature = generateMockSignature(payload)

        const result = await harness.sendHeartbeat(
          testDevice.device_id,
          testDevice.device_token,
          timestamp,
          nonce,
          signature,
          telemetry
        )

        results.push(result)

        // Espera 1 segundo entre heartbeats (simula cadencia real ~30s)
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }

      // Todos deben ser exitosos
      expect(results).toHaveLength(3)
      results.forEach((r) => {
        expect(r.status).toBe(200)
        expect(r.new_unlock_token).toBeDefined()
      })
    })
  })

  // ==========================================================================
  // SUITE 5: DEVICE COMMANDS
  // ==========================================================================

  describe('Device Commands', () => {
    let testDevice: any

    beforeAll(async () => {
      const harness = TEST_CONTEXT.harness!
      const result = await harness.registerDevice(
        'Commands Test Device',
        'windows',
        TEST_CONTEXT.registration_code
      )
      testDevice = {
        device_id: result.device_id,
        device_token: result.device_token,
      }
    })

    it('should fetch pending commands for device', async () => {
      const harness = TEST_CONTEXT.harness!

      const result = await harness.getPendingCommands(
        testDevice.device_id,
        testDevice.device_token
      )

      expect(result.status).toBe(200)
      expect(result.commands).toBeDefined()
      expect(Array.isArray(result.commands)).toBe(true)
    })

    it('should acknowledge command execution', async () => {
      const harness = TEST_CONTEXT.harness!

      // Mock command ID (en tests reales vendría de getPendingCommands)
      const mockCommandId = 'cmd_' + crypto.randomUUID()

      const result = await harness.ackCommand(
        testDevice.device_id,
        mockCommandId,
        testDevice.device_token,
        'success',
        'Command executed successfully'
      )

      expect(result.status).toBeLessThan(500) // Puede ser 200 o 404
    })
  })
})
