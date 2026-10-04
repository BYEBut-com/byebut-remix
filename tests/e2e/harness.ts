/**
 * ByeBut E2E Testing Harness
 *
 * Orquestador centralizado para tests end-to-end que integra:
 *   1. Device Agent (Python) — Registro + heartbeat periódico
 *   2. Backend Express — Endpoints de dispositivos
 *   3. Landing Next.js — UI de padres (si aplica)
 *
 * El harness proporciona:
 *   - Setup/teardown de servidor backend
 *   - Client HTTP para llamadas al backend
 *   - Utilities para invocar device agent
 *   - Gestión de estado compartido (devices creados, tokens, etc.)
 *
 * Uso:
 *   import { E2EHarness } from './harness'
 *
 *   describe('E2E: Device Registration', () => {
 *     const harness = new E2EHarness()
 *
 *     beforeAll(async () => {
 *       await harness.setup()
 *     })
 *
 *     afterAll(async () => {
 *       await harness.teardown()
 *     })
 *
 *     it('registers device successfully', async () => {
 *       const result = await harness.deviceAgent.register(...)
 *       expect(result.status).toBe(201)
 *     })
 *   })
 */

import axios, { AxiosInstance } from 'axios'
import { spawn, ChildProcess } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import * as crypto from 'crypto'
import jwt from 'jsonwebtoken'
import { logger } from '../../server/services/logger.js'
import type { LogContext } from '../../server/services/logger.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ============================================================================
// TYPES
// ============================================================================

interface DeviceRegistrationPayload {
  device_name: string
  platform: 'windows' | 'mac' | 'android' | 'ios'
  parent_user_id: string
  public_key?: string
}

interface HeartbeatPayload {
  device_id: string
  timestamp: string
  nonce: string
  device_signature: string
  telemetry: {
    cpu_usage: number
    memory_usage: number
    active_apps: string[]
  }
}

interface E2ETestContext {
  backend_url: string
  backend_port: number
  backend_process?: ChildProcess
  created_devices: Array<{
    device_id: string
    device_uuid: string
    device_token: string
    platform: string
  }>
  device_agent_processes: Map<string, ChildProcess>
}

// ============================================================================
// E2E HARNESS - MAIN CLASS
// ============================================================================

export class E2EHarness {
  private context: E2ETestContext
  private httpClient: AxiosInstance
  private logContext: LogContext

  constructor(backendPort: number = 3001) {
    this.context = {
      backend_url: `http://localhost:${backendPort}`,
      backend_port: backendPort,
      created_devices: [],
      device_agent_processes: new Map(),
    }

    this.httpClient = axios.create({
      baseURL: this.context.backend_url,
      timeout: 10000,
      validateStatus: () => true, // No throw on any status
    })

    this.logContext = {
      operation: 'E2E_HARNESS',
      session_id: this.generateSessionId(),
      timestamp: new Date().toISOString(),
    }
  }

  // ========================================================================
  // LIFECYCLE METHODS
  // ========================================================================

  /**
   * Inicializa el harness: inicia servidor backend si es necesario
   */
  async setup(): Promise<void> {
    logger.info('Setting up E2E harness...', this.logContext)

    try {
      // Verificar que backend está corriendo
      await this.waitForBackend(5000)
      logger.info('Backend is running', this.logContext)
    } catch (err) {
      logger.error('Backend not available, attempting to start...', this.logContext)
      // Nota: En CI/CD el backend debería estar corriendo ya
      // En desarrollo local, el usuario debe ejecutar `npm run dev:server` primero
      throw new Error(
        'Backend not available. Please run: npm run dev:server'
      )
    }
  }

  /**
   * Limpia recursos: mata procesos, limpia devices creados
   */
  async teardown(): Promise<void> {
    logger.info('Tearing down E2E harness...', this.logContext)

    // Mata todos los procesos de device agent
    for (const [deviceId, process] of this.context.device_agent_processes.entries()) {
      if (process && !process.killed) {
        logger.info(`Killing device agent for ${deviceId}`, this.logContext)
        process.kill('SIGTERM')
      }
    }

    // Limpia devices creados en la BD (si aplica)
    for (const device of this.context.created_devices) {
      try {
        await this.deleteDevice(device.device_uuid)
        logger.info(`Cleaned up device ${device.device_id}`, this.logContext)
      } catch (err) {
        logger.warn(`Failed to clean up device ${device.device_id}`, this.logContext)
      }
    }

    logger.info('E2E harness teardown complete', this.logContext)
  }

  // ========================================================================
  // DEVICE REGISTRATION (Device Agent API)
  // ========================================================================

