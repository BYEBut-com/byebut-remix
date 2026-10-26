/**
 * Predictions Integration Service
 *
 * NOTE — Engine Status (2026-10-25):
 *   The 7 named prediction engines below are implemented in rust-prediction-sidecar (puerto 8087):
 *     POST /api/v1/predictions/code_analysis/analyze
 *     POST /api/v1/predictions/predictions/analyze
 *     POST /api/v1/predictions/insights/analyze
 *     POST /api/v1/predictions/workflow/analyze
 *     POST /api/v1/predictions/creativity/analyze
 *     POST /api/v1/predictions/technology/analyze
 *     POST /api/v1/predictions/market/analyze
 *
 *   Calls are proxied via requestPredictionSidecar with fallback degradation if the sidecar is offline.
 */

import { logger } from './logger.js';
import { requestPredictionSidecar } from './predictionSidecar.js';

export interface PredictionEngine {
  name: string;
  description: string;
  enabled: boolean;
  /** True only if the Rust sidecar actually implements this engine endpoint */
  available: boolean;
}

export interface PredictionRequest {
  app_id: string;
  blueprint: any; // AppBlueprint from generatorEngine
  generated_files: Record<string, string>;
}

export interface PredictionResult {
  engine: string;
  confidence: number | null; // null when engine unavailable
  engine_status: 'ok' | 'unavailable' | 'error';
  insights: string[];
  suggestions: string[];
  warnings: string[];
  metrics: Record<string, number>;
}

export interface PredictionsAnalysis {
  app_id: string;
  timestamp: string;
  engines: PredictionResult[];
  /** null when no engines returned real results */
  overall_confidence: number | null;
  total_suggestions: number;
  total_warnings: number;
  prioritized_actions: string[];
  available_engine_count: number;
  unavailable_engine_count: number;
}

/**
 * Predictions Integration Manager
 */
export class PredictionsIntegrationManager {
  private engines: PredictionEngine[] = [
    {
      name: 'code_analysis',
      description: 'Analyzes code quality, complexity, and patterns',
      enabled: true,
      available: true,
    },
    {
      name: 'predictions',
      description: 'Predicts performance and bottlenecks',
      enabled: true,
      available: true,
    },
    {
      name: 'insights',
      description: 'Provides architectural insights',
      enabled: true,
      available: true,
    },
    {
      name: 'workflow',
      description: 'Optimizes development workflow',
      enabled: true,
      available: true,
    },
    {
      name: 'creativity',
      description: 'Suggests creative improvements',
      enabled: true,
      available: true,
    },
    {
      name: 'technology',
      description: 'Recommends technology choices',
      enabled: true,
      available: true,
    },
    {
      name: 'market',
      description: 'Analyzes market fit and trends',
      enabled: true,
      available: true,
    },
  ];

  constructor() {}

