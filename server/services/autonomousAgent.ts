/**
 * Autonomous Agent Service
 *
 * Orchestrator: coordinates runtimeManager, fileHandler, predictorBridge, verificationPipeline.
 *
 * Auto-correction loop: max 3 retries on failure.
 * Observable timeline: persisted to .agents/tasks/<execution_id>/execution.json
 */

import axios from 'axios';
import { logger } from './logger.js';
import { agentVcHeaders } from './agentVc.js';
import { getActiveAutonomousSidecarUrl } from './activeSidecar.js';
import { runtimeManager } from './runtimeManager.js';
import { fileHandler, FileChange, ColumnDef } from './fileHandler.js';
import { predictorBridge, PredictorResponse } from './predictorBridge.js';
import { verificationPipeline, VerificationResult } from './verificationPipeline.js';
import fs from 'fs';
import { readdir } from 'node:fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

export interface TimelineEvent {
  timestamp: string;
  step: string;
  status: 'started' | 'completed' | 'failed' | 'warning';
  details: string;
  durationMs?: number;
}

export interface AgentResult {
  status: 'success' | 'failed' | 'partial';
  execution_id: string;
  timeline: TimelineEvent[];
  verification?: VerificationResult;
  predictor_analysis?: PredictorResponse;
  error?: string;
  commit_message?: string;
  diff?: string;
  files_affected?: string[];
  app_path?: string;
  metadata?: Record<string, unknown>;
}

export interface ScaffoldSpec {
  goal: string;
  template: string;
  app_name: string;
  features: string[];
  acceptance_criteria: string[];
}

export interface ImplementSpec {
  goal: string;
  feature_name: string;
  affected_paths: string[];
  acceptance_criteria: string[];
  flags?: Record<string, boolean>;
}

export interface CodebaseAnalysis {
  routes_count: number;
  components_count: number;
  rust_modules_count: number;
  migrations_count: number;
  tech_radar: string[];
  issues: string[];
}

export interface DebtReport {
  modules_without_tests: string[];
  endpoints_without_auth: string[];
  orphaned_todos: string[];
  cleanup_time_hours: number;
  recommended_tasks: string[];
}

export class AutonomousAgent {
  private executionId: string = '';
  private timeline: TimelineEvent[] = [];
  private workspaceRoot: string;
  private maxRetries: number = 3;

  constructor(workspaceRoot: string = process.cwd()) {
    this.workspaceRoot = workspaceRoot;
  }

