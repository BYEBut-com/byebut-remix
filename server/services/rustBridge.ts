/**
 * Rust Sidecar Bridge - TypeScript/Node.js integration
 *
 * Provides a clean interface to interact with the Rust sidecar.
 * All methods throw on failure — no fabricated fallback data.
 * Callers must handle errors and show appropriate UI states.
 *
 * Enhanced with Circuit Breaker Pattern for resilience
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import { Readable } from 'stream';
import { logger } from './logger.js';
import { powerEnsure, powerServiceForUrl } from './powerGovernor.js';
import { getCorrelationId } from './requestContext.js';
import { sidecarSignatureHeaders } from './sidecarAuth.js';
import { randomInt, randomUUID } from 'crypto';

// Constants
const DEFAULT_SIDECAR_URL = 'http://127.0.0.1:8080';
const DEFAULT_TIMEOUT = 30000;
const LONG_OPERATION_TIMEOUT = 120000; // 2 minutos para operaciones pesadas
const CIRCUIT_BREAKER_THRESHOLD = 5;
const CIRCUIT_BREAKER_TIMEOUT = 60000;
const CIRCUIT_BREAKER_HALF_OPEN_TIMEOUT = 30000;

function resolveSidecarUrl(value: string): string {
  if (process.env.NODE_ENV === 'production') return value;

  const url = new URL(value);
  if (url.hostname === 'localhost') {
    url.hostname = '127.0.0.1';
  }
  return url.toString();
}

const RUST_AUTOMATION_FUNCTIONS = {
  get_automation_metrics: { method: 'GET', path: '/api/v1/automation/metrics' },
  get_current_thresholds: { method: 'GET', path: '/api/v1/automation/thresholds' },
  optimize_thresholds: { method: 'POST', path: '/api/v1/automation/optimize' },
  get_healing_history: { method: 'GET', path: '/api/v1/automation/healing/history' },
  get_healing_statistics: { method: 'GET', path: '/api/v1/automation/healing/history' },
  get_lessons_learned: {
    method: 'GET',
    path: '/api/v1/automation/lessons',
    failureTypeQuery: true,
  },
  get_all_lessons: { method: 'GET', path: '/api/v1/automation/lessons' },
  get_console_alerts: { method: 'GET', path: '/api/v1/automation/alerts' },
} as const;

// ============================================================================
// ERROR TYPES
// ============================================================================

export class SidecarUnavailableError extends Error {
  constructor(message = 'Rust sidecar unavailable') {
    super(message);
    this.name = 'SidecarUnavailableError';
  }
}

export class SidecarDegradedError extends Error {
  constructor(message = 'Rust sidecar degraded - partial service available') {
    super(message);
    this.name = 'SidecarDegradedError';
  }
}

export class SidecarTimeoutError extends Error {
  constructor(message = 'Rust sidecar timeout') {
    super(message);
    this.name = 'SidecarTimeoutError';
  }
}

export class CircuitBreakerOpenError extends Error {
  constructor(message = 'Circuit breaker is OPEN - calls blocked temporarily') {
    super(message);
    this.name = 'CircuitBreakerOpenError';
  }
}

// ============================================================================
// EXPONENTIAL BACKOFF WITH JITTER
// ============================================================================

/**
 * Retry with exponential backoff and jitter to avoid thundering herd
 *
 * @param fn - Async function to retry
 * @param maxRetries - Maximum number of retry attempts (default: 3)
 * @param baseDelay - Base delay in milliseconds (default: 1000ms)
 * @param maxDelay - Maximum delay in milliseconds (default: 30000ms)
 *
 * Formula: delay = min(baseDelay * 2^attempt + random_jitter, maxDelay)
 */
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  baseDelay = 1000,
  maxDelay = 30000
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Don't retry on the last attempt
      if (attempt === maxRetries) {
        break;
      }

      // Calculate exponential backoff with jitter
      const exponentialDelay = baseDelay * Math.pow(2, attempt);
      // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
      const jitter = Math.random() * 100; // 0-100ms jitter
      const delay = Math.min(exponentialDelay + jitter, maxDelay);

      console.warn(
        `[RustBridge] Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms delay`,
        { error: lastError.message }
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError || new Error('Max retries exceeded');
}

// ============================================================================
// CIRCUIT BREAKER IMPLEMENTATION
// ============================================================================

enum CircuitState {
  CLOSED = 'CLOSED', // Normal operation
  OPEN = 'OPEN', // Blocking calls due to failures
  HALF_OPEN = 'HALF_OPEN', // Testing if service has recovered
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
      console.warn(`[CircuitBreaker] Circuit OPEN after ${this.failureCount} failures`);
    }
  }

  recordSuccess(): void {
    this.successCount++;

    if (this.state === CircuitState.HALF_OPEN) {
      if (this.successCount >= this.config.successThreshold) {
        this.reset();
        console.info(`[CircuitBreaker] Circuit CLOSED after ${this.successCount} successes`);
      }
    } else if (this.state === CircuitState.CLOSED) {
      this.failureCount = Math.max(0, this.failureCount - 1);
    }
  }

  allowRequest(): boolean {
    const now = Date.now();

    switch (this.state) {
      case CircuitState.CLOSED:
        return true;

      case CircuitState.OPEN:
        // Check if timeout has elapsed
        if (now - this.lastFailureTime > this.config.timeoutMs) {
          this.state = CircuitState.HALF_OPEN;
          this.halfOpenCallCount = 0;
          console.info('[CircuitBreaker] Circuit moved to HALF_OPEN for testing');
          return true;
        }
        return false;

      case CircuitState.HALF_OPEN:
        if (this.halfOpenCallCount >= this.config.halfOpenMaxCalls) {
          this.state = CircuitState.OPEN;
          this.lastFailureTime = now;
          console.warn('[CircuitBreaker] Circuit returned to OPEN after too many half-open calls');
          return false;
        }
        this.halfOpenCallCount++;
        return true;

      default:
        return true;
    }
  }

  getState(): CircuitState {
    return this.state;
  }

  getMetrics(): {
    state: CircuitState;
    failureCount: number;
    successCount: number;
    lastFailureTime: number;
  } {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime,
    };
  }
}

// ============================================================================
// TYPES (sync with Rust)
// ============================================================================

interface Co2CalculationParams {
  screen_time_hours: number;
  device_type: 'smartphone' | 'tablet' | 'laptop' | 'desktop' | 'smart_tv' | 'server';
  energy_efficiency: number;
  carbon_intensity: number;
}