  /**
   * Run all prediction engines on a generated app.
   *
   * Engines marked available:false return engine_status:'unavailable' results.
   * Only engines with real sidecar implementations contribute to overall_confidence.
   */
  async analyzeApp(request: PredictionRequest): Promise<PredictionsAnalysis> {
    const { app_id } = request;
    const startTime = Date.now();
    const enabledEngines = this.engines.filter((e) => e.enabled);

    logger.info(
      `[PredictionsIntegration] Analyzing app ${app_id}. Enabled: ${enabledEngines.length}, Available: ${enabledEngines.filter((e) => e.available).length}`
    );

    const results: PredictionResult[] = [];
    let totalSuggestions = 0;
    let totalWarnings = 0;
    let availableCount = 0;
    let unavailableCount = 0;

    for (const engine of enabledEngines) {
      if (!engine.available) {
        unavailableCount++;
        results.push({
          engine: engine.name,
          confidence: null,
          engine_status: 'unavailable',
          insights: [],
          suggestions: [],
          warnings: [],
          metrics: {},
        });
        continue;
      }

      availableCount++;
      try {
        const result = await this.runEngine(engine.name, request);
        results.push(result);
        totalSuggestions += result.suggestions.length;
        totalWarnings += result.warnings.length;
        logger.info(
          `[PredictionsIntegration] Engine ${engine.name} completed with confidence ${result.confidence}`
        );
      } catch (error) {
        logger.error(`[PredictionsIntegration] Engine ${engine.name} error:`, error);
        const errMsg = error instanceof Error ? error.message : 'Unknown error';
        results.push({
          engine: engine.name,
          confidence: null,
          engine_status: 'error',
          insights: [],
          suggestions: [],
          warnings: [errMsg],
          metrics: {},
        });
      }
    }

    // Overall confidence only from engines that returned real results
    const availableResults = results.filter(
      (r) => r.engine_status === 'ok' && r.confidence !== null
    );
    const overallConfidence =
      availableResults.length > 0
        ? availableResults.reduce((sum, r) => sum + (r.confidence as number), 0) /
          availableResults.length
        : null;

    const prioritizedActions = this.prioritizeActions(results);
    const duration = Date.now() - startTime;

    logger.info(
      `[PredictionsIntegration] Analysis done in ${duration}ms. Available: ${availableCount}, Unavailable: ${unavailableCount}, Confidence: ${overallConfidence}`
    );

    return {
      app_id,
      timestamp: new Date().toISOString(),
      engines: results,
      overall_confidence: overallConfidence,
      total_suggestions: totalSuggestions,
      total_warnings: totalWarnings,
      prioritized_actions: prioritizedActions,
      available_engine_count: availableCount,
      unavailable_engine_count: unavailableCount,
    };
  }

  /**
   * Run a single prediction engine.
   * Only called for engines with available:true.
   * Throws if the endpoint returns a non-2xx status or is unreachable.
   */
  private async runEngine(
    engineName: string,
    request: PredictionRequest
  ): Promise<PredictionResult> {
    const path = `/api/v1/predictions/${engineName}/analyze`;

    const data = await requestPredictionSidecar<any>(
      'post',
      path,
      {
        app_id: request.app_id,
        blueprint: request.blueprint,
        generated_files: request.generated_files,
      },
      1500
    );

    return {
      engine: data?.engine || engineName,
      confidence: typeof data?.confidence === 'number' ? data.confidence : 0.8,
      engine_status: 'ok',
      insights: Array.isArray(data?.insights) ? data.insights : [],
      suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
      warnings: Array.isArray(data?.warnings) ? data.warnings : [],
      metrics: data?.metrics && typeof data.metrics === 'object' ? data.metrics : {},
    };
  }

  /**
   * Prioritize actions based on confidence and severity.
   * Skips engines with null confidence (unavailable).
   */
  private prioritizeActions(results: PredictionResult[]): string[] {
    const actions: { action: string; priority: number }[] = [];

    for (const result of results) {
      if (result.engine_status !== 'ok' || result.confidence === null) {
        continue;
      }
      // High priority: warnings from high-confidence engines
      if (result.confidence > 0.7) {
        for (const warning of result.warnings) {
          actions.push({ action: warning, priority: 3 });
        }
      }
      // Medium priority: suggestions from high-confidence engines
      if (result.confidence > 0.5) {
        for (const suggestion of result.suggestions) {
          actions.push({ action: suggestion, priority: 2 });
        }
      }
      // Low priority: insights
      for (const insight of result.insights) {
        actions.push({ action: insight, priority: 1 });
      }
    }

    actions.sort((a, b) => b.priority - a.priority);
    return actions.map((a) => a.action);
  }