  /**
   * Simula registro de un dispositivo vía Python device agent
   */
  async registerDevice(
    deviceName: string,
    platform: 'windows' | 'mac' | 'android' | 'ios',
    registrationCode: string
  ): Promise<{
    status: number
    device_id?: string
    device_uuid?: string
    device_token?: string
    error?: string
  }> {
    logger.info(
      `Registering device: ${deviceName} (${platform})`,
      this.logContext
    )

    try {
      const payload: DeviceRegistrationPayload = {
        device_name: deviceName,
        platform,
        parent_user_id: 'test-parent-user-id', // Fixture for E2E tests
      }

      const response = await this.httpClient.post(
        '/api/child-devices/register',
        payload
      )

      if (response.status === 201) {
        const device = {
          device_id: response.data.device_id,
          device_uuid: response.data.device_uuid,
          device_token: response.data.device_token,
          platform,
        }
        this.context.created_devices.push(device)

        logger.info(
          `Device registered successfully: ${device.device_id}`,
          this.logContext
        )

        return {
          status: response.status,
          device_id: device.device_id,
          device_uuid: device.device_uuid,
          device_token: device.device_token,
        }
      }

      return {
        status: response.status,
        error: response.data?.message || 'Unknown error',
      }
    } catch (err) {
      logger.error(
        `Device registration failed: ${String(err)}`,
        this.logContext
      )
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // DEVICE HEARTBEAT (Device Agent API)
  // ========================================================================

  /**
   * Envía un heartbeat desde el dispositivo al backend
   *
   * Requiere:
   *   - device_id: identificador del dispositivo
   *   - device_token: JWT emitido durante el registro
   *   - timestamp: ISO 8601 del momento del heartbeat
   *   - nonce: valor único de 64 hex chars
   *   - device_signature: Ed25519 signature del payload canónico
   */
  async sendHeartbeat(
    deviceId: string,
    deviceToken: string,
    timestamp: string,
    nonce: string,
    signature: string,
    telemetry?: {
      cpu_usage: number
      memory_usage: number
      active_apps: string[]
    }
  ): Promise<{
    status: number
    new_unlock_token?: string
    heartbeat_id?: string
    error?: string
  }> {
    logger.info(`Sending heartbeat for device: ${deviceId}`, this.logContext)

    try {
      const payload: HeartbeatPayload = {
        device_id: deviceId,
        timestamp,
        nonce,
        device_signature: signature,
        telemetry: telemetry || {
          cpu_usage: Math.random() * 100,
          memory_usage: Math.random() * 100,
          active_apps: [],
        },
      }

      const response = await this.httpClient.post(
        `/api/child-devices/${deviceId}/heartbeat`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${deviceToken}`,
          },
        }
      )

      if (response.status === 200) {
        logger.info(
          `Heartbeat sent successfully for ${deviceId}`,
          this.logContext
        )
        return {
          status: response.status,
          new_unlock_token: response.data?.new_unlock_token,
          heartbeat_id: response.data?.heartbeat_id,
        }
      }

      return {
        status: response.status,
        error: response.data?.message || 'Unknown error',
      }
    } catch (err) {
      logger.error(`Heartbeat failed: ${String(err)}`, this.logContext)
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // DEVICE COMMANDS (Backend → Device)
  // ========================================================================

  /**
   * Obtiene comandos pendientes para un dispositivo
   */
  async getPendingCommands(
    deviceId: string,
    deviceToken: string
  ): Promise<{
    status: number
    commands?: any[]
    error?: string
  }> {
    try {
      const response = await this.httpClient.get(
        `/api/child-devices/${deviceId}/commands`,
        {
          headers: {
            Authorization: `Bearer ${deviceToken}`,
          },
        }
      )

      return {
        status: response.status,
        commands: response.data?.commands,
      }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  /**
   * Reconoce la ejecución de un comando
   */
  async ackCommand(
    deviceId: string,
    commandId: string,
    deviceToken: string,
    status: 'success' | 'failed',
    message?: string
  ): Promise<{
    status: number
    error?: string
  }> {
    try {
      const response = await this.httpClient.post(
        `/api/child-devices/${deviceId}/commands/${commandId}/ack`,
        {
          status,
          message,
        },
        {
          headers: {
            Authorization: `Bearer ${deviceToken}`,
          },
        }
      )

      return { status: response.status }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // DEVICE LIST & GET (Backend → Parent API)
  // ========================================================================

  /**
   * Lista todos los dispositivos del usuario autenticado (requiere token padre)
   */
  async listDevices(parentToken: string): Promise<{
    status: number
    devices?: any[]
    error?: string
  }> {
    try {
      const response = await this.httpClient.get('/api/child-devices/list', {
        headers: {
          Authorization: `Bearer ${parentToken}`,
        },
      })

      return {
        status: response.status,
        devices: response.data?.devices,
      }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  /**
   * Obtiene detalles de un dispositivo específico
   */
  async getDevice(deviceId: string, parentToken: string): Promise<{
    status: number
    device?: any
    error?: string
  }> {
    try {
      const response = await this.httpClient.get(
        `/api/child-devices/${deviceId}`,
        {
          headers: {
            Authorization: `Bearer ${parentToken}`,
          },
        }
      )

      return {
        status: response.status,
        device: response.data?.device,
      }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // DEVICE PAUSING / RESUMING
  // ========================================================================

  /**
   * Pausa el dispositivo (requiere autenticación de padre)
   */
  async pauseDevice(
    deviceId: string,
    parentToken: string,
    reason?: string
  ): Promise<{
    status: number
    error?: string
  }> {
    try {
      const response = await this.httpClient.post(
        `/api/child-devices/${deviceId}/pause`,
        { reason },
        {
          headers: {
            Authorization: `Bearer ${parentToken}`,
          },
        }
      )

      return { status: response.status }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  /**
   * Reanuda el dispositivo (requiere autenticación de padre)
   */
  async resumeDevice(deviceId: string, parentToken: string): Promise<{
    status: number
    error?: string
  }> {
    try {
      const response = await this.httpClient.post(
        `/api/child-devices/${deviceId}/resume`,
        {},
        {
          headers: {
            Authorization: `Bearer ${parentToken}`,
          },
        }
      )

      return { status: response.status }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // DEVICE DELETION
  // ========================================================================

  /**
   * Elimina un dispositivo (requiere autenticación de padre)
   */
  async deleteDevice(
    deviceId: string,
    parentToken?: string
  ): Promise<{
    status: number
    error?: string
  }> {
    try {
      const headers: any = {}
      if (parentToken) {
        headers.Authorization = `Bearer ${parentToken}`
      }

      const response = await this.httpClient.delete(
        `/api/child-devices/${deviceId}`,
        { headers }
      )

      // Elimina del contexto si existe
      this.context.created_devices = this.context.created_devices.filter(
        (d) => d.device_uuid !== deviceId
      )

      return { status: response.status }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // ENFORCEMENT RULES
  // ========================================================================

  /**
   * Obtiene las reglas de enforcement para un dispositivo
   */
  async getEnforcementRules(deviceId: string, deviceToken: string): Promise<{
    status: number
    rules?: any[]
    error?: string
  }> {
    try {
      const response = await this.httpClient.get('/api/enforcement/rules', {
        headers: {
          Authorization: `Bearer ${deviceToken}`,
        },
        params: { device_id: deviceId },
      })

      return {
        status: response.status,
        rules: response.data?.rules,
      }
    } catch (err) {
      return {
        status: 500,
        error: String(err),
      }
    }
  }

  // ========================================================================
  // HEARTBEAT-SPECIFIC METHODS (Task 3 additions)
  // ========================================================================

  /**
   * Generate a valid Device JWT signed with DEVICE_JWT_SECRET.
   * Tokens use the same issuer/audience as the real server (byebut-api / device-agent).
   */
  async generateDeviceJWT(
    userId: string,
    deviceId: string,
    deviceUuid?: string,
    secret?: string
  ): Promise<string> {
    const s = secret || process.env.DEVICE_JWT_SECRET || 'test-secret';
    return jwt.sign(
      {
        device_id: deviceId,
        user_id: userId,
        device_uuid: deviceUuid || crypto.randomUUID(),
      },
      s,
      {
        algorithm: 'HS256',
        expiresIn: '24h',
        issuer: 'byebut-api',
        audience: 'device-agent',
      }
    ) as string;
  }

  /**
   * Query the device status from the backend.
   * Uses GET /api/child-devices/:device_id with a service-role token.
   * Returns { status, last_heartbeat } on success.
   */
  async checkDeviceStatus(deviceId: string): Promise<{
    status: string;
    last_heartbeat: string | null;
    updated_at?: string | null;
  }> {
    try {
      const response = await this.httpClient.get(
        `/api/child-devices/${deviceId}`,
        {
          headers: {
            Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`,
          },
          timeout: 5_000,
        }
      );
      const device = response.data?.device;
      return {
        status: device?.status ?? 'unknown',
        last_heartbeat: device?.last_heartbeat ?? null,
        updated_at: device?.updated_at ?? null,
      };
    } catch {
      return { status: 'unknown', last_heartbeat: null };
    }
  }

