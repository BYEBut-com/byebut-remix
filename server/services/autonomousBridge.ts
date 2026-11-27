/**
 * Autonomous Agent Bridge - Express ↔ Rust Integration
 *
 * Connects autonomous agent modules (anticipation, investigation, executor)
 * running in Rust sidecar to Express backend.
 *
 * Provides 3 main endpoints:
 * - /anticipate - Detect risks BEFORE execution
 * - /investigate - Inspect code + web search
 * - /execute-7-step - Full autonomous execution
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Autonomous Agent - 2026-09-28 Week 1
 */

import axios, { AxiosError } from 'axios';
import { logger } from './logger.js';

// El monolito rust-sidecar (:8080) exige `x-sidecar-key` en todas las rutas
// no-health (mismo contrato que rust-sidecar-core y los sidecars micro).
const SIDECAR_API_KEY = process.env.SIDECAR_API_KEY?.trim() || undefined;

function sidecarHeaders(): Record<string, string> {
  return SIDECAR_API_KEY ? { 'x-sidecar-key': SIDECAR_API_KEY } : {};
}

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export enum RiskSeverity {
  Critical = 'Critical',
  High = 'High',
  Medium = 'Medium',
  Low = 'Low',
}

export enum RiskCategory {
  MissingImport = 'MissingImport',
  TypeMismatch = 'TypeMismatch',
  EndpointNotMounted = 'EndpointNotMounted',
  SchemaValidation = 'SchemaValidation',
  EnvironmentVariable = 'EnvironmentVariable',
  PermissionDenied = 'PermissionDenied',
  NetworkTimeout = 'NetworkTimeout',
  CircularDependency = 'CircularDependency',
  DatabaseMigration = 'DatabaseMigration',
  AuthenticationFailure = 'AuthenticationFailure',
}

export interface RiskSignal {
  severity: RiskSeverity;
  category: RiskCategory;
  description: string;
  mitigation: string;
  confidence: number; // 0.0 to 1.0
}

export interface TaskContext {
  task_id: string;
  task_type: string; // "create_app", "apply_migration", etc
  target_files: string[];
  dependencies: string[];
  metadata: Record<string, unknown>;
}

export interface AnticipationRequest {
  task_id: string;
  task_type: string;
  target_files: string[];
  dependencies?: string[];
  metadata?: Record<string, unknown>;
}

export interface AnticipationResponse {
  task_id: string;
  risk_signals: RiskSignal[];
  overall_risk: RiskSeverity;
  proceed_recommended: boolean;
  timestamp: string;
}

export enum CodeIssueType {
  SyntaxError = 'SyntaxError',
  TypeError = 'TypeError',
  ImportError = 'ImportError',
  LogicError = 'LogicError',
  PerformanceWarning = 'PerformanceWarning',
  SecurityWarning = 'SecurityWarning',
  StyleViolation = 'StyleViolation',
}

export interface CodeIssue {
  issue_type: CodeIssueType;
  file_path: string;
  line_number?: number;
  description: string;
  suggested_fix: string;
  severity: number; // 0-10 scale
}

export interface WebReference {
  title: string;
  url: string;
  snippet: string;
  relevance_score: number; // 0.0 to 1.0
  source_type: string;
}

export interface InvestigationRequest {
  target: string;
  investigation_type: string; // "code_inspection", "error_diagnosis", "research"
  content?: string; // File content to inspect
  error_context?: string; // Error message for research
}

export interface InvestigationResponse {
  target: string;
  investigation_type: string;
  code_findings: CodeIssue[];
  web_findings: WebReference[];
  recommendation: string;
  confidence: number;
  timestamp: string;
}

// ============================================================================
// AUTONOMOUS BRIDGE
// ============================================================================

export class AutonomousBridge {
  private sidecarUrl: string;
  private timeout: number = 30000; // 30 seconds default

  constructor(sidecarUrl: string = process.env.RUST_SIDECAR_URL || 'http://localhost:8080') {
    this.sidecarUrl = sidecarUrl;
  }

