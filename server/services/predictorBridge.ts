/**
 * Predictor Bridge Service
 *
 * Integration with Rust Prediction Engine for code analysis.
 *
 * Timeout: 500ms (graceful fallback if Rust sidecar unreachable)
 * Never blocks main flow - always returns response or fallback.
 */

import { logger } from './logger.js';
import { requestPredictionSidecar } from './predictionSidecar.js';

const PREDICTOR_TIMEOUT_MS = 500;

export interface PredictorResponse {
  prediction: string;
  confidence: number; // 0.0 to 1.0
  risks: string[];
  suggestions: string[];
  approved: boolean;
  /** false when the Rust sidecar was unreachable; true when the sidecar responded */
  sidecar_available: boolean;
}

/** Detailed result returned by each prediction engine */
export interface EngineAnalyzeResult {
  engine: string;
  confidence: number;
  insights: string[];
  suggestions: string[];
  warnings: string[];
  metrics: Record<string, number>;
}

export interface ModulePrediction {
  modules: string[];
  confidence: number;
  rationale: string;
}

export interface RiskAssessment {
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  score: number; // 0-100
  issues: string[];
  recommendations: string[];
}

export interface PredictorExecutionContext {
  task_id: string;
  goal: string;
  feature_type: string;
  target_files: string[];
  modules: string[];
  module_confidence: number;
  risk_level: RiskAssessment['risk_level'];
  risk_score: number;
  risk_issues: string[];
  recommendations: string[];
  approved: boolean;
  prediction: string;
  suggestions: string[];
  confidence: number;
  context: Record<string, string>;
  created_at: string;
}

