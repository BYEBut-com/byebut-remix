/**
 * Predictions Integration Service - Connects 7 prediction engines to app generation
 *
 * Integrates the 7 Rust prediction engines into the app generation flow:
 * - CodeAnalysisAgent: Analyzes code quality and patterns
 * - PredictionsAgent: Predicts performance and bottlenecks
 * - InsightsAgent: Provides architectural insights
 * - WorkflowAgent: Optimizes development workflow
 * - CreativityAgent: Suggests creative improvements
 * - TechnologyAgent: Recommends technology choices
 * - MarketAgent: Analyzes market fit and trends
 */

import { logger } from './logger.js';

export interface PredictionEngine {
  name: string;
  description: string;
  enabled: boolean;
}

export interface PredictionRequest {
  app_id: string;
  blueprint: any; // AppBlueprint from generatorEngine
  generated_files: Record<string, string>;
}

export interface PredictionResult {
  engine: string;
  confidence: number; // 0.0 to 1.0
  insights: string[];
  suggestions: string[];
  warnings: string[];
  metrics: Record<string, number>;
}

export interface PredictionsAnalysis {
  app_id: string;
  timestamp: string;
  engines: PredictionResult[];
  overall_confidence: number;
  total_suggestions: number;
  total_warnings: number;
  prioritized_actions: string[];
}

/**
 * Predictions Integration Manager
 */
export class PredictionsIntegrationManager {
  private rustSidecarUrl: string;
  private engines: PredictionEngine[] = [
    {
      name: 'code_analysis',
      description: 'Analyzes code quality, complexity, and patterns',
      enabled: true,
    },
    {
      name: 'predictions',
      description: 'Predicts performance and bottlenecks',
      enabled: true,
    },
    {
      name: 'insights',
      description: 'Provides architectural insights',
      enabled: true,
    },
    {
      name: 'workflow',
      description: 'Optimizes development workflow',
      enabled: true,
    },
    {
      name: 'creativity',
      description: 'Suggests creative improvements',
      enabled: true,
    },
    {
      name: 'technology',
      description: 'Recommends technology choices',
      enabled: true,
    },
    {
      name: 'market',
      description: 'Analyzes market fit and trends',
      enabled: true,
    },
  ];

  constructor() {
    this.rustSidecarUrl = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';
  }

  /**
   * Run all prediction engines on a generated app
   */
  async analyzeApp(request: PredictionRequest): Promise<PredictionsAnalysis> {
    const { app_id, blueprint, generated_files } = request;
    const startTime = Date.now();

    logger.info(
      `[PredictionsIntegration] Analyzing app ${app_id} with ${this.engines.length} engines`
    );

    const results: PredictionResult[] = [];
    let totalSuggestions = 0;
    let totalWarnings = 0;

    // Run each prediction engine
    for (const engine of this.engines) {
      if (!engine.enabled) {
        continue;
      }

      try {
        const result = await this.runEngine(engine.name, app_id, blueprint, generated_files);
        results.push(result);
        totalSuggestions += result.suggestions.length;
        totalWarnings += result.warnings.length;

        logger.info(
          `[PredictionsIntegration] Engine ${engine.name} completed with confidence ${result.confidence}`
        );
      } catch (error) {
        logger.error(`[PredictionsIntegration] Engine ${engine.name} failed:`, error);
        // Add placeholder result for failed engine
        results.push({
          engine: engine.name,
          confidence: 0.0,
          insights: [`Engine failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
          suggestions: [],
          warnings: [`Prediction engine ${engine.name} failed to run`],
          metrics: {},
        });
      }
    }

    // Calculate overall confidence
    const overallConfidence =
      results.length > 0 ? results.reduce((sum, r) => sum + r.confidence, 0) / results.length : 0.0;

    // Prioritize actions based on confidence and severity
    const prioritizedActions = this.prioritizeActions(results);

    const duration = Date.now() - startTime;

    const analysis: PredictionsAnalysis = {
      app_id,
      timestamp: new Date().toISOString(),
      engines: results,
      overall_confidence: overallConfidence,
      total_suggestions: totalSuggestions,
      total_warnings: totalWarnings,
      prioritized_actions: prioritizedActions,
    };

    logger.info(
      `[PredictionsIntegration] Analysis completed in ${duration}ms with ${overallConfidence.toFixed(2)} confidence`
    );
    return analysis;
  }

  /**
   * Run a single prediction engine
   */
  private async runEngine(
    engineName: string,
    app_id: string,
    blueprint: any,
    generated_files: Record<string, string>
  ): Promise<PredictionResult> {
    // Call Rust Sidecar prediction endpoint
    const url = `${this.rustSidecarUrl}/api/v1/predictions/${engineName}/analyze`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        app_id,
        blueprint,
        generated_files,
      }),
    });

    if (!response.ok) {
      throw new Error(`Prediction engine ${engineName} returned ${response.status}`);
    }

    const data = await response.json();
    return data as PredictionResult;
  }

  /**
   * Prioritize actions based on confidence and severity
   */
  private prioritizeActions(results: PredictionResult[]): string[] {
    const actions: { action: string; priority: number }[] = [];

    for (const result of results) {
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

    // Sort by priority (descending)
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
   * Apply security improvements
   */
  private applySecurityImprovements(files: Record<string, string>): Record<string, string> {
    const improved = { ...files };

    // Add rate limiting to API routes
    for (const [filepath, content] of Object.entries(files)) {
      if (filepath.includes('route.ts') || filepath.includes('api/')) {
        if (!content.includes('rate limit')) {
          improved[filepath] = content.replace(
            /import/,
            'import rateLimit from "express-rate-limit";\nimport'
          );
          improved[filepath] = content.replace(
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
}

// Singleton instance
let predictionsIntegrationManagerInstance: PredictionsIntegrationManager | null = null;

export function getPredictionsIntegrationManager(): PredictionsIntegrationManager {
  if (!predictionsIntegrationManagerInstance) {
    predictionsIntegrationManagerInstance = new PredictionsIntegrationManager();
  }
  return predictionsIntegrationManagerInstance;
}