  /**
   * Simulate a device going offline.
   *
   * The offline status is set by a background job that detects devices with
   * last_heartbeat older than OFFLINE_THRESHOLD_SECONDS. Since that job is
   * external to the HTTP layer, this method:
   *   - For secondsInactive <= 5: waits in real time (suitable for quick tests)
   *   - For secondsInactive > 5: logs a limitation warning (cannot fake long timeouts
   *     without triggering the background job directly)
   */
  async simulateOfflineTimeout(deviceId: string, secondsInactive: number): Promise<void> {
    if (secondsInactive > 5) {
      logger.warn(
        `[E2EHarness] simulateOfflineTimeout: ${secondsInactive}s requires background ` +
        'job to mark device offline. This cannot be simulated via HTTP alone. ' +
        'Test will verify last_heartbeat update instead.',
        this.logContext
      );
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, secondsInactive * 1_000));
  }

  /**
   * Get DRP health status from the Rust sidecar.
   * Returns { status: 'unavailable' } if the sidecar is not reachable.
   */
  async getDRPHealthStatus(): Promise<{
    status: string;
    heartbeat_failures?: any[];
    critical_devices?: any[];
  }> {
    try {
      const response = await this.httpClient.get('/api/v1/drp/status', {
        timeout: 3_000,
      });
      return response.data as { status: string; heartbeat_failures?: any[]; critical_devices?: any[] };
    } catch {
      return { status: 'unavailable' };
    }
  }

  /**
   * Send N concurrent heartbeats for a device and return success/failure counts.
   * Each heartbeat uses a unique timestamp and nonce to avoid replay rejection.
   *
   * @param deviceId - Target device ID
   * @param deviceToken - Valid device JWT
   * @param count - Number of concurrent requests
   * @param publicKeyHex - 32-byte Ed25519 public key in hex (stored in device metadata)
   * @param privateKeyDer - DER-encoded Ed25519 private key for signing
   */
  async sendConcurrentHeartbeats(
    deviceId: string,
    deviceToken: string,
    count: number,
    publicKeyHex: string,
    privateKeyDer: Buffer
  ): Promise<{ success: number; failures: number; errors: string[] }> {
    const buildPayload = (index: number) => {
      const timestamp = Date.now() + index; // Ensure unique timestamps
      const nonce = crypto.randomBytes(32).toString('hex');
      const telemetry = { agent_version: '1.0.0', pending_commands: 0, status: 'active' };
      const telemetryJson = JSON.stringify({
        agent_version: telemetry.agent_version,
        pending_commands: telemetry.pending_commands,
        status: telemetry.status,
      });
      const telemetryHash = crypto.createHash('sha256').update(telemetryJson).digest('hex');
      const canonical = `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
      // Wrap DER buffer in KeyObject for Ed25519 signing
      const privateKeyObj = crypto.createPrivateKey({ key: privateKeyDer, format: 'der', type: 'pkcs8' });
      const signature = crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyObj).toString('hex');
      return { device_id: deviceId, timestamp, nonce, signature, telemetry };
    };

    const requests = Array.from({ length: count }, (_, i) =>
      this.httpClient
        .post(
          `/api/child-devices/${deviceId}/heartbeat`,
          buildPayload(i),
          { headers: { Authorization: `Bearer ${deviceToken}` } }
        )
        .then((r) => ({ status: r.status, error: null as string | null }))
        .catch((e) => ({ status: 0, error: String(e) }))
    );

    const results = await Promise.all(requests);
    return {
      success: results.filter((r) => r.status === 200).length,
      failures: results.filter((r) => r.status !== 200).length,
      errors: results
        .filter((r) => r.status !== 200)
        .map((r) => r.error || `HTTP ${r.status}`),
    };
  }

  // ========================================================================
  // HELPERS
  // ========================================================================

  /**
   * Espera a que el backend esté disponible
   */
  private async waitForBackend(timeoutMs: number): Promise<void> {
    const startTime = Date.now()

    while (Date.now() - startTime < timeoutMs) {
      try {
        await this.httpClient.get('/health')
        return
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
    }

    throw new Error('Backend health check timeout')
  }

  /**
   * Genera un ID único para la sesión
   */
  private generateSessionId(): string {
    return `e2e_${Date.now()}_${Math.random().toString(36).substring(7)}`
  }

  /**
   * Retorna el contexto actual (para debug/testing)
   */
  getContext(): Readonly<E2ETestContext> {
    return Object.freeze({ ...this.context })
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

export default E2EHarness
