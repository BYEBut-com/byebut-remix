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