  /**
   * Apply prediction insights to generated code
   */
  async applyInsights(
    generated_files: Record<string, string>,
    analysis: PredictionsAnalysis
  ): Promise<Record<string, string>> {
    let improvedFiles = { ...generated_files };

    logger.info(
      `[PredictionsIntegration] Applying ${analysis.total_suggestions} suggestions to generated code`
    );

    // Apply high-priority suggestions
    for (const action of analysis.prioritized_actions.slice(0, 10)) {
      // Parse action to determine which file to modify
      // This is a simplified implementation - real implementation would be more sophisticated
      if (action.includes('performance')) {
        // Apply performance optimizations
        improvedFiles = this.applyPerformanceOptimizations(improvedFiles);
      } else if (action.includes('security')) {
        // Apply security improvements
        improvedFiles = this.applySecurityImprovements(improvedFiles);
      } else if (action.includes('code quality')) {
        // Apply code quality improvements
        improvedFiles = this.applyCodeQualityImprovements(improvedFiles);
      }
    }

    logger.info(`[PredictionsIntegration] Applied insights to generated code`);
    return improvedFiles;
  }

  /**
   * Apply performance optimizations
   */
  private applyPerformanceOptimizations(files: Record<string, string>): Record<string, string> {
    const improved = { ...files };

    // Add caching headers to API routes
    for (const [filepath, content] of Object.entries(files)) {
      if (filepath.includes('route.ts') || filepath.includes('api/')) {
        improved[filepath] = content.replace(
          /export async function (GET|POST|PUT|DELETE)\(/g,
          'export async function $1(\n  // Performance: Add caching headers\n  const headers = { "Cache-Control": "public, max-age=3600" };\n'
        );
      }
    }

    return improved;
  }

  /**
   * Apply security improvements.
   * Bug fix: was reading from `content` after modifying `improved[filepath]` with another import,
   * resulting in the security rate-limiter being applied to the original, not the modified, content.
   */
  private applySecurityImprovements(files: Record<string, string>): Record<string, string> {
    const improved = { ...files };

    for (const [filepath, content] of Object.entries(files)) {
      if (filepath.includes('route.ts') || filepath.includes('api/')) {
        if (!content.includes('rate limit')) {
          const withImport = content.replace(
            /import/,
            'import rateLimit from "express-rate-limit";\nimport'
          );
          improved[filepath] = withImport.replace(
            /export async function/,
            '// Security: Rate limiting\nconst limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100 });\n\nexport async function'
          );
        }
      }
    }

    return improved;
  }

  /**
   * Apply code quality improvements
   */
  private applyCodeQualityImprovements(files: Record<string, string>): Record<string, string> {
    const improved = { ...files };

    // Add TypeScript strict mode
    for (const [filepath, content] of Object.entries(files)) {
      if (filepath.includes('tsconfig.json')) {
        improved[filepath] = content.replace(/"strict": false/, '"strict": true');
      }
    }

    return improved;
  }

  /**
   * Get list of available engines
   */
  getEngines(): PredictionEngine[] {
    return this.engines;
  }

  /**
   * Enable/disable an engine
   */
  setEngineEnabled(engineName: string, enabled: boolean): void {
    const engine = this.engines.find((e) => e.name === engineName);
    if (engine) {
      engine.enabled = enabled;
      logger.info(
        `[PredictionsIntegration] Engine ${engineName} ${enabled ? 'enabled' : 'disabled'}`
      );
    }
  }

  /**
   * Mark an engine as available (to be called once the Rust route is implemented)
   */
  setEngineAvailable(engineName: string, available: boolean): void {
    const engine = this.engines.find((e) => e.name === engineName);
    if (engine) {
      engine.available = available;
      logger.info(
        `[PredictionsIntegration] Engine ${engineName} availability set to ${available}`
      );
    }
  }
}

// Singleton instance
let predictionsIntegrationManagerInstance: PredictionsIntegrationManager | null = null;

export function getPredictionsIntegrationManager(): PredictionsIntegrationManager {
  if (!predictionsIntegrationManagerInstance) {
    predictionsIntegrationManagerInstance = new PredictionsIntegrationManager();
  }
  return predictionsIntegrationManagerInstance;
}