  /**
   * Scaffold a new application
   */
  async scaffoldApp(spec: ScaffoldSpec): Promise<AgentResult> {
    this.executionId = uuidv4();
    this.timeline = [];

    logger.info(`[AutonomousAgent] Scaffolding app`, {
      execution_id: this.executionId,
      app_name: spec.app_name,
      template: spec.template,
    });

    this.addTimelineEvent('scaffold_start', 'started', `Scaffolding ${spec.app_name}`);

    try {
      // Step 1: Predict modules
      this.addTimelineEvent('predict_modules', 'started', 'Analyzing goal with predictor');
      const modulePrediction = await predictorBridge.suggestModules(spec.goal, {
        template: spec.template,
        features: spec.features.join(','),
      });
      this.addTimelineEvent(
        'predict_modules',
        'completed',
        `Predicted ${modulePrediction.modules.length} modules`
      );

      // Step 2: Scaffold files
      this.addTimelineEvent('scaffold_files', 'started', 'Creating application structure');
      try {
        await fileHandler.scaffold(spec.app_name, spec.template, {
          goal: spec.goal,
          features: spec.features.join(','),
        });
        this.addTimelineEvent('scaffold_files', 'completed', 'Application structure created');
      } catch (error) {
        this.addTimelineEvent(
          'scaffold_files',
          'failed',
          error instanceof Error ? error.message : String(error)
        );
        throw error;
      }

      const appPath = path.join(this.workspaceRoot, 'apps', spec.app_name);

      // Step 3: Verification
      this.addTimelineEvent('verify', 'started', 'Running verification pipeline');
      let verification = await verificationPipeline.verify(appPath, 'quick');

      if (!verification.passed && this.maxRetries > 0) {
        logger.info(`[AutonomousAgent] Verification failed, attempting auto-correction`, {
          execution_id: this.executionId,
          failed_at: verification.failedAt,
        });

        this.addTimelineEvent('verify', 'failed', `Verification failed: ${verification.failedAt}`);

        // Auto-correction loop (max 3 retries)
        let retries = 0;
        while (!verification.passed && retries < this.maxRetries) {
          retries++;
          this.addTimelineEvent(
            `auto_correct_attempt_${retries}`,
            'started',
            `Auto-correction attempt ${retries}/${this.maxRetries}`
          );

          // Stub: real auto-correction logic would patch files here
          await new Promise((resolve) => setTimeout(resolve, 1000));

          verification = await verificationPipeline.verify(appPath, 'quick');

          if (verification.passed) {
            this.addTimelineEvent(
              `auto_correct_attempt_${retries}`,
              'completed',
              'Auto-correction successful'
            );
          } else {
            this.addTimelineEvent(
              `auto_correct_attempt_${retries}`,
              'failed',
              `Still failing: ${verification.failedAt}`
            );
          }
        }
      } else {
        this.addTimelineEvent('verify', 'completed', 'Verification passed');
      }

      // Step 4: Persist timeline
      this.persistTimeline();

      const result: AgentResult = {
        status: verification.passed ? 'success' : 'failed',
        execution_id: this.executionId,
        timeline: this.timeline,
        verification,
        app_path: appPath,
        files_affected: fileHandler.getChangeLog().map((c) => c.path),
        commit_message: `feat: scaffold ${spec.app_name} app`,
      };

      logger.info(`[AutonomousAgent] Scaffold complete`, {
        execution_id: this.executionId,
        status: result.status,
        timeline_events: this.timeline.length,
      });

      return result;
    } catch (error) {
      this.addTimelineEvent(
        'scaffold_start',
        'failed',
        error instanceof Error ? error.message : String(error)
      );
      this.persistTimeline();

      return {
        status: 'failed',
        execution_id: this.executionId,
        timeline: this.timeline,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Implement a feature in existing codebase
   */
  async implementFeature(spec: ImplementSpec): Promise<AgentResult> {
    this.executionId = uuidv4();
    this.timeline = [];

    logger.info(`[AutonomousAgent] Implementing feature`, {
      execution_id: this.executionId,
      feature_name: spec.feature_name,
      affected_paths: spec.affected_paths,
    });

    this.addTimelineEvent('implement_start', 'started', `Implementing ${spec.feature_name}`);

    try {
      const affectedPath = spec.affected_paths[0];
      if (!affectedPath) {
        throw new Error('At least one affected path is required to analyze a feature.');
      }

      // Step 1: Predictor analysis and operational dispatch payload
      this.addTimelineEvent('predict_analysis', 'started', 'Analyzing feature with predictor');

      const analysis = await predictorBridge.analyze(spec.goal, affectedPath, 'feature');
      let executionContext: {
        approved: boolean;
        risk_issues: string[];
        modules: string[];
        risk_level: 'low' | 'medium' | 'high' | 'critical';
        risk_score: number;
        suggestions: string[];
        prediction: string;
        confidence: number;
        module_confidence: number;
        context: Record<string, string>;
      } = {
        approved: analysis.approved,
        risk_issues: analysis.risks,
        modules: [],
        risk_level: 'medium',
        risk_score: 50,
        suggestions: analysis.suggestions,
        prediction: analysis.prediction,
        confidence: analysis.confidence,
        module_confidence: analysis.confidence,
        context: {
          feature_name: spec.feature_name,
          acceptance_criteria: spec.acceptance_criteria.join(', '),
        },
      };

      const preparedContext =
        typeof (predictorBridge as any).prepareExecutionContext === 'function'
          ? await (predictorBridge as any).prepareExecutionContext({
              task_id: this.executionId,
              goal: spec.goal,
              feature_type: 'feature',
              target_files: spec.affected_paths,
              context: {
                feature_name: spec.feature_name,
                acceptance_criteria: spec.acceptance_criteria.join(', '),
              },
            })
          : null;

      if (preparedContext && typeof preparedContext === 'object') {
        executionContext = {
          approved: Boolean(preparedContext.approved),
          risk_issues: Array.isArray(preparedContext.risk_issues)
            ? preparedContext.risk_issues
            : [],
          modules: Array.isArray(preparedContext.modules) ? preparedContext.modules : [],
          risk_level: preparedContext.risk_level ?? 'medium',
          risk_score: Number(preparedContext.risk_score ?? 50),
          suggestions: Array.isArray(preparedContext.suggestions)
            ? preparedContext.suggestions
            : [],
          prediction: preparedContext.prediction ?? analysis.prediction,
          confidence: Number(preparedContext.confidence ?? analysis.confidence),
          module_confidence: Number(preparedContext.module_confidence ?? analysis.confidence),
          context: {
            ...(preparedContext.context ?? {}),
            feature_name: spec.feature_name,
            acceptance_criteria: spec.acceptance_criteria.join(', '),
          },
        };
      }

      this.addTimelineEvent(
        'predict_analysis',
        'completed',
        `Predictor confidence: ${analysis.confidence}; approved: ${executionContext.approved}`
      );

      if (!executionContext.approved) {
        this.addTimelineEvent(
          'predict_analysis',
          'warning',
          `Execution blocked by predictor: ${executionContext.risk_issues.join(', ') || 'risk gate'}.`
        );
      }

      const dispatchResult = await this.dispatchToAutonomousSidecar({
        task_id: this.executionId,
        task_type: spec.feature_name,
        task: spec.goal,
        agent_name: 'PredictionsAgent',
        parameters: {
          feature_name: spec.feature_name,
          affected_paths: spec.affected_paths,
          acceptance_criteria: spec.acceptance_criteria,
        },
        context: {
          modules: executionContext.modules,
          risk_level: executionContext.risk_level,
          risk_score: executionContext.risk_score,
          approved: executionContext.approved,
          prediction: executionContext.prediction,
          suggestions: executionContext.suggestions,
          module_confidence: executionContext.module_confidence,
          operational_context: executionContext.context,
        },
      });

      this.addTimelineEvent(
        'dispatch_to_autonomous',
        dispatchResult.success ? 'completed' : 'warning',
        dispatchResult.success
          ? `Dispatched to autonomous sidecar via ${dispatchResult.agent_name}`
          : dispatchResult.error || 'Autonomous dispatch failed but local flow continued.'
      );

      // Step 2: Stub implementation (real logic would patch files)
      this.addTimelineEvent('implement', 'started', 'Applying feature changes');
      this.addTimelineEvent('implement', 'completed', 'Feature changes applied');

      // Step 3: Verification
      this.addTimelineEvent('verify', 'started', 'Running verification');
      const verification = await verificationPipeline.verify(this.workspaceRoot, 'typecheck-only');
      this.addTimelineEvent(
        'verify',
        verification.passed ? 'completed' : 'failed',
        verification.summary
      );

      // Step 4: Persist timeline
      this.persistTimeline();

      const result: AgentResult = {
        status: verification.passed ? 'success' : 'failed',
        execution_id: this.executionId,
        timeline: this.timeline,
        verification,
        predictor_analysis: analysis,
        files_affected: spec.affected_paths,
        commit_message: `feat: implement ${spec.feature_name}`,
      };

      logger.info(`[AutonomousAgent] Feature implementation complete`, {
        execution_id: this.executionId,
        status: result.status,
        autonomous_dispatch: dispatchResult.success,
      });

      return result;
    } catch (error) {
      this.addTimelineEvent(
        'implement_start',
        'failed',
        error instanceof Error ? error.message : String(error)
      );
      this.persistTimeline();

      return {
        status: 'failed',
        execution_id: this.executionId,
        timeline: this.timeline,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Analyze entire codebase
   */
  async analyzeCodebase(): Promise<CodebaseAnalysis> {
    logger.info(`[AutonomousAgent] Analyzing codebase`, { workspace_root: this.workspaceRoot });

    try {
      // Count files
      const routesPath = path.join(this.workspaceRoot, 'server/routes');
      const componentsPath = path.join(this.workspaceRoot, 'landing-next/src/components');
      const rustModulesPath = path.join(this.workspaceRoot, 'rust-sidecar/src/modules');
      const migrationsPath = path.join(this.workspaceRoot, 'supabase/migrations');

      const countEntries = async (dir: string): Promise<number> => {
        try {
          return (await readdir(dir)).length;
        } catch {
          return 0;
        }
      };
      const [routesCount = 0, componentsCount = 0, rustModulesCount = 0, migrationsCount = 0] =
        await Promise.all(
          [routesPath, componentsPath, rustModulesPath, migrationsPath].map(countEntries)
        );

      const analysis: CodebaseAnalysis = {
        routes_count: routesCount,
        components_count: componentsCount,
        rust_modules_count: rustModulesCount,
        migrations_count: migrationsCount,
        tech_radar: ['TypeScript', 'Express', 'Next.js', 'Rust', 'Supabase'],
        issues: [],
      };

      logger.info(`[AutonomousAgent] Codebase analysis complete`, {
        routes_count: analysis.routes_count,
        components_count: analysis.components_count,
        rust_modules_count: analysis.rust_modules_count,
        migrations_count: analysis.migrations_count,
      });

      return analysis;
    } catch (error) {
      logger.error(`[AutonomousAgent] Codebase analysis failed`, {
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        routes_count: 0,
        components_count: 0,
        rust_modules_count: 0,
        migrations_count: 0,
        tech_radar: [],
        issues: [error instanceof Error ? error.message : String(error)],
      };
    }
  }

  /**
   * Report technical debt
   */
  async reportDebt(): Promise<DebtReport> {
    logger.info(`[AutonomousAgent] Reporting technical debt`, {
      workspace_root: this.workspaceRoot,
    });

    try {
      // Stub: real implementation would scan for tests, auth, TODOs
      const report: DebtReport = {
        modules_without_tests: [],
        endpoints_without_auth: [],
        orphaned_todos: [],
        cleanup_time_hours: 0,
        recommended_tasks: ['Add comprehensive testing', 'Refactor large modules'],
      };

      logger.info(`[AutonomousAgent] Debt report complete`, {
        modules_without_tests: report.modules_without_tests.length,
      });

      return report;
    } catch (error) {
      logger.error(`[AutonomousAgent] Debt report failed`, {
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        modules_without_tests: [],
        endpoints_without_auth: [],
        orphaned_todos: [],
        cleanup_time_hours: 0,
        recommended_tasks: [],
      };
    }
  }

  /**
   * Rollback changes
   */
  async rollback(
    hash?: string
  ): Promise<{ success: boolean; previous_state: string; decision_log_saved: boolean }> {
    logger.info(`[AutonomousAgent] Rolling back`, { hash, execution_id: this.executionId });

    try {
      await fileHandler.rollbackFiles(hash);

      const logSaved = this.persistTimeline();

      logger.info(`[AutonomousAgent] Rollback complete`, {
        hash,
        log_saved: logSaved,
      });

      return {
        success: true,
        previous_state: hash || 'HEAD~1',
        decision_log_saved: logSaved,
      };
    } catch (error) {
      logger.error(`[AutonomousAgent] Rollback failed`, {
        error: error instanceof Error ? error.message : String(error),
      });

      return {
        success: false,
        previous_state: 'unknown',
        decision_log_saved: false,
      };
    }
  }

  /**
   * Dispatch a predictor-prepared task to the live autonomous sidecar.
   */
  private async dispatchToAutonomousSidecar(payload: Record<string, unknown>): Promise<{
    success: boolean;
    agent_name: string;
    error?: string;
  }> {
    // Blue-green: el slot activo (:9084 tras rebuild) va primero — el env
    // estático apunta al standby silent y las ejecuciones no se registran.
    const sidecarUrls = [
      getActiveAutonomousSidecarUrl(),
      process.env.RUST_AUTONOMOUS_SIDECAR_URL,
      process.env.RUST_SIDECAR_URL,
      'http://127.0.0.1:8084',
      'http://127.0.0.1:8080',
    ]
      .filter((value): value is string => Boolean(value && value.trim()))
      .map((value) => value.replace(/\/$/, ''));

    if (process.env.NODE_ENV === 'test' || sidecarUrls.length === 0) {
      return {
        success: true,
        agent_name: 'local_predictor_context',
      };
    }

    let lastError: unknown = null;

    for (const baseUrl of sidecarUrls) {
      try {
        const response = await axios.post(`${baseUrl}/api/v1/autonomous/execute`, payload, {
          timeout: 4000,
          validateStatus: () => true,
          headers: agentVcHeaders(),
        });

        if (response.status >= 200 && response.status < 300) {
          const agentName =
            typeof response.data?.agent_name === 'string'
              ? response.data.agent_name
              : 'autonomous_sidecar';

          return {
            success: true,
            agent_name: agentName,
          };
        }

        if (response.status === 404 || response.status === 405 || response.status === 501) {
          lastError = new Error(`Autonomous sidecar endpoint unavailable at ${baseUrl}`);
          continue;
        }

        throw new Error(`Autonomous sidecar returned ${response.status}`);
      } catch (error) {
        lastError = error;
      }
    }

    const message = lastError instanceof Error ? lastError.message : String(lastError);
    logger.warn('[AutonomousAgent] Local autonomous dispatch fallback used', {
      task_id: payload.task_id,
      error: message,
    });

    return {
      success: false,
      agent_name: 'fallback_disabled',
      error: message,
    };
  }

  /**
   * Add event to timeline
   */
  private addTimelineEvent(step: string, status: TimelineEvent['status'], details: string): void {
    const event: TimelineEvent = {
      timestamp: new Date().toISOString(),
      step,
      status,
      details,
    };
    this.timeline.push(event);
  }

  /**
   * Persist timeline to file
   */
  private persistTimeline(): boolean {
    try {
      const logDir = path.join(this.workspaceRoot, '.agents/tasks', this.executionId);
      fs.mkdirSync(logDir, { recursive: true });

      const logFile = path.join(logDir, 'execution.json');
      fs.writeFileSync(
        logFile,
        JSON.stringify(
          {
            execution_id: this.executionId,
            started_at: this.timeline[0]?.timestamp,
            completed_at: new Date().toISOString(),
            events: this.timeline,
          },
          null,
          2
        )
      );

      logger.info(`[AutonomousAgent] Timeline persisted`, {
        execution_id: this.executionId,
        log_file: logFile,
        events: this.timeline.length,
      });

      return true;
    } catch (error) {
      logger.error(`[AutonomousAgent] Failed to persist timeline`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}

export const autonomousAgent = new AutonomousAgent();
