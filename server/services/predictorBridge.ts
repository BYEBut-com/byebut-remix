/**
 * Predictor Bridge Service
 *
 * Integration with Rust Prediction Engine for code analysis.
 *
 * Timeout: 500ms (graceful fallback if Rust sidecar unreachable)
 * Never blocks main flow - always returns response or fallback.
 */

import axios, { AxiosError } from 'axios';
import { logger } from './logger.js';

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';
const PREDICTOR_TIMEOUT_MS = 500;

export interface PredictorResponse {
  prediction: string;
  confidence: number; // 0.0 to 1.0
  risks: string[];
  suggestions: string[];
  approved: boolean;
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
      const response = await axios.post(
        `${RUST_SIDECAR_URL}/api/v1/predictions/analyze`,
        {
          code: codeProposal,
          context: {
            module_path: modulePath,
            feature_type: featureType,
          },
        },
        { timeout: PREDICTOR_TIMEOUT_MS }
      );

      const result: PredictorResponse = {
        prediction: response.data?.prediction || '',
        confidence: response.data?.confidence || 0,
        risks: response.data?.risks || [],
        suggestions: response.data?.suggestions || [],
        approved: response.data?.approved !== false,
      };

      const duration = Date.now() - startTime;
      logger.info(`[PredictorBridge] Analysis complete`, {
        module_path: modulePath,
        confidence: result.confidence,
        risks_count: result.risks.length,
        duration_ms: duration,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      // Graceful fallback on timeout or error
      logger.warn(`[PredictorBridge] Analysis timeout/failed - returning fallback`, {
        module_path: modulePath,
        error: error instanceof Error ? error.message : String(error),
        duration_ms: duration,
      });

      return {
        prediction: '',
        confidence: 0,
        risks: [],
        suggestions: [],
        approved: true, // Allow to proceed on Rust unavailable
      };
    }
  }

  /**
   * Suggest modules based on goal and context
   */
  async suggestModules(goal: string, context: Record<string, string>): Promise<ModulePrediction> {
    const startTime = Date.now();

    logger.info(`[PredictorBridge] Suggesting modules`, {
      goal: goal.slice(0, 100), // Log first 100 chars
      context_keys: Object.keys(context),
    });

    try {
      const response = await axios.post(
        `${RUST_SIDECAR_URL}/api/v1/predictions/suggest-modules`,
        {
          goal,
          context,
        },
        { timeout: PREDICTOR_TIMEOUT_MS }
      );

      const result: ModulePrediction = {
        modules: response.data?.modules || [],
        confidence: response.data?.confidence || 0,
        rationale: response.data?.rationale || '',
      };

      const duration = Date.now() - startTime;
      logger.info(`[PredictorBridge] Module suggestion complete`, {
        modules_suggested: result.modules.length,
        confidence: result.confidence,
        duration_ms: duration,
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;

      logger.warn(`[PredictorBridge] Module suggestion timeout/failed`, {
        goal: goal.slice(0, 50),
        error: error instanceof Error ? error.message : String(error),
        duration_ms: duration,
      });

      // Fallback: return empty suggestion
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
      const response = await axios.post(
        `${RUST_SIDECAR_URL}/api/v1/predictions/assess-risk`,
        {
          code,
          feature_type: featureType,
        },
        { timeout: PREDICTOR_TIMEOUT_MS }
      );

      const result: RiskAssessment = {
        risk_level: response.data?.risk_level || 'medium',
        score: response.data?.score || 50,
        issues: response.data?.issues || [],
        recommendations: response.data?.recommendations || [],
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

      // Fallback: return medium risk
      return {
        risk_level: 'medium',
        score: 50,
        issues: [],
        recommendations: [],
      };
    }
  }

  /**
   * Health check for predictor engine
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await axios.get(`${RUST_SIDECAR_URL}/api/v1/predictions/health`, {
        timeout: 1000,
      });
      return response.status === 200;
    } catch (error) {
      logger.warn(`[PredictorBridge] Health check failed`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}

export const predictorBridge = new PredictorBridge();
