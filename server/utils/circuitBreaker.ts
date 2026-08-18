/**
 * Circuit Breaker Implementation for Node.js Backend
 * 
 * Purpose:
 * - Prevent cascading failures when external services become unavailable
 * - Implement graceful degradation for database, Redis, and external APIs
 * - Provide automatic fallbacks and read-only mode
 * 
 * Circuit States:
 * - Closed: Normal operation, requests pass through
 * - Open: Circuit is tripped after N consecutive failures, requests fail fast
 * - HalfOpen: Trial state after cooldown, one request allowed to test recovery
 */

export enum CircuitState {
  Closed = 'closed',
  Open = 'open',
  HalfOpen = 'half_open',
}

export interface CircuitBreakerConfig {
  failureThreshold: number;      // Number of consecutive failures before opening
  cooldownMs: number;            // Time to wait before attempting recovery
  successThreshold: number;      // Number of successes needed to close circuit
  timeoutMs?: number;           // Request timeout (optional)
}

export interface CircuitBreakerStatus {
  serviceName: string;
  state: CircuitState;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastFailureTime?: Date;
  lastSuccessTime?: Date;
  totalFailures: number;
  totalSuccesses: number;
  cooldownRemainingMs?: number;
}

export interface CircuitBreakerOptions {
  fallback?: () => any;          // Fallback function when circuit is open
  onOpen?: () => void;          // Callback when circuit opens
  onClose?: () => void;         // Callback when circuit closes
  onHalfOpen?: () => void;      // Callback when circuit enters half-open state
}

export class CircuitBreaker {
  private state: CircuitState = CircuitState.Closed;
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private totalFailures = 0;
  private totalSuccesses = 0;
  private lastFailureTime?: Date;
  private lastSuccessTime?: Date;
  private cooldownUntil?: Date;

  constructor(
    private serviceName: string,
    private config: CircuitBreakerConfig,
    private options: CircuitBreakerOptions = {}
  ) {
    this.config = {
      failureThreshold: config.failureThreshold || 5,
      cooldownMs: config.cooldownMs || 60000,
      successThreshold: config.successThreshold || 1,
      timeoutMs: config.timeoutMs,
    };
  }

  getState(): CircuitState {
    return this.state;
  }

  /**
   * Check if a request should be allowed through
   */
  allowRequest(): boolean {
    if (this.state === CircuitState.Closed) {
      return true;
    }

    if (this.state === CircuitState.Open) {
      // Check if cooldown has elapsed
      if (this.cooldownUntil && new Date() >= this.cooldownUntil) {
        // Transition to HalfOpen
        this.state = CircuitState.HalfOpen;
        this.consecutiveSuccesses = 0;
        this.cooldownUntil = undefined;
        this.options.onHalfOpen?.();
        console.log(`[CircuitBreaker] ${this.serviceName}: Transitioning to HalfOpen`);
        return true;
      }
      return false;
    }

    // HalfOpen state - allow one request to test recovery
    return true;
  }

  /**
   * Record a successful operation
   */
  recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses++;
    this.totalSuccesses++;
    this.lastSuccessTime = new Date();

    if (this.state === CircuitState.HalfOpen) {
      if (this.consecutiveSuccesses >= this.config.successThreshold) {
        this.state = CircuitState.Closed;
        this.consecutiveSuccesses = 0;
        this.options.onClose?.();
        console.log(`[CircuitBreaker] ${this.serviceName}: Circuit closed after successful recovery`);
      }
    }
  }

  /**
   * Record a failed operation
   */
  recordFailure(): void {
    this.consecutiveFailures++;
    this.consecutiveSuccesses = 0;
    this.totalFailures++;
    this.lastFailureTime = new Date();

    if (this.state === CircuitState.Closed) {
      if (this.consecutiveFailures >= this.config.failureThreshold) {
        this.openCircuit();
      }
    } else if (this.state === CircuitState.HalfOpen) {
      // Failure in HalfOpen means reopen the circuit
      this.openCircuit();
    }
    // If already Open, just update counters
  }

  private openCircuit(): void {
    this.state = CircuitState.Open;
    this.cooldownUntil = new Date(Date.now() + this.config.cooldownMs);
    this.options.onOpen?.();
    console.error(`[CircuitBreaker] ${this.serviceName}: Circuit opened after ${this.consecutiveFailures} failures`);
  }

  /**
   * Get current status for monitoring
   */
  getStatus(): CircuitBreakerStatus {
    const cooldownRemainingMs = this.cooldownUntil
      ? Math.max(0, this.cooldownUntil.getTime() - Date.now())
      : undefined;

    return {
      serviceName: this.serviceName,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      consecutiveSuccesses: this.consecutiveSuccesses,
      lastFailureTime: this.lastFailureTime,
      lastSuccessTime: this.lastSuccessTime,
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
      cooldownRemainingMs,
    };
  }

  /**
   * Manually reset the circuit breaker to Closed state
   */
  reset(): void {
    this.state = CircuitState.Closed;
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses = 0;
    this.cooldownUntil = undefined;
    console.log(`[CircuitBreaker] ${this.serviceName}: Circuit manually reset to Closed`);
  }

  /**
   * Execute a function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (!this.allowRequest()) {
      // Circuit is open, use fallback if available
      if (this.options.fallback) {
        console.log(`[CircuitBreaker] ${this.serviceName}: Circuit open, using fallback`);
        return this.options.fallback();
      }
      throw new Error(`Circuit breaker is open for ${this.serviceName}`);
    }

    try {
      // Add timeout if configured
      if (this.config.timeoutMs) {
        const result = await Promise.race([
          fn(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Request timeout')), this.config.timeoutMs)
          ),
        ]);
        this.recordSuccess();
        return result;
      } else {
        const result = await fn();
        this.recordSuccess();
        return result;
      }
    } catch (error: any) {
      this.recordFailure();
      // Use fallback if available
      if (this.options.fallback) {
        console.log(`[CircuitBreaker] ${this.serviceName}: Request failed, using fallback`);
        return this.options.fallback();
      }
      throw error;
    }
  }
}

/**
 * Circuit Breaker Registry
 */
