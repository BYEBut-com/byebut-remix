/**
 * Rust Sidecar Bridge - TypeScript/Node.js integration
 * 
 * Provides a clean interface to interact with the Rust sidecar.
 * All methods throw on failure — no fabricated fallback data.
 * Callers must handle errors and show appropriate UI states.
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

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

// ============================================================================
// TYPES (sync with Rust)
// ============================================================================

interface Co2CalculationParams {
  screen_time_hours: number;
  device_type: 'smartphone' | 'tablet' | 'laptop' | 'desktop' | 'server';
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
  engines_active: string[];
  recent_commands: number;
  total_insights: number;
  uptime_seconds: number;
  version: string;
}

// ============================================================================
// RUST BRIDGE SERVICE
// ============================================================================

export class RustSidecarBridge {
  private client: AxiosInstance;
  private metricsEnabled: boolean;
  private metrics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageLatencyMs: number;
    sidecarUnreachableCount: number;
  };

  constructor(
    private rustUrl: string = process.env.RUST_SIDECAR_URL || 'http://localhost:8080',
    options: {
      timeout?: number;
      metricsEnabled?: boolean;
    } = {}
  ) {
    this.metricsEnabled = options.metricsEnabled ?? true;
    
    this.client = axios.create({
      baseURL: rustUrl,
      timeout: options.timeout || 5000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageLatencyMs: 0,
      sidecarUnreachableCount: 0,
    };
  }

  private generateCorrelationId(): string {
    return `corr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private logWithCorrelation(correlationId: string, message: string, data?: Record<string, unknown>) {
    console.log(`[RustBridge:${correlationId}] ${message}`, data || '');
  }

  // ==========================================================================
  // BLIND RELAY MANAGEMENT
  // ==========================================================================

  async createRelaySession(deviceIds: string[]): Promise<RelaySessionResponse> {
    const startTime = Date.now();
    
    try {
      this.trackRequest();
      
      const response = await this.client.post<RelaySessionResponse>(
        '/api/relay/create-session',
        { device_ids: deviceIds }
      );
      
      this.trackSuccess(Date.now() - startTime);
      return response.data;
      
    } catch (error) {
      this.trackFailure();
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

  async calculateCO2(params: Co2CalculationParams): Promise<Co2Savings> {
    const startTime = Date.now();
    
    try {
      this.trackRequest();
      
      const response = await this.client.post<Co2Savings>(
        '/api/co2/calculate-savings',
        params
      );
      
      this.trackSuccess(Date.now() - startTime);
      return response.data;
      
    } catch (error) {
      this.trackFailure();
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
    try {
      const response = await this.client.get<HealthCheckResponse>('/api/health');
      return response.data;
    } catch (error) {
      throw this.handleError(error, 'Health check failed');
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
  }> {
    try {
      await this.healthCheck();
      const metrics = this.getMetrics();
      
      return {
        status: metrics.successRate < 50 ? 'degraded' : 'up',
        lastCheck: new Date().toISOString(),
        unreachableCount: metrics.sidecarUnreachableCount,
        successRate: metrics.successRate,
        averageLatencyMs: metrics.averageLatencyMs,
      };
    } catch (error) {
      const metrics = this.getMetrics();
      
      if (error instanceof SidecarUnavailableError) {
        return {
          status: 'down',
          lastCheck: new Date().toISOString(),
          unreachableCount: metrics.sidecarUnreachableCount,
          successRate: metrics.successRate,
          averageLatencyMs: metrics.averageLatencyMs,
        };
      }
      
      return {
        status: 'degraded',
        lastCheck: new Date().toISOString(),
        unreachableCount: metrics.sidecarUnreachableCount,
        successRate: metrics.successRate,
        averageLatencyMs: metrics.averageLatencyMs,
      };
    }
  }

  // ==========================================================================
  // AGENT INTERACTION
  // ==========================================================================

  async runAgentCommand(commandType: string, parameters: Record<string, unknown> = {}, context: Record<string, unknown> = {}): Promise<AgentCommandResponse> {
    const startTime = Date.now();

    try {
      this.trackRequest();

      const response = await this.client.post<AgentCommandResponse>(
        '/api/agent/command',
        { command_type: commandType, parameters, context } satisfies AgentCommandRequest
      );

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
    const startTime = Date.now();

    try {
      this.trackRequest();
      const response = await this.client.get<AgentStatusResponse>('/api/agent/status');
      this.trackSuccess(Date.now() - startTime);
      return response.data;
    } catch (error) {
      this.trackFailure();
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
    
    this.logWithCorrelation(correlationId, `POST /api/org/${orgId}/esg-calculate for period ${period}`);
    
    try {
      this.trackRequest();
      
      const response = await this.client.post(
        `/api/org/${orgId}/esg-calculate`,
        { period },
        { headers: { 'X-Correlation-ID': correlationId } }
      );
      
      this.trackSuccess(Date.now() - startTime);
      this.logWithCorrelation(correlationId, `ESG calculation success (${Date.now() - startTime}ms)`);
      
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
      const response = await this.client.post('/api/swarm/autonomy', { level }, {
        headers: { 'X-Tenant-ID': tenantId },
      });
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

  async submitSwarmFeedback(tenantId: string, decisionId: string, rating: number, feedbackText?: string) {
    try {
      const response = await this.client.post('/api/swarm/feedback', { decision_id: decisionId, rating, feedback_text: feedbackText }, {
        headers: { 'X-Tenant-ID': tenantId },
      });
      return response.data;
    } catch (error) {
      console.warn('[RustBridge] Sidecar no disponible — submitSwarmFeedback');
      const handledError = this.handleError(error, 'Swarm feedback submit failed');
      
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
      successRate: this.metrics.totalRequests > 0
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
  // ERROR HANDLING
  // ==========================================================================

  private handleError(error: any, context: string): Error {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      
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
      } else if (axiosError.code === 'ECONNABORTED') {
        // Timeout
        this.trackSidecarUnreachable();
        console.error(`${context}: Rust sidecar timeout`);
        return new SidecarTimeoutError('Rust sidecar timeout');
      }
    }
    
    console.error(`${context}:`, error);
    return error as Error;
  }
}