interface Co2Savings {
  avoided_kg: number;
  avoided_tons: number;
  equivalent_trees_planted: number;
  equivalent_car_km: number;
  calculation_method: string;
}

interface RelaySessionResponse {
  session_id: string;
}

interface RelaySessionStats {
  session_id: string;
  created_at: string;
  device_count: number;
  messages_relayed: number;
  bytes_transferred?: number;
}

interface HealthCheckResponse {
  status: string;
  service?: string;
  version?: string;
}

interface AgentCommandRequest {
  command_type: string;
  parameters?: Record<string, unknown>;
  context?: Record<string, unknown>;
  approval_granted: boolean;
}

interface AgentInsightRequest {
  insight_type: string;
  context?: Record<string, unknown>;
  urgency?: string;
}

interface AgentCommandResponse {
  success: boolean;
  result?: unknown;
  confidence: number;
  reasoning?: string;
  auto_executed: boolean;
  error?: string;
}

interface AgentStatusResponse {
  agent_active: boolean;
  status: 'connected' | 'degraded' | 'disconnected';
  health_only: true;
  health_status: string;
  service?: string;
  engines_active?: string[];
  recent_commands?: number;
  total_insights?: number;
  uptime_seconds?: number;
  version: string;
}

export interface AgentChatTokenMetering {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  tokens_saved_by_rust: number;
  tier: string;
  rate_tokens_per_sec: number;
  estimated_cost_usd: number;
  estimated_savings_usd: number;
  savings_percentage: number;
  engine_source: string;
}

export interface AgentChatMessage {
  id: string;
  role: 'User' | 'Agent' | 'System';
  content: string;
  timestamp: string;
  metadata?: {
    command_type?: string;
    confidence?: number;
    requires_approval?: boolean;
    auto_executed?: boolean;
    reasoning_trace?: string[];
    decision_confidence?: number;
    token_metering?: AgentChatTokenMetering;
    action_suggested?: any;
    latency_us?: number;
    intent?: string;
  };
}

export interface AgentMonetizationLedger {
  total_queries: number;
  local_queries: number;
  llm_queries: number;
  total_tokens_billed: number;
  total_tokens_saved: number;
  estimated_revenue_usd: number;
  estimated_cost_usd: number;
  gross_margin_usd: number;
}

// ----------------------------------------------------------------------------
// 5 RUST SIDECAR SUPERPOWERS TYPES
// ----------------------------------------------------------------------------

export interface LocalAiRiskIndicator {
  category:
    | 'BullyingOrHarassment'
    | 'SelfHarmOrDepression'
    | 'PredatoryOrGrooming'
    | 'SevereDistress'
    | 'InappropriateContent'
    | 'ExcessiveAddictionPattern';
  severity: 'Safe' | 'Low' | 'Moderate' | 'High' | 'Critical';
  confidence: number;
  trigger_pattern: string;
  explanation: string;
}

export interface LocalAiEvaluation {
  text_length: number;
  detected_language: string;
  sentiment_score: number;
  sentiment_polarity: 'Positive' | 'Neutral' | 'Negative';
  highest_severity: 'Safe' | 'Low' | 'Moderate' | 'High' | 'Critical';
  detected_risks: LocalAiRiskIndicator[];
  recommended_action:
    | 'AllowQuietly'
    | 'LogInsight'
    | 'GentleNudgeChild'
    | 'AlertParentDiscreetly'
    | 'ImmediateInterventionRequired';
  processed_at: string;
  latency_micros: number;
}

export interface ZeroKnowledgeEnvelope {
  protocol_version: number;
  envelope_id: string;
  sender_device_id: string;
  recipient_device_id: string;
  timestamp: string;
  nonce: string;
  encrypted_payload: string;
  payload_sha256: string;
  sender_signature: string;
  /** G2.3: clave del KeyRing del verificador. Ausente = envelope legacy
   * (se verifica contra `senderPublicKeyHex` explícito). */
  key_id?: string;
}

export interface EnvelopeValidationResult {
  status:
    | 'ValidAndVerified'
    | 'InvalidSignature'
    | 'PayloadChecksumMismatch'
    | 'ReplayAttackDetected'
    | 'ClockDriftExceeded'
    | 'UnsupportedProtocolVersion'
    | { MalformedEnvelope: string };
  envelope_id: string;
  sender_device_id: string;
  recipient_device_id: string;
  verified_at: string;
  routing_token?: string;
}

export interface BatchScreenTimeEvent {
  event_id: string;
  user_id: string;
  device_id: string;
  device_type: 'Smartphone' | 'Tablet' | 'Laptop' | 'Desktop' | 'SmartTv' | 'Server';
  screen_time_reduced_minutes: number;
  timestamp: string;
}

export interface EsgAuditCertificate {
  certificate_id: string;
  organization_id: string;
  issued_at: string;
  standard: string;
  total_events_verified: number;
  total_screen_hours_saved: number;
  total_kwh_avoided: number;
  verified_co2_kg: number;
  merkle_root: string;
  cryptographic_seal: string;
}

export interface BatchEsgResult {
  batch_id: string;
  events_processed: number;
  total_kwh_avoided: number;
  total_co2_saved_kg: number;
  equivalent_trees: number;
  merkle_root: string;
  certificate: EsgAuditCertificate;
}

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  condition: Record<string, unknown>;
  action: Record<string, unknown>;
  cooldown_seconds: number;
}

export interface EvaluationContext {
  user_id: string;
  device_id: string;
  current_time: string;
  screen_time_minutes_today: number;
  current_app_category: string;
  ai_risk_severity: number;
  co2_saved_grams: number;
  habit_streak_days: number;
}

export interface RuleEvaluationSummary {
  rules_evaluated: number;
  rules_matched: number;
  actions_triggered: unknown[];
  actions_suppressed_by_idempotency: number;
  evaluation_micros: number;
}

// ============================================================================
// SED ANALYSIS TYPES (sync with Rust Sidecar SedAnalysisReport)
// ============================================================================

export interface SuperpowerStatus {
  name: 'local_ai' | 'crypto_envelope' | 'rule_engine' | 'co2_tracker' | 'security_sentry';
  status: 'live' | 'partial' | 'missing';
  confidence: number;
  evidence: string[];
}

export interface ModuleConsolidationStatus {
  consolidated_module: string;
  deprecated_modules: string[];
  migration_status: 'complete' | 'partial' | 'pending';
  evidence: string[];
}