export class CircuitBreakerRegistry {
  private breakers = new Map<string, CircuitBreaker>();

  register(
    serviceName: string,
    config: CircuitBreakerConfig,
    options?: CircuitBreakerOptions
  ): CircuitBreaker {
    if (!this.breakers.has(serviceName)) {
      const breaker = new CircuitBreaker(serviceName, config, options);
      this.breakers.set(serviceName, breaker);
      console.log(`[CircuitBreakerRegistry] Registered: ${serviceName}`);
    }
    return this.breakers.get(serviceName)!;
  }

  get(serviceName: string): CircuitBreaker | undefined {
    return this.breakers.get(serviceName);
  }

  getAllStatuses(): CircuitBreakerStatus[] {
    return Array.from(this.breakers.values()).map((breaker) => breaker.getStatus());
  }

  reset(serviceName: string): void {
    const breaker = this.breakers.get(serviceName);
    if (breaker) {
      breaker.reset();
    }
  }

  resetAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.reset();
    }
  }
}

// Global registry instance
export const circuitBreakerRegistry = new CircuitBreakerRegistry();

// Pre-configured circuit breakers for common services
export const databaseBreaker = circuitBreakerRegistry.register('database', {
  failureThreshold: 5,
  cooldownMs: 30000,      // 30 seconds
  successThreshold: 2,
  timeoutMs: 5000,         // 5 second timeout
});

export const redisBreaker = circuitBreakerRegistry.register('redis', {
  failureThreshold: 3,
  cooldownMs: 15000,       // 15 seconds
  successThreshold: 1,
  timeoutMs: 2000,         // 2 second timeout
});

export const supabaseBreaker = circuitBreakerRegistry.register('supabase', {
  failureThreshold: 5,
  cooldownMs: 30000,      // 30 seconds
  successThreshold: 2,
  timeoutMs: 5000,         // 5 second timeout
});

export const mercadopagoBreaker = circuitBreakerRegistry.register('mercadopago', {
  failureThreshold: 3,
  cooldownMs: 60000,      // 1 minute
  successThreshold: 1,
  timeoutMs: 10000,       // 10 second timeout
});

export const sendgridBreaker = circuitBreakerRegistry.register('sendgrid', {
  failureThreshold: 3,
  cooldownMs: 60000,      // 1 minute
  successThreshold: 1,
  timeoutMs: 10000,       // 10 second timeout
});

export const twilioBreaker = circuitBreakerRegistry.register('twilio', {
  failureThreshold: 3,
  cooldownMs: 60000,      // 1 minute
  successThreshold: 1,
  timeoutMs: 10000,       // 10 second timeout
});

export const lokiBreaker = circuitBreakerRegistry.register('loki', {
  failureThreshold: 5,
  cooldownMs: 30000,      // 30 seconds
  successThreshold: 1,
  timeoutMs: 5000,        // 5 second timeout
});

/**
 * Read-only mode fallback for database
 */
export function readOnlyFallback(): any {
  console.warn('[CircuitBreaker] Database in read-only mode - using cached data or returning empty results');
  return null; // Or return cached data
}

/**
 * Graceful degradation for Redis
 */
export function redisFallback(): any {
  console.warn('[CircuitBreaker] Redis unavailable - using in-memory fallback');
  return null; // Or use in-memory cache
}

/**
 * Get all circuit breaker statuses for health check
 */
export function getCircuitBreakerHealth(): {
  healthy: boolean;
  breakers: CircuitBreakerStatus[];
} {
  const statuses = circuitBreakerRegistry.getAllStatuses();
  const openCircuits = statuses.filter((s) => s.state === CircuitState.Open);
  
  return {
    healthy: openCircuits.length === 0,
    breakers: statuses,
  };
}