  /**
   * Request anticipation analysis from Rust sidecar
   * Predicts risks BEFORE execution
   */
  async anticipate(request: AnticipationRequest): Promise<AnticipationResponse> {
    try {
      logger.info('[AutonomousBridge] Sending anticipation request', {
        task_id: request.task_id,
        task_type: request.task_type,
      });

      const response = await axios.post<AnticipationResponse>(
        `${this.sidecarUrl}/api/v1/autonomous/anticipate`,
        {
          task_id: request.task_id,
          task_type: request.task_type,
          target_files: request.target_files,
          dependencies: request.dependencies || [],
          metadata: request.metadata || {},
        },
        { timeout: this.timeout, headers: sidecarHeaders() }
      );

      logger.info('[AutonomousBridge] Anticipation analysis complete', {
        task_id: request.task_id,
        overall_risk: response.data.overall_risk,
        risk_count: response.data.risk_signals.length,
      });

      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Anticipation request failed', {
        task_id: request.task_id,
        error: error instanceof AxiosError ? error.message : String(error),
      });

      throw this.handleError(error, 'anticipate');
    }
  }

  /**
   * Request code investigation from Rust sidecar
   * Inspects code and researches solutions
   */
  async investigate(request: InvestigationRequest): Promise<InvestigationResponse> {
    try {
      logger.info('[AutonomousBridge] Sending investigation request', {
        target: request.target,
        investigation_type: request.investigation_type,
      });

      const response = await axios.post<InvestigationResponse>(
        `${this.sidecarUrl}/api/v1/autonomous/investigate`,
        {
          target: request.target,
          investigation_type: request.investigation_type,
          content: request.content || '',
          error_context: request.error_context || '',
        },
        { timeout: this.timeout, headers: sidecarHeaders() }
      );

      logger.info('[AutonomousBridge] Investigation complete', {
        target: request.target,
        code_findings: response.data.code_findings.length,
        web_findings: response.data.web_findings.length,
        confidence: response.data.confidence,
      });

      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Investigation request failed', {
        target: request.target,
        error: error instanceof AxiosError ? error.message : String(error),
      });

      throw this.handleError(error, 'investigate');
    }
  }

  /**
   * Request full 7-step autonomous execution
   * This is the main orchestrator that uses anticipation + investigation
   */
  async executeSevenStep(options: {
    goal: string;
    template?: string;
    acceptance_criteria: string[];
    context?: Record<string, unknown>;
  }): Promise<{
    status: 'success' | 'pending' | 'failed';
    execution_id: string;
    steps_completed: number;
    errors?: string[];
    report?: Record<string, unknown>;
  }> {
    try {
      logger.info('[AutonomousBridge] Starting 7-step autonomous execution', {
        goal: options.goal,
      });

      const response = await axios.post(
        `${this.sidecarUrl}/api/v1/autonomous/execute-7-step`,
        {
          goal: options.goal,
          template: options.template || 'generic',
          acceptance_criteria: options.acceptance_criteria,
          context: options.context || {},
        },
        { timeout: 120000, headers: sidecarHeaders() } // 2 minute timeout for full execution
      );

      logger.info('[AutonomousBridge] 7-step execution initiated', {
        execution_id: response.data.execution_id,
        status: response.data.status,
      });

      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] 7-step execution failed', {
        error: error instanceof AxiosError ? error.message : String(error),
      });

      throw this.handleError(error, 'executeSeven Step');
    }
  }

  /**
   * Execute full end-to-end autonomous pipeline (Predict -> Execute -> Compile -> Test -> Persist)
   */
  async executeFullPipeline(request: {
    goal: string;
    template?: string;
    contract?: string;
    request_id?: string;
    app_name?: string;
    user_id?: string;
  }): Promise<{
    status: string;
    request_id: string;
    message: string;
  }> {
    try {
      logger.info('[AutonomousBridge] Calling /full-pipeline on Rust sidecar', {
        goal: request.goal,
        template: request.template,
        app_name: request.app_name,
      });

      const response = await axios.post(
        `${this.sidecarUrl}/api/v1/autonomous/full-pipeline`,
        {
          goal: request.goal,
          template: request.template || 'generic',
          contract: request.contract || '',
          request_id: request.request_id || '',
          app_name: request.app_name || '',
          user_id: request.user_id || '',
        },
        { timeout: 30000, headers: sidecarHeaders() }
      );

      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Full pipeline trigger failed', {
        error: error instanceof AxiosError ? error.message : String(error),
      });

      throw this.handleError(error, 'executeFullPipeline');
    }
  }

  /**
   * Poll execution status
   */
  async getExecutionStatus(executionId: string): Promise<{
    status: 'in_progress' | 'completed' | 'failed';
    steps_completed: number;
    current_step: string;
    progress_percent: number;
    errors?: string[];
  }> {
    try {
      const response = await axios.get(
        `${this.sidecarUrl}/api/v1/autonomous/execution/${executionId}`,
        { timeout: this.timeout, headers: sidecarHeaders() }
      );

      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Failed to get execution status', {
        execution_id: executionId,
        error: error instanceof AxiosError ? error.message : String(error),
      });

      throw this.handleError(error, 'getExecutionStatus');
    }
  }

  async autoDiscover(targetPath = '.'): Promise<{
    task_id: string;
    subagent: string;
    success: boolean;
    result: unknown;
    error: string | null;
    execution_time_ms: number;
  }> {
    try {
      const response = await axios.post<{
        task_id: string;
        subagent: string;
        success: boolean;
        result: unknown;
        error: string | null;
        execution_time_ms: number;
      }>(
        `${this.sidecarUrl}/api/v1/autonomous/auto-discover`,
        { target_path: targetPath },
        { timeout: 60000, headers: sidecarHeaders() }
      );
      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Auto-discovery request failed', {
        error: error instanceof AxiosError ? error.message : String(error),
      });
      throw this.handleError(error, 'autoDiscover');
    }
  }

  async createFullStack(request: {
    goal: string;
    template: string;
    app_name: string;
    description: string;
    features: string[];
    auto_fix_debt: boolean;
    run_tests: boolean;
    generate_tests: boolean;
  }): Promise<{ execution_id: string; status: string; message: string }> {
    try {
      const response = await axios.post<{ execution_id: string; status: string; message: string }>(
        `${this.sidecarUrl}/api/v1/autonomous/full-stack-create`,
        { ...request, prediction_context: null },
        { timeout: this.timeout, headers: sidecarHeaders() }
      );
      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Full-stack execution request failed', {
        error: error instanceof AxiosError ? error.message : String(error),
      });
      throw this.handleError(error, 'createFullStack');
    }
  }

  async getFullStackStatus(executionId: string): Promise<unknown> {
    try {
      const response = await axios.get<unknown>(
        `${this.sidecarUrl}/api/v1/autonomous/full-stack/${encodeURIComponent(executionId)}`,
        { timeout: this.timeout, headers: sidecarHeaders() }
      );
      return response.data;
    } catch (error) {
      logger.error('[AutonomousBridge] Full-stack status request failed', {
        execution_id: executionId,
        error: error instanceof AxiosError ? error.message : String(error),
      });
      throw this.handleError(error, 'getFullStackStatus');
    }
  }

  /**
   * Health check for autonomous modules
   */
  async healthCheck(): Promise<{
    anticipation: boolean;
    investigation: boolean;
    executor: boolean;
    timestamp: string;
  }> {
    try {
      const response = await axios.get(`${this.sidecarUrl}/api/v1/autonomous/health`, {
        timeout: 5000,
        headers: sidecarHeaders(),
      });

      return response.data;
    } catch (error) {
      logger.warn('[AutonomousBridge] Health check failed', {
        error: error instanceof AxiosError ? error.message : String(error),
      });

      return {
        anticipation: false,
        investigation: false,
        executor: false,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Handle errors from Rust sidecar
   */
  private handleError(error: unknown, context: string): Error {
    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNREFUSED') {
        return new Error(
          `Autonomous agent unavailable (${context}). Ensure Rust sidecar is running on ${this.sidecarUrl}`
        );
      }

      if (error.response?.status === 400) {
        return new Error(
          `Invalid request to autonomous agent (${context}): ${error.response.data?.message || 'Unknown'}`
        );
      }

      if (error.response?.status === 500) {
        return new Error(
          `Autonomous agent error (${context}): ${error.response.data?.message || 'Internal server error'}`
        );
      }

      return new Error(`Autonomous agent request failed (${context}): ${error.message}`);
    }

    return new Error(`Autonomous agent error (${context}): ${String(error)}`);
  }
}

/**
 * Singleton instance
 */
export const autonomousBridge = new AutonomousBridge();