export interface DeprecatedModule {
  name: string;
  deprecation_date?: string;
  replacement?: string;
  usage_count: number;
}

export interface TodoItem {
  file: string;
  line: number;
  category: 'autonomous_agent' | 'training_engine' | 'deprecated_engine' | 'other';
  description: string;
  priority: 'P0' | 'P1' | 'P2';
}

export interface RustSidecarAnalysis {
  five_superpowers: SuperpowerStatus[];
  modules_consolidation: ModuleConsolidationStatus[];
  deprecated_modules: DeprecatedModule[];
  todo_items: TodoItem[];
}

export interface ExpressBridgeAnalysis {
  rust_bridge_status: 'connected' | 'disconnected' | 'degraded';
  circuit_breaker_status: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  fallback_status: 'active' | 'inactive';
  timeout_status: 'within_limits' | 'timeout_exceeded' | 'unknown';
}

export interface Recommendation {
  priority: 'P0' | 'P1' | 'P2';
  title: string;
  description: string;
  effort: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
}

export interface SedAnalysisReport {
  timestamp: string;
  rust_sidecar: RustSidecarAnalysis;
  express_bridge: ExpressBridgeAnalysis;
  overall_status: 'healthy' | 'degraded' | 'critical';
  recommendations: Recommendation[];
}

// ============================================================================
// RUST BRIDGE SERVICE
// ============================================================================