export class PredictorBridge {
  /**
   * Analyze code proposal for risks and suggestions
   *
   * Timeout: 500ms — fallback if Rust unavailable
   */
  async analyze(
    codeProposal: string,
    modulePath: string,
    featureType: string
  ): Promise<PredictorResponse> {
    const startTime = Date.now();

    logger.info(`[PredictorBridge] Analyzing code proposal`, {
      module_path: modulePath,
      feature_type: featureType,
      code_length: codeProposal.length,
    });

    try {
      const response = await requestPredictionSidecar<any>(
        'post',
        '/api/v1/predictions/analyze',
        {
          code: codeProposal,
          context: {
            module_path: modulePath,
            feature_type: featureType,
          },
        },
        PREDICTOR_TIMEOUT_MS
      );

      return {
        prediction: response?.prediction || '',
        confidence: typeof response?.confidence === 'number' ? response.confidence : 0,
        risks: Array.isArray(response?.risks) ? response.risks : [],
        suggestions: Array.isArray(response?.suggestions) ? response.suggestions : [],
        approved: response?.approved !== false,
        sidecar_available: true,
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      logger.warn(`[PredictorBridge] Analysis timeout/failed - sidecar unavailable`, {
        module_path: modulePath,
        error: error instanceof Error ? error.message : String(error),
        duration_ms: duration,
      });

      // Caller must treat sidecar_available:false as "analysis not performed",
      // NOT as "no risks found". The approved field is intentionally false here
      // so autonomous dispatch must explicitly decide whether to proceed without analysis.
      return {
        prediction: '',
        confidence: 0,
        risks: [],
        suggestions: [],
        approved: false,
        sidecar_available: false,
      };
    }
  }

  /**
   * Suggest modules based on goal and context
   */
  async suggestModules(goal: string, context: Record<string, string>): Promise<ModulePrediction> {
    const startTime = Date.now();

    logger.info(`[PredictorBridge] Suggesting modules`, {
      goal: goal.slice(0, 100),
      context_keys: Object.keys(context),
    });

    try {
      const response = await requestPredictionSidecar<any>(
        'post',
        '/api/v1/predictions/suggest-modules',
        {
          goal,
          context,
        },
        PREDICTOR_TIMEOUT_MS
      );

      return {
        modules: Array.isArray(response?.modules) ? response.modules : [],
        confidence: typeof response?.confidence === 'number' ? response.confidence : 0,
        rationale: response?.rationale || '',
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      logger.warn(`[PredictorBridge] Module suggestion timeout/failed`, {
        goal: goal.slice(0, 50),
        error: error instanceof Error ? error.message : String(error),
        duration_ms: duration,
      });

      return {
        modules: [],
        confidence: 0,
        rationale: 'Predictor unavailable',
      };
    }
  }

  /**
   * Assess risk level of code changes
   */
  async assessRisk(code: string, featureType: string): Promise<RiskAssessment> {
    const startTime = Date.now();

    logger.info(`[PredictorBridge] Assessing risk`, {
      feature_type: featureType,
      code_length: code.length,
    });

    try {
      const response = await requestPredictionSidecar<any>(
        'post',
        '/api/v1/predictions/assess-risk',
        {
          code,
          feature_type: featureType,
        },
        PREDICTOR_TIMEOUT_MS
      );

      const result: RiskAssessment = {
        risk_level: response?.risk_level || 'medium',
        score: response?.score || 50,
        issues: response?.issues || [],
        recommendations: response?.recommendations || [],
      };

      const duration = Date.now() - startTime;
      logger.info(`[PredictorBridge] Risk assessment complete`, {
        feature_type: featureType,
        risk_level: result.risk_level,
        score: result.score,
        duration_ms: duration,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      logger.warn(`[PredictorBridge] Risk assessment timeout/failed`, {
        feature_type: featureType,
        error: error instanceof Error ? error.message : String(error),
        duration_ms: duration,
      });

      // Return a clearly-marked unavailable result; callers must NOT treat this as "medium risk confirmed"
      return {
        risk_level: 'medium',
        score: -1, // sentinel: -1 means "not computed"
        issues: [],
        recommendations: ['Risk assessment unavailable — sidecar unreachable'],
      };
    }
  }

  /**
   * Analyze code using a specific prediction engine (e.g., code_analysis, predictions, insights, etc.).
   * Returns the detailed EngineAnalyzeResult as defined by the Rust sidecar.
   */
  async analyzeEngine(
    engine: string,
    request: { code?: string; generated_files?: Record<string, string> }
  ): Promise<EngineAnalyzeResult> {
    const startTime = Date.now();
    const endpoint = `/api/v1/predictions/${engine}/analyze`;
    try {
      const response = await requestPredictionSidecar<any>(
        'post',
        endpoint,
        request,
        PREDICTOR_TIMEOUT_MS
      );
      // The sidecar returns fields matching EngineAnalyzeResult; we forward them directly.
      return {
        engine: response?.engine ?? engine,
        confidence: typeof response?.confidence === 'number' ? response.confidence : 0,
        insights: Array.isArray(response?.insights) ? response.insights : [],
        suggestions: Array.isArray(response?.suggestions) ? response.suggestions : [],
        warnings: Array.isArray(response?.warnings) ? response.warnings : [],
        metrics:
          typeof response?.metrics === 'object' && response?.metrics !== null
            ? response.metrics
            : {},
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.warn(`[PredictorBridge] Engine analysis timeout/failed for ${engine}`, {
        engine,
        error: error instanceof Error ? error.message : String(error),
        duration_ms: duration,
      });
      // Return a fallback result indicating unavailability.
      return {
        engine,
        confidence: 0,
        insights: [],
        suggestions: [],
        warnings: [],
        metrics: {},
      };
    }
  }

  /**
   * Build the operational payload used by autonomous dispatch.
   * This unifies prediction, module recommendation, and risk gating before execution.
   */
  async prepareExecutionContext(input: {
    task_id: string;
    goal: string;
    feature_type: string;
    target_files?: string[];
    context?: Record<string, string>;
  }): Promise<PredictorExecutionContext> {
    const targetFiles =
      input.target_files && input.target_files.length > 0 ? input.target_files : ['workspace'];

    const executionContext = {
      ...(input.context ?? {}),
      feature_type: input.feature_type,
      target_files: targetFiles.join(','),
    };

    const [analysis, modulePrediction, riskAssessment] = await Promise.all([
      this.analyze(input.goal, targetFiles[0] || 'workspace', input.feature_type),
      this.suggestModules(input.goal, executionContext),
      this.assessRisk(input.goal, input.feature_type),
    ]);

    const approved = analysis.approved && riskAssessment.risk_level !== 'critical';
    const confidence =
      Number.isFinite(analysis.confidence) && Number.isFinite(modulePrediction.confidence)
        ? (analysis.confidence + modulePrediction.confidence) / 2
        : Math.max(analysis.confidence, modulePrediction.confidence);

    return {
      task_id: input.task_id,
      goal: input.goal,
      feature_type: input.feature_type,
      target_files: targetFiles,
      modules: modulePrediction.modules,
      module_confidence: modulePrediction.confidence,
      risk_level: riskAssessment.risk_level,
      risk_score: riskAssessment.score,
      risk_issues: riskAssessment.issues,
      recommendations: riskAssessment.recommendations,
      approved,
      prediction: analysis.prediction,
      suggestions: [...analysis.suggestions, ...riskAssessment.recommendations],
      confidence,
      context: executionContext,
      created_at: new Date().toISOString(),
    };
  }

  /**
   * Health check for predictor engine.
   * Calls GET /health (not /api/v1/predictions/health which does not exist).
   */
  async healthCheck(): Promise<boolean> {
    try {
      await requestPredictionSidecar<any>('get', '/health', undefined, 1000);
      return true;
    } catch (error) {
      logger.warn(`[PredictorBridge] Health check failed`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}

export const predictorBridge = new PredictorBridge();
