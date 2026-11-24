/**
 * Verifiable Credentials Bridge - TypeScript/Node.js integration with Rust Sidecar
 *
 * Provides a clean interface to interact with the Rust VC engine.
 * All methods throw on failure — no fabricated fallback data.
 * Callers must handle errors and show appropriate UI states.
 *
 * Enhanced with Circuit Breaker Pattern for resilience
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// ============================================================================
// ERROR TYPES
// ============================================================================

export class VcUnavailableError extends Error {
  constructor(message = 'Verifiable Credentials service unavailable') {
    super(message);
    this.name = 'VcUnavailableError';
  }
}

export class VcTimeoutError extends Error {
  constructor(message = 'Verifiable Credentials service timeout') {
    super(message);
    this.name = 'VcTimeoutError';
  }
}

export class CircuitBreakerOpenError extends Error {
  constructor(message = 'Circuit breaker is OPEN - calls blocked temporarily') {
    super(message);
    this.name = 'CircuitBreakerOpenError';
  }
}

// ============================================================================
// CIRCUIT BREAKER IMPLEMENTATION
// ============================================================================

enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

interface CircuitBreakerConfig {
  failureThreshold: number;
  successThreshold: number;
  timeoutMs: number;
  halfOpenMaxCalls: number;
}

class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount: number = 0;
  private successCount: number = 0;
  private lastFailureTime: number = 0;
  private halfOpenCallCount: number = 0;

  constructor(private config: CircuitBreakerConfig) {}

  private reset(): void {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = 0;
    this.halfOpenCallCount = 0;
  }

  recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.config.failureThreshold) {
      this.state = CircuitState.OPEN;
      console.warn(`[VcCircuitBreaker] Circuit OPEN after ${this.failureCount} failures`);
    }
  }

  recordSuccess(): void {
    this.successCount++;

    if (this.state === CircuitState.HALF_OPEN) {
      if (this.successCount >= this.config.successThreshold) {
        this.reset();
        console.info(`[VcCircuitBreaker] Circuit CLOSED after ${this.successCount} successes`);
      }
    } else if (this.state === CircuitState.CLOSED) {
      this.failureCount = Math.max(0, this.failureCount - 1);
    }
  }

  canExecute(): boolean {
    if (this.state === CircuitState.CLOSED) {
      return true;
    }

    if (this.state === CircuitState.OPEN) {
      const now = Date.now();
      if (now - this.lastFailureTime > this.config.timeoutMs) {
        this.state = CircuitState.HALF_OPEN;
        this.halfOpenCallCount = 0;
        console.info('[VcCircuitBreaker] Circuit moved to HALF_OPEN');
        return true;
      }
      return false;
    }

    if (this.state === CircuitState.HALF_OPEN) {
      if (this.halfOpenCallCount < this.config.halfOpenMaxCalls) {
        this.halfOpenCallCount++;
        return true;
      }
      return false;
    }

    return false;
  }
}

// ============================================================================
// VERIFIABLE CREDENTIALS BRIDGE
// ============================================================================

export interface VcConfig {
  baseURL: string;
  timeout: number;
  circuitBreaker?: CircuitBreakerConfig;
}

const DEFAULT_CONFIG: VcConfig = {
  baseURL: process.env.RUST_SIDECAR_URL || 'http://localhost:8080',
  timeout: 10000,
  circuitBreaker: {
    failureThreshold: 5,
    successThreshold: 3,
    timeoutMs: 60000,
    halfOpenMaxCalls: 3,
  },
};

export class VcBridge {
  private axiosInstance: AxiosInstance;
  private circuitBreaker: CircuitBreaker;

  constructor(config: Partial<VcConfig> = {}) {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    this.axiosInstance = axios.create({
      baseURL: finalConfig.baseURL,
      timeout: finalConfig.timeout,
      headers: {
        'Content-Type': 'application/json',
        // El sidecar exige x-sidecar-key en todas las rutas no-health
        // cuando SIDECAR_API_KEY está configurada.
        ...(process.env.SIDECAR_API_KEY
          ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
          : {}),
      },
    });

    this.circuitBreaker = new CircuitBreaker(
      finalConfig.circuitBreaker || DEFAULT_CONFIG.circuitBreaker!
    );
  }

  private async executeWithCircuitBreaker<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.circuitBreaker.canExecute()) {
      throw new CircuitBreakerOpenError();
    }

    try {
      const result = await operation();
      this.circuitBreaker.recordSuccess();
      return result;
    } catch (error) {
      this.circuitBreaker.recordFailure();

      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.code === 'ECONNABORTED') {
          throw new VcTimeoutError();
        }
        if (!axiosError.response) {
          throw new VcUnavailableError();
        }
      }

      throw error;
    }
  }

  // ============================================================================
  // VERIFIABLE CREDENTIALS OPERATIONS
  // ============================================================================

  /**
   * Issue a new Verifiable Credential
   */
  async issueCredential(
    userId: string,
    organizationId: string | undefined,
    vcType: string,
    credentialSubject: any,
    expirationDays?: number
  ): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/api/vc/issue', {
        user_id: userId,
        organization_id: organizationId,
        vc_type: vcType,
        credential_subject: credentialSubject,
        expiration_days: expirationDays,
      });
      return response.data;
    });
  }

  /**
   * Verify a Verifiable Credential
   */
  async verifyCredential(verifiableCredential: any): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/api/vc/verify', {
        verifiable_credential: verifiableCredential,
      });
      return response.data;
    });
  }

  /**
   * Get a specific Verifiable Credential by ID
   */
  async getCredential(vcId: string): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.get(`/api/vc/${vcId}`);
      return response.data;
    });
  }

  /**
   * Revoke a Verifiable Credential
   */
  async revokeCredential(vcId: string, reason?: string): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/api/vc/revoke', {
        vc_id: vcId,
        reason: reason,
      });
      return response.data;
    });
  }

  /**
   * List all Verifiable Credentials for a user
   */
  async listUserCredentials(userId: string): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.get(`/api/vc/user/${userId}`);
      return response.data;
    });
  }

  /**
   * Get DID document
   */
  async getDidDocument(): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.get('/api/vc/did/document');
      return response.data;
    });
  }

  /**
   * Generate Carbon VC (integration with CO2 Tracker)
   */
  async generateCarbonVc(
    userId: string,
    organizationId: string | undefined,
    co2SavedKg: number,
    energySavedKwh: number,
    merkleRoot: string,
    certificateId: string
  ): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/api/vc/carbon', {
        user_id: userId,
        organization_id: organizationId,
        co2_saved_kg: co2SavedKg,
        energy_saved_kwh: energySavedKwh,
        merkle_root: merkleRoot,
        certificate_id: certificateId,
      });
      return response.data;
    });
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.get('/api/vc/health');
      return response.data;
    });
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let vcBridgeInstance: VcBridge | null = null;

export function getVcBridge(): VcBridge {
  if (!vcBridgeInstance) {
    vcBridgeInstance = new VcBridge();
  }
  return vcBridgeInstance;
}

export function createVcBridge(config: Partial<VcConfig>): VcBridge {
  return new VcBridge(config);
}