export class RustSidecarBridge {
  private client: AxiosInstance;
  private metricsEnabled: boolean;
  private circuitBreaker: CircuitBreaker;
  private metrics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageLatencyMs: number;
    sidecarUnreachableCount: number;
  };

  constructor(
    rustUrl: string = process.env.RUST_SIDECAR_URL || DEFAULT_SIDECAR_URL,
    options: {
      timeout?: number;
      metricsEnabled?: boolean;
      circuitBreakerEnabled?: boolean;
    } = {}
  ) {
    this.metricsEnabled = options.metricsEnabled ?? true;

    // SIDECAR_API_KEY: si está configurada, todos los sidecars Rust la exigen
    // vía header x-sidecar-key (mismo contrato que rust-prediction-sidecar,
    // rust-autonomous-sidecar, rust-media-sidecar y rust-sidecar-core).
    const sidecarApiKey = process.env.SIDECAR_API_KEY;

    this.client = axios.create({
      baseURL: resolveSidecarUrl(rustUrl),
      timeout: options.timeout || DEFAULT_TIMEOUT, // Aumentado de 5000 a 30000
      headers: {
        'Content-Type': 'application/json',
        ...(sidecarApiKey ? { 'x-sidecar-key': sidecarApiKey } : {}),
      },
    });

    // Wake-on-demand: si el sidecar destino está asleep (power governor
    // en :8084), ensure lo despierta antes de cada request. ~1-3ms en
    // caliente; si el governor no responde, degrada sin efecto.
    const powerService = powerServiceForUrl(resolveSidecarUrl(rustUrl));
    if (powerService) {
      this.client.interceptors.request.use(async (config) => {
        await powerEnsure(powerService);
        return config;
      });
    }

    // Correlación end-to-end (ADR-0001): si el request HTTP actual tiene
    // correlation ID (requestLogger lo guarda en AsyncLocalStorage), se
    // propaga a TODOS los sidecars en ambos headers sin tocar firmas.
    this.client.interceptors.request.use((config) => {
      const correlationId = getCorrelationId();
      if (correlationId) {
        config.headers['x-correlation-id'] = correlationId;
        config.headers['x-request-id'] = correlationId;
      }
      return config;
    });

    // Firma HMAC por request (anti-TOFU): los guards de los sidecars
    // verifican x-sidecar-ts/x-sidecar-sig cuando vienen y los exigen
    // con SIDECAR_REQUIRE_HMAC=1. Cubre TODOS los requests de este
    // cliente axios.
    this.client.interceptors.request.use((config) => {
      const sig = sidecarSignatureHeaders(config.method, config.url);
      for (const [k, v] of Object.entries(sig)) {
        config.headers[k] = v;
      }
      return config;
    });

    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageLatencyMs: 0,
      sidecarUnreachableCount: 0,
    };

    // Initialize Circuit Breaker — hiperparámetros por env (efecto
    // Zenón/anti-Zenón: la frecuencia de probes y los umbrales son
    // tunables, no constantes). Defaults = comportamiento histórico.
    //   CIRCUIT_BREAKER_FAILURE_THRESHOLD   fallos consecutivos → OPEN (5)
    //   CIRCUIT_BREAKER_SUCCESS_THRESHOLD   éxitos en HALF_OPEN → CLOSED (3)
    //   CIRCUIT_BREAKER_TIMEOUT_MS          cooldown OPEN→HALF_OPEN (60000)
    //   CIRCUIT_BREAKER_HALF_OPEN_CALLS     probes simultáneos en HALF_OPEN (3)
    const envInt = (name: string, fallback: number): number => {
      const raw = process.env[name];
      if (raw === undefined || raw.trim() === '') return fallback;
      const n = Number.parseInt(raw, 10);
      return Number.isFinite(n) && n > 0 ? n : fallback;
    };
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: envInt('CIRCUIT_BREAKER_FAILURE_THRESHOLD', 5),
      successThreshold: envInt('CIRCUIT_BREAKER_SUCCESS_THRESHOLD', 3),
      timeoutMs: envInt('CIRCUIT_BREAKER_TIMEOUT_MS', 60000),
      halfOpenMaxCalls: envInt('CIRCUIT_BREAKER_HALF_OPEN_CALLS', 3),
    });
  }

  private generateCorrelationId(): string {
    return `corr-${Date.now()}-${randomUUID().replace(/-/g, '').slice(0, 9)}`;
  }

  private logWithCorrelation(
    correlationId: string,
    message: string,
    data?: Record<string, unknown>
  ) {
    console.log(`[RustBridge:${correlationId}] ${message}`, data || '');
  }

  // ==========================================================================
  // BLIND RELAY MANAGEMENT
  // ==========================================================================

  async createRelaySession(deviceIds: string[]): Promise<RelaySessionResponse> {
    const startTime = Date.now();

    // Check circuit breaker before making request
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking relay session creation'
      );
    }

    try {
      this.trackRequest();

      // Use exponential backoff retry
      const response = await retryWithBackoff(
        async () => {
          return await this.client.post<RelaySessionResponse>('/api/relay/create-session', {
            device_ids: deviceIds,
          });
        },
        3, // max retries
        1000, // base delay 1s
        30000 // max delay 30s
      );

      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'Failed to create relay session');
    }
  }

  async getRelaySessionStats(sessionId: string): Promise<RelaySessionStats> {
    try {
      const response = await this.client.get<RelaySessionStats>(
        `/api/relay/session/${sessionId}/stats`
      );
      return response.data;
    } catch (error) {
      throw this.handleError(error, 'Failed to get relay session stats');
    }
  }

  // ==========================================================================
  // CO2 CALCULATIONS
  // ==========================================================================

  async calculateCO2(
    params: Co2CalculationParams,
    endpoint = '/api/co2/calculate-savings'
  ): Promise<Co2Savings> {
    const startTime = Date.now();

    // Check circuit breaker before making request
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking CO2 calculation');
    }

    try {
      this.trackRequest();

      // Use exponential backoff retry
      const response = await retryWithBackoff(
        async () => {
          return await this.client.post<Co2Savings>(endpoint, params);
        },
        3, // max retries
        1000, // base delay 1s
        30000 // max delay 30s
      );

      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      console.warn('[RustBridge] Sidecar no disponible — calculateCO2');
      const handledError = this.handleError(error, 'CO2 calculation failed');

      // Explicitly log when sidecar is unavailable
      if (handledError instanceof SidecarUnavailableError) {
        console.error('[RustBridge] SIDECAR UNAVAILABLE: CO2 calculation service is down');
      }

      throw handledError;
    }
  }

  // ==========================================================================
  // HEALTH CHECK
  // ==========================================================================

  async healthCheck(): Promise<HealthCheckResponse> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.get<HealthCheckResponse>('/health');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'Health check failed');
    }
  }

  async proxyAgentRequest<T>(
    method: 'GET' | 'POST',
    endpoint: string,
    jwt: string,
    payload?: unknown,
    timeoutMs?: number
  ): Promise<T> {
    // En desarrollo, permitir requests sin JWT (dev-mode-jwt fallback)
    const isDevelopment = process.env.NODE_ENV !== 'production';
    if (!jwt && !isDevelopment) {
      throw new Error('Agent proxy request requires an authenticated JWT');
    }

    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking agent proxy request');
    }

    const startTime = Date.now();
    try {
      this.trackRequest();
      const headers: Record<string, string> = {};
      if (jwt) {
        headers.Authorization = `Bearer ${jwt}`;
      }
      const isImperialScanEndpoint =
        endpoint === '/api/imperial-intelligence/scan' ||
        endpoint.startsWith('/api/imperial-intelligence/vulnerabilities') ||
        endpoint.startsWith('/api/imperial-intelligence/opportunities');
      const internalSecret = isImperialScanEndpoint
        ? process.env.INTERNAL_BROADCAST_SECRET
        : undefined;
      if (internalSecret) {
        headers['x-internal-broadcast-secret'] = internalSecret;
      }
      const response = await this.client.request<T>({
        method,
        url: endpoint,
        data: payload,
        headers,
        timeout: timeoutMs || 30000, // Default 30s timeout
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `Agent proxy request failed: ${endpoint}`);
    }
  }

  // ==========================================================================
  // AGENT STREAMING PROXY (SSE passthrough — p.ej. /api/agent/shell/stream)
  // ==========================================================================

  async proxyAgentStream(
    endpoint: string,
    jwt: string,
    payload: unknown,
    timeoutMs = 310000
  ): Promise<{ status: number; stream: Readable }> {
    const isDevelopment = process.env.NODE_ENV !== 'production';
    if (!jwt && !isDevelopment) {
      throw new Error('Agent proxy request requires an authenticated JWT');
    }

    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking agent stream request');
    }

    const headers: Record<string, string> = {};
    if (jwt) {
      headers.Authorization = `Bearer ${jwt}`;
    }
    const response = await this.client.request({
      method: 'POST',
      url: endpoint,
      data: payload,
      headers,
      responseType: 'stream',
      timeout: timeoutMs,
    });
    return { status: response.status, stream: response.data as Readable };
  }

  // ==========================================================================
  // GENERIC PROXY REQUEST (for neural_media, media generation, etc.)
  // ==========================================================================

  async proxyRequest<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    payload?: unknown,
    timeoutMs?: number
  ): Promise<T> {
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking proxy request');
    }

    const startTime = Date.now();
    try {
      this.trackRequest();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const response = await this.client.request<T>({
        method,
        url: endpoint,
        data: payload,
        headers,
        timeout: timeoutMs || 30000, // Default 30s timeout
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `Proxy request failed: ${endpoint}`);
    }
  }

  async callRustFunction(
    functionName: string,
    parameters: Record<string, unknown> = {}
  ): Promise<unknown> {
    const route = RUST_AUTOMATION_FUNCTIONS[functionName as keyof typeof RUST_AUTOMATION_FUNCTIONS];
    if (!route) throw new Error(`Unsupported Rust automation function: ${functionName}`);
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking automation request');
    }

    const startTime = Date.now();
    try {
      this.trackRequest();
      const failureType = parameters.failure_type;
      const response = await this.client.request({
        method: route.method,
        url: route.path,
        params:
          'failureTypeQuery' in route && route.failureTypeQuery && typeof failureType === 'string'
            ? { failure_type: failureType }
            : undefined,
        data: route.method === 'POST' ? parameters : undefined,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `Rust automation request failed: ${functionName}`);
    }
  }

  /**
   * Obtiene el estado detallado del sidecar para UI
   * Returns detailed sidecar status for UI display
   */
  async getSidecarStatus(): Promise<{
    status: 'up' | 'down' | 'degraded';
    lastCheck: string;
    unreachableCount: number;
    successRate: number;
    averageLatencyMs: number;
    circuitBreakerState: string;
  }> {
    try {
      await this.healthCheck();
      const metrics = this.getMetrics();
      const circuitBreakerMetrics = this.circuitBreaker.getMetrics();

      return {
        status: metrics.successRate < 50 ? 'degraded' : 'up',
        lastCheck: new Date().toISOString(),
        unreachableCount: metrics.sidecarUnreachableCount,
        successRate: metrics.successRate,
        averageLatencyMs: metrics.averageLatencyMs,
        circuitBreakerState: circuitBreakerMetrics.state,
      };
    } catch (error) {
      const metrics = this.getMetrics();
      const circuitBreakerMetrics = this.circuitBreaker.getMetrics();

      if (error instanceof SidecarUnavailableError) {
        return {
          status: 'down',
          lastCheck: new Date().toISOString(),
          unreachableCount: metrics.sidecarUnreachableCount,
          successRate: metrics.successRate,
          averageLatencyMs: metrics.averageLatencyMs,
          circuitBreakerState: circuitBreakerMetrics.state,
        };
      }

      return {
        status: 'degraded',
        lastCheck: new Date().toISOString(),
        unreachableCount: metrics.sidecarUnreachableCount,
        successRate: metrics.successRate,
        averageLatencyMs: metrics.averageLatencyMs,
        circuitBreakerState: circuitBreakerMetrics.state,
      };
    }
  }

  /**
   * Obtiene métricas detalladas del circuit breaker
   * Returns detailed circuit breaker metrics for monitoring
   */
  getCircuitBreakerMetrics() {
    return this.circuitBreaker.getMetrics();
  }

  /**
   * Resetea el circuit breaker manualmente (para admin/recovery)
   * Manually reset circuit breaker (for admin/recovery)
   */
  resetCircuitBreaker(): void {
    console.warn('[RustBridge] Circuit breaker manually reset by admin');
    // Access the private CircuitBreaker instance and reset it
    // Since we can't directly access private methods, we create a new instance
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: 5,
      successThreshold: 3,
      timeoutMs: 60000,
      halfOpenMaxCalls: 3,
    });
    console.info('[RustBridge] Circuit breaker reset to CLOSED state');
  }

  // ==========================================================================
  // AGENT INTERACTION
  // ==========================================================================

  async runAgentCommand(
    commandType: string,
    parameters: Record<string, unknown> = {},
    context: Record<string, unknown> = {},
    approvalGranted = false
  ): Promise<AgentCommandResponse> {
    const startTime = Date.now();

    try {
      this.trackRequest();

      const response = await this.client.post<AgentCommandResponse>('/api/agent/command', {
        command_type: commandType,
        parameters,
        context,
        approval_granted: approvalGranted,
      } satisfies AgentCommandRequest);

      this.trackSuccess(Date.now() - startTime);
      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'Agent command failed');
    }
  }

  async getAgentInsights(payload: AgentInsightRequest): Promise<unknown> {
    const startTime = Date.now();

    try {
      this.trackRequest();
      const response = await this.client.post<unknown>('/api/agent/insights', payload);
      this.trackSuccess(Date.now() - startTime);
      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'Agent insights failed');
    }
  }

  async getAgentStatus(): Promise<AgentStatusResponse> {
    try {
      const health = await this.healthCheck();
      const isHealthy = health.status === 'healthy';

      return {
        agent_active: isHealthy || health.status === 'degraded',
        status: isHealthy
          ? 'connected'
          : health.status === 'degraded'
            ? 'degraded'
            : 'disconnected',
        health_only: true,
        health_status: health.status,
        service: health.service,
        version: health.version ?? 'unknown',
      };
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — getAgentStatus');
      const handledError = this.handleError(error, 'Agent status failed');

      // Explicitly log when sidecar is unavailable
      if (handledError instanceof SidecarUnavailableError) {
        console.error('[RustBridge] SIDECAR UNAVAILABLE: Agent status service is down');
      }

      throw handledError;
    }
  }

  // ==========================================================================
  // ORGANIZATION METRICS & ESG (FASE 1 - Enterprise Dashboard)
  // ==========================================================================

  async getOrgMetrics(orgId: string, range: '7d' | '30d' | '90d' = '30d') {
    const correlationId = this.generateCorrelationId();
    const startTime = Date.now();

    this.logWithCorrelation(correlationId, `GET /api/org/${orgId}/metrics for range ${range}`);

    try {
      this.trackRequest();

      const response = await this.client.get(`/api/org/${orgId}/metrics`, {
        params: { range },
        headers: {
          'X-Correlation-ID': correlationId,
        },
      });

      this.trackSuccess(Date.now() - startTime);
      this.logWithCorrelation(correlationId, `Org metrics success (${Date.now() - startTime}ms)`);

      return response.data;
    } catch (error) {
      this.trackFailure();
      this.logWithCorrelation(correlationId, `Org metrics failed — sidecar no responde`);
      throw this.handleError(error, 'Organization metrics failed');
    }
  }

  async requestEsgCalculation(orgId: string, period: string) {
    const correlationId = this.generateCorrelationId();
    const startTime = Date.now();

    this.logWithCorrelation(
      correlationId,
      `POST /api/org/${orgId}/esg-calculate for period ${period}`
    );

    try {
      this.trackRequest();

      const response = await this.client.post(
        `/api/org/${orgId}/esg-calculate`,
        { period },
        { headers: { 'X-Correlation-ID': correlationId } }
      );

      this.trackSuccess(Date.now() - startTime);
      this.logWithCorrelation(
        correlationId,
        `ESG calculation success (${Date.now() - startTime}ms)`
      );

      return response.data;
    } catch (error) {
      this.trackFailure();
      this.logWithCorrelation(correlationId, `ESG calculation failed — sidecar no responde`);
      throw this.handleError(error, 'ESG calculation failed');
    }
  }

  // ==========================================================================
  // SWARM & MULTI-TENANT AGENT ENGINE (FASE C)
  // ==========================================================================

  async getSwarmStatus(tenantId: string = 'default_family') {
    const correlationId = this.generateCorrelationId();
    const startTime = Date.now();

    this.logWithCorrelation(correlationId, `GET /api/swarm/status for tenant ${tenantId}`);

    try {
      this.trackRequest();

      const response = await this.client.get('/api/swarm/status', {
        headers: {
          'X-Tenant-ID': tenantId,
          'X-Correlation-ID': correlationId,
        },
      });

      this.trackSuccess(Date.now() - startTime);
      this.logWithCorrelation(correlationId, `Swarm status success (${Date.now() - startTime}ms)`);

      return response.data;
    } catch (error) {
      this.trackFailure();
      this.logWithCorrelation(correlationId, `Swarm status failed — sidecar no responde`);
      throw this.handleError(error, 'Swarm status failed');
    }
  }

  async getSwarmDecisions(tenantId: string = 'default_family') {
    try {
      const response = await this.client.get('/api/swarm/decisions', {
        headers: { 'X-Tenant-ID': tenantId },
      });
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — getSwarmDecisions');
      throw this.handleError(error, 'Swarm decisions failed');
    }
  }

  async setSwarmAutonomy(tenantId: string, level: string) {
    try {
      const response = await this.client.post(
        '/api/swarm/autonomy',
        { level },
        {
          headers: { 'X-Tenant-ID': tenantId },
        }
      );
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — setSwarmAutonomy');
      throw this.handleError(error, 'Swarm autonomy set failed');
    }
  }

  async dispatchSwarmEvent(tenantId: string, event: Record<string, unknown>) {
    try {
      const response = await this.client.post('/api/swarm/dispatch', event, {
        headers: { 'X-Tenant-ID': tenantId },
      });
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — dispatchSwarmEvent');
      throw this.handleError(error, 'Swarm dispatch failed');
    }
  }

  async getSwarmAutonomy(tenantId: string = 'default_family') {
    try {
      const response = await this.client.get('/api/swarm/autonomy', {
        headers: { 'X-Tenant-ID': tenantId },
      });
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — getSwarmAutonomy');
      throw this.handleError(error, 'Swarm autonomy get failed');
    }
  }

  async approveSwarmDecision(tenantId: string, decisionId: string) {
    try {
      const response = await this.client.post(
        `/api/swarm/decisions/${decisionId}/approve`,
        {},
        { headers: { 'X-Tenant-ID': tenantId } }
      );
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — approveSwarmDecision');
      throw this.handleError(error, 'Swarm decision approval failed');
    }
  }

  async submitSwarmDecisionFeedback(
    tenantId: string,
    decisionId: string,
    rating: number,
    comment?: string
  ) {
    try {
      const response = await this.client.post(
        `/api/swarm/decisions/${decisionId}/feedback`,
        { rating, comment },
        { headers: { 'X-Tenant-ID': tenantId } }
      );
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — submitSwarmDecisionFeedback');
      const handledError = this.handleError(error, 'Swarm decision feedback submit failed');

      // Explicitly log when sidecar is unavailable
      if (handledError instanceof SidecarUnavailableError) {
        console.error('[RustBridge] SIDECAR UNAVAILABLE: Swarm feedback service is down');
      }

      throw handledError;
    }
  }

  // ==========================================================================
  // METRICS & MONITORING
  // ==========================================================================

  private trackRequest() {
    if (this.metricsEnabled) {
      this.metrics.totalRequests++;
    }
  }

  private trackSuccess(latencyMs: number) {
    if (this.metricsEnabled) {
      this.metrics.successfulRequests++;

      const total = this.metrics.successfulRequests;
      this.metrics.averageLatencyMs =
        (this.metrics.averageLatencyMs * (total - 1) + latencyMs) / total;
    }
  }

  private trackFailure() {
    if (this.metricsEnabled) {
      this.metrics.failedRequests++;
    }
  }

  private trackSidecarUnreachable() {
    if (this.metricsEnabled) {
      this.metrics.sidecarUnreachableCount++;
    }
  }

  getMetrics() {
    return {
      ...this.metrics,
      successRate:
        this.metrics.totalRequests > 0
          ? (this.metrics.successfulRequests / this.metrics.totalRequests) * 100
          : 0,
    };
  }

  resetMetrics() {
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageLatencyMs: 0,
      sidecarUnreachableCount: 0,
    };
  }

  // ==========================================================================
  // SUPERPOWER 1: LOCAL AI RISK & SENTIMENT (ZERO-PRIVACY RISK)
  // ==========================================================================
  async analyzeLocalAi(text: string, userId?: string): Promise<LocalAiEvaluation> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking local AI request');
    }
    try {
      this.trackRequest();
      const response = await this.client.post<LocalAiEvaluation>('/api/ai/analyze-risk', {
        text,
        user_id: userId,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'analyzeLocalAi');
    }
  }

  // ==========================================================================
  // SUPERPOWER 2: ZERO-KNOWLEDGE CRYPTO ENVELOPE (MILITARY-GRADE E2E)
  // ==========================================================================
  async verifyCryptoEnvelope(
    envelope: ZeroKnowledgeEnvelope,
    senderPublicKeyHex?: string
  ): Promise<EnvelopeValidationResult> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking crypto envelope request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.post<EnvelopeValidationResult>(
        '/api/crypto/verify-envelope',
        {
          envelope,
          sender_public_key_hex: senderPublicKeyHex,
        }
      );
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'verifyCryptoEnvelope');
    }
  }

  // ==========================================================================
  // SUPERPOWER 3: MASSIVE ESG BATCH PROCESSING & MERKLE CERTIFICATES
  // ==========================================================================
  async processBatchEsg(
    organizationId: string,
    events: BatchScreenTimeEvent[],
    region?: string
  ): Promise<BatchEsgResult> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking ESG batch request');
    }
    try {
      this.trackRequest();
      const response = await this.client.post<BatchEsgResult>('/api/co2/batch-process', {
        organization_id: organizationId,
        events,
        region,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'processBatchEsg');
    }
  }

  // ==========================================================================
  // SUPERPOWER 5: AUTOMATION RULE ENGINE & IDEMPOTENCY
  // ==========================================================================
  async evaluateRuleEngine(context: EvaluationContext): Promise<RuleEvaluationSummary> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking rule evaluation request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.post<RuleEvaluationSummary>('/api/rules/evaluate', {
        context,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'evaluateRuleEngine');
    }
  }

  async registerAutomationRule(rule: AutomationRule): Promise<{ status: string; rule_id: string }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking register rule request');
    }
    try {
      this.trackRequest();
      const response = await this.client.post<{ status: string; rule_id: string }>(
        '/api/rules/register',
        {
          rule,
        }
      );
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'registerAutomationRule');
    }
  }

  // ==========================================================================
  // AUTONOMOUS AGENT CONSOLE & TOKEN MONETIZATION
  // ==========================================================================
  async sendAgentChat(
    message: string,
    tier: 'consumer' | 'enterprise' | 'internal' = 'consumer',
    sessionId?: string,
    audioSeconds?: number,
    agentName?: string
  ): Promise<AgentChatMessage> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking agent chat request');
    }
    try {
      this.trackRequest();
      const response = await retryWithBackoff(
        async () => {
          return await this.client.post<AgentChatMessage>('/api/agent/chat', {
            message,
            user_tier: tier,
            session_id: sessionId,
            audio_seconds: audioSeconds,
            agent_name: agentName,
          });
        },
        3, // max retries
        1000, // base delay 1s
        10000 // max delay 10s — chat necesita respuesta rápida
      );
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'sendAgentChat');
    }
  }

  async getAgentChatHistory(): Promise<{ total_messages: number; messages: AgentChatMessage[] }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking agent history request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get<{
        total_messages: number;
        messages: AgentChatMessage[];
      }>('/api/agent/chat/history');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getAgentChatHistory');
    }
  }

  async getAgentMonetizationLedger(): Promise<AgentMonetizationLedger> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking monetization ledger request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.get<AgentMonetizationLedger>('/api/agent/monetization');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getAgentMonetizationLedger');
    }
  }

  // ==========================================================================
  // PROACTIVE CODE INSPECTION
  // ==========================================================================

  /**
   * Inspects source code files using the Rust sidecar's code_evolution engines.
   * Sends file contents to Rust for deterministic analysis (security, perf, SEO, bugs, a11y).
   */
  async inspectCode(
    files: { path: string; content: string; language?: string }[],
    categories?: string[]
  ): Promise<{
    report_id: string;
    files_analyzed: number;
    total_findings: number;
    findings: {
      id: string;
      file_path: string;
      line_start: number;
      line_end: number;
      severity: 'Critical' | 'Warning' | 'Info';
      category: 'Security' | 'Performance' | 'BugRisk' | 'SEO' | 'Accessibility' | 'CodeQuality';
      title: string;
      description: string;
      original_code: string;
      suggested_fix: string | null;
      confidence: number;
    }[];
    summary: {
      critical_count: number;
      warning_count: number;
      info_count: number;
      security_score: number;
      performance_score: number;
      seo_score: number;
    };
    latency_us: number;
  }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking code inspection request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.post('/api/agent/inspect', {
        files,
        categories: categories && categories.length > 0 ? categories : null,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'inspectCode');
    }
  }

  // ==========================================================================
  // SECURITY SENTRY & KILL-SWITCH
  // ==========================================================================

  /**
   * Retrieves current status of the Security Sentry and Kill-Switch.
   */
  async getSentryStatus(): Promise<{
    is_armed: boolean;
    state_label: string;
    protected_patterns: string[];
    blocked_attempts_count: number;
    recent_violations: Array<{ path: string; reason: string; timestamp_ms: number }>;
    timestamp_ms: number;
  }> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.get('/api/agent/sentry/status');
      this.trackSuccess(Date.now() - startTime);
      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'getSentryStatus');
    }
  }

  /**
   * Toggles the Kill-Switch on the Rust Sidecar engine.
   * arm: true = safe normal mode, false = KILLED / FROZEN (all disk writes blocked)
   */
  async toggleKillSwitch(
    arm: boolean,
    reason?: string
  ): Promise<{
    success: boolean;
    action: string;
    status: any;
  }> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.post('/api/agent/sentry/kill-switch', {
        arm,
        reason: reason || null,
      });
      this.trackSuccess(Date.now() - startTime);
      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'toggleKillSwitch');
    }
  }

  // ==========================================================================
  // DLP & EGRESS MONITORING
  // ==========================================================================

  /**
   * Check egress monitoring status and allowed ports/domains
   */
  async getEgressStatus(): Promise<{
    is_blocked: boolean;
    allowed_ports: number[];
    allowed_domains: string[];
    egress_log_count: number;
  }> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.get('/api/security/egress/status');
      this.trackSuccess(Date.now() - startTime);
      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'getEgressStatus');
    }
  }

  /**
   * Validate S3 export using DLP engine
   */
  async validateS3Export(params: {
    bucket: string;
    content?: string;
    userId?: string;
    deviceId?: string;
  }): Promise<{
    allowed: boolean;
    violation_type?: string;
    details?: string;
  }> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.post('/api/security/dlp/validate-s3', params);
      this.trackSuccess(Date.now() - startTime);

      if (!response.data.allowed && response.data.violation_type) {
        logger.warn('DLP_BLOCKED_EXPORT', {
          event: 'security.dlp.export_blocked',
          violationType: response.data.violation_type,
        });
      }

      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'validateS3Export');
    }
  }

  /**
   * Validate content for any export using DPI
   */
  async validateContentExport(params: {
    content: string;
    destination?: string;
    userId?: string;
    deviceId?: string;
  }): Promise<{
    allowed: boolean;
    risk_score: number;
    detected_patterns?: string[];
  }> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.post('/api/security/dpi/validate-content', params);
      this.trackSuccess(Date.now() - startTime);

      if (response.data.risk_score > 0.5) {
        logger.warn('HIGH_RISK_CONTENT_EXPORT', {
          event: 'security.dpi.export_flagged',
          riskScore: response.data.risk_score,
          blocked: !response.data.allowed,
        });
      }

      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'validateContentExport');
    }
  }

  /**
   * Report egress blocking event
   */
  async reportEgressBlocked(params: {
    port: number;
    domain?: string;
    reason: string;
    userId?: string;
    deviceId?: string;
  }): Promise<{ logged: boolean }> {
    const startTime = Date.now();
    try {
      this.trackRequest();
      const response = await this.client.post('/api/security/egress/log-blocked', params);
      this.trackSuccess(Date.now() - startTime);

      logger.warn('EGRESS_BLOCKED', {
        event: 'security.egress.blocked',
        port: params.port,
      });

      return response.data;
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'reportEgressBlocked');
    }
  }

  /**
   * Validates with Rust Security Sentry if a file path is permitted to be modified.
   */
  async validateWritePath(
    filePath: string
  ): Promise<{ allowed: boolean; file_path: string; reason?: string }> {
    try {
      const response = await this.client.post('/api/agent/sentry/validate-write', {
        file_path: filePath,
      });
      return response.data;
    } catch (error: any) {
      if (error?.response?.data) {
        return error.response.data;
      }
      return {
        allowed: false,
        file_path: filePath,
        reason: error?.message || 'Security validation failed',
      };
    }
  }

  // ==========================================================================
  // SED ANALYSIS & CIRCUIT BREAKER INTROSPECTION
  // ==========================================================================

  /**
   * Get the current state of the Circuit Breaker ('CLOSED' | 'OPEN' | 'HALF_OPEN')
   */
  getCircuitBreakerState(): 'CLOSED' | 'OPEN' | 'HALF_OPEN' {
    return this.circuitBreaker.getState();
  }

  /**
   * Fetches the SED analysis report from the Rust Sidecar
   */
  async getSedAnalysisReport(): Promise<SedAnalysisReport> {
    const startTime = Date.now();

    // Check circuit breaker before making request
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking SED analysis request');
    }

    try {
      this.trackRequest();
      const response = await this.client.get<SedAnalysisReport>('/api/analysis/sed');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getSedAnalysisReport');
    }
  }
  // ==========================================================================
  // BYEBUT CHAIN L1 (NATIVE PROOF-OF-IMPACT BLOCKCHAIN & $BYE TOKEN)
  // ==========================================================================

  /**
   * Health check for ByeBut Chain L1 RPC
   */
  async getBlockchainHealth(): Promise<{ status: string }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking blockchain health request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.get<string>('/api/v1/blockchain/health');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return { status: response.data };
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getBlockchainHealth');
    }
  }

  /**
   * Get ByeBut Chain L1 Chain ID
   */
  async getBlockchainChainId(): Promise<{ chain_id: number }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking chain id request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get<{ chain_id: number }>('/api/v1/blockchain/chain-id');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getBlockchainChainId');
    }
  }

  /**
   * Get ByeBut Chain L1 Network Statistics
   */
  async getBlockchainNetworkStats(): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking network stats request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get('/api/v1/blockchain/network-stats');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getBlockchainNetworkStats');
    }
  }

  /**
   * Get Active Proof-of-Impact Validators
   */
  async getBlockchainValidators(): Promise<any[]> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking validators request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get<any[]>('/api/v1/blockchain/validators');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getBlockchainValidators');
    }
  }

  /**
   * Get Impact Score for a Validator
   */
  async getValidatorImpactScore(validatorId: string): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking validator impact score request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.get(
        `/api/v1/blockchain/validator/${validatorId}/impact-score`
      );
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `getValidatorImpactScore(${validatorId})`);
    }
  }

  /**
   * Get Block by Number
   */
  async getBlockchainBlockByNumber(blockNumber: number): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking block request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get(`/api/v1/blockchain/block/${blockNumber}`);
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `getBlockchainBlockByNumber(${blockNumber})`);
    }
  }

  /**
   * Get Account $BYE Balance on ByeBut Chain L1
   */
  async getL1TokenBalance(accountId: string): Promise<{
    account_id: string;
    balance: string;
    staked_balance: string;
    total_balance: string;
    balance_bye: number;
  }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking token balance request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get(`/api/v1/blockchain/token/balance/${accountId}`);
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `getL1TokenBalance(${accountId})`);
    }
  }

  /**
   * Get Total $BYE Supply and Burning Metrics
   */
  async getL1TokenSupply(): Promise<{
    total_supply: string;
    total_burned: string;
    total_supply_bye: number;
    total_burned_bye: number;
    current_block: number;
  }> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking token supply request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get('/api/v1/blockchain/token/supply');
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'getL1TokenSupply');
    }
  }

  /**
   * Get $BYE Transaction History for Account
   */
  async getL1TokenHistory(accountId: string): Promise<any[]> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking token history request');
    }
    try {
      this.trackRequest();
      const response = await this.client.get(`/api/v1/blockchain/token/history/${accountId}`);
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `getL1TokenHistory(${accountId})`);
    }
  }

  /**
   * Transfer $BYE tokens on L1 (with optional ESG metadata for gas discounts)
   */
  async transferL1Tokens(payload: {
    from: string;
    to: string;
    amount: string | number;
    esg_meta?: any;
  }): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError(
        'Circuit breaker is OPEN - blocking token transfer request'
      );
    }
    try {
      this.trackRequest();
      const response = await this.client.post('/api/v1/blockchain/token/transfer', payload);
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'transferL1Tokens');
    }
  }

  /**
   * Stake $BYE tokens on L1
   */
  async stakeL1Tokens(accountId: string, amount: string | number): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking token stake request');
    }
    try {
      this.trackRequest();
      const response = await this.client.post('/api/v1/blockchain/token/stake', {
        account_id: accountId,
        amount,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `stakeL1Tokens(${accountId})`);
    }
  }

  /**
   * Unstake $BYE tokens on L1
   */
  async unstakeL1Tokens(accountId: string): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking token unstake request');
    }
    try {
      this.trackRequest();
      const response = await this.client.post('/api/v1/blockchain/token/unstake', {
        account_id: accountId,
      });
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, `unstakeL1Tokens(${accountId})`);
    }
  }

  /**
   * Mint tokens for verified Proof of Impact
   */
  async mintL1TokensForImpact(payload: {
    validator_id: string;
    impact_score: any;
    proof_id: string;
  }): Promise<any> {
    const startTime = Date.now();
    if (!this.circuitBreaker.allowRequest()) {
      throw new CircuitBreakerOpenError('Circuit breaker is OPEN - blocking token mint request');
    }
    try {
      this.trackRequest();
      const response = await this.client.post('/api/v1/blockchain/token/mint', payload);
      this.trackSuccess(Date.now() - startTime);
      this.circuitBreaker.recordSuccess();
      return response.data;
    } catch (error) {
      this.trackFailure();
      this.circuitBreaker.recordFailure();
      throw this.handleError(error, 'mintL1TokensForImpact');
    }
  }
  // ==========================================================================
  // ERROR HANDLING
  // ==========================================================================

  private handleError(error: any, context: string): Error {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;

      if (axiosError.code === 'ECONNABORTED') {
        // Timeout should be classified before the generic "request" branch.
        this.trackSidecarUnreachable();
        console.error(`${context}: Rust sidecar timeout`);
        return new SidecarTimeoutError('Rust sidecar timeout');
      }

      if (axiosError.response) {
        const status = axiosError.response.status;
        console.error(`${context}: ${status} - ${JSON.stringify(axiosError.response.data)}`);

        // HTTP 5xx errors indicate sidecar issues
        if (status >= 500) {
          this.trackSidecarUnreachable();
          return new SidecarDegradedError(`Rust sidecar degraded: ${status}`);
        }

        return new Error(`Rust sidecar error: ${status}`);
      } else if (axiosError.request) {
        // No response received → sidecar is unreachable
        this.trackSidecarUnreachable();
        console.error(`${context}: No response from Rust sidecar`);
        return new SidecarUnavailableError('Rust sidecar unavailable - no response');
      }
    }

    console.error(`${context}:`, error);
    return error as Error;
  }
}
