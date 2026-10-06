/**
 * WebAuthn Bridge - TypeScript/Node.js integration with Rust Sidecar
 *
 * Provides a clean interface to interact with the Rust WebAuthn engine.
 * All methods throw on failure — no fabricated fallback data.
 * Callers must handle errors and show appropriate UI states.
 *
 * Enhanced with Circuit Breaker Pattern for resilience
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// ============================================================================
// ERROR TYPES
// ============================================================================

export class WebAuthnUnavailableError extends Error {
  constructor(message = 'WebAuthn service unavailable') {
    super(message);
    this.name = 'WebAuthnUnavailableError';
  }
}

export class WebAuthnTimeoutError extends Error {
  constructor(message = 'WebAuthn service timeout') {
    super(message);
    this.name = 'WebAuthnTimeoutError';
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
      console.warn(`[WebAuthnCircuitBreaker] Circuit OPEN after ${this.failureCount} failures`);
    }
  }

  recordSuccess(): void {
    this.successCount++;

    if (this.state === CircuitState.HALF_OPEN) {
      if (this.successCount >= this.config.successThreshold) {
        this.reset();
        console.info(
          `[WebAuthnCircuitBreaker] Circuit CLOSED after ${this.successCount} successes`
        );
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
        console.info('[WebAuthnCircuitBreaker] Circuit moved to HALF_OPEN');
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
// WEB AUTHN BRIDGE
// ============================================================================

export interface WebAuthnConfig {
  baseURL: string;
  timeout: number;
  circuitBreaker?: CircuitBreakerConfig;
}

const DEFAULT_CONFIG: WebAuthnConfig = {
  baseURL: process.env.RUST_SIDECAR_URL || 'http://localhost:8080',
  timeout: 10000,
  circuitBreaker: {
    failureThreshold: 5,
    successThreshold: 3,
    timeoutMs: 60000,
    halfOpenMaxCalls: 3,
  },
};

export class WebAuthnBridge {
  private axiosInstance: AxiosInstance;
  private circuitBreaker: CircuitBreaker;

  constructor(config: Partial<WebAuthnConfig> = {}) {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };

    this.axiosInstance = axios.create({
      baseURL: finalConfig.baseURL,
      timeout: finalConfig.timeout,
      headers: {
        'Content-Type': 'application/json',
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
          throw new WebAuthnTimeoutError();
        }
        if (!axiosError.response) {
          throw new WebAuthnUnavailableError();
        }
      }

      throw error;
    }
  }

  // ============================================================================
  // WEB AUTHN OPERATIONS
  // ============================================================================

  /**
   * Start WebAuthn registration process
   */
  async startRegistration(
    userId: string,
    userDisplayName: string,
    deviceName?: string
  ): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/webauthn/register/start', {
        user_id: userId,
        user_display_name: userDisplayName,
        device_name: deviceName,
      });
      return response.data;
    });
  }

  /**
   * Complete WebAuthn registration process
   */
  async finishRegistration(
    userId: string,
    credentialId: string,
    attestationObject: string,
    clientDataJson: string,
    deviceName?: string
  ): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/webauthn/register/finish', {
        user_id: userId,
        credential_id: credentialId,
        attestation_object: attestationObject,
        client_data_json: clientDataJson,
        device_name: deviceName,
      });
      return response.data;
    });
  }

  /**
   * Start WebAuthn authentication process
   */
  async startAuthentication(userId: string): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/webauthn/authenticate/start', {
        user_id: userId,
      });
      return response.data;
    });
  }

  /**
   * Complete WebAuthn authentication process
   */
  async finishAuthentication(
    userId: string,
    credentialId: string,
    authenticatorData: string,
    clientDataJson: string,
    signature: string,
    userHandle?: string
  ): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.post('/webauthn/authenticate/finish', {
        user_id: userId,
        credential_id: credentialId,
        authenticator_data: authenticatorData,
        client_data_json: clientDataJson,
        signature: signature,
        user_handle: userHandle,
      });
      return response.data;
    });
  }

  /**
   * List user's passkeys
   */
  async listCredentials(userId: string): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.get(`/webauthn/credentials/${userId}`);
      return response.data;
    });
  }

  /**
   * Delete a passkey
   */
  async deleteCredential(userId: string, credentialId: string): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.delete(
        `/webauthn/credentials/${userId}/${credentialId}`
      );
      return response.data;
    });
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<any> {
    return this.executeWithCircuitBreaker(async () => {
      const response = await this.axiosInstance.get('/webauthn/health');
      return response.data;
    });
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let webAuthnBridgeInstance: WebAuthnBridge | null = null;

export function getWebAuthnBridge(): WebAuthnBridge {
  if (!webAuthnBridgeInstance) {
    webAuthnBridgeInstance = new WebAuthnBridge();
  }
  return webAuthnBridgeInstance;
}

export function createWebAuthnBridge(config: Partial<WebAuthnConfig>): WebAuthnBridge {
  return new WebAuthnBridge(config);
}
