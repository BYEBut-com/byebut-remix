/**
 * Studio Routes — generador full-stack por lenguaje natural.
 *
 * POST /api/v1/studio/interpret  — prompt NL → AppBlueprint (sin generar)
 * POST /api/v1/studio/generate  — prompt NL → app completa (generateFromBlueprint + advanced + verify/repair)
 * GET  /api/v1/studio/capabilities — whitelist de capabilities + config del LLM
 *
 * MOTOR PROPIO: PromptInterpreter (Ollama local) → GeneratorEngine (determinista)
 * → AdvancedGeneratorIntegration → verificationPipeline → llmRepairLoop.
 * LLM externo nunca está en runtime; todo corre local (Ollama).
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { GeneratorEngine, type AppBlueprint } from '../services/generatorEngine.js';
import { interpretPrompt } from '../services/promptInterpreter.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import {
  getAdvancedGeneratorIntegration,
  type AdvancedGenerationConfig,
} from '../services/advancedGeneratorIntegration.js';
import { getPredictionsIntegrationManager } from '../services/predictionsIntegration.js';
import { generatedAppsCache } from './generator.js';

export const studioRouter = Router();

const BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087';

/** Best-effort: feed the knowledge battery with every studio generation. */
async function recordBattery(entry: Record<string, unknown>): Promise<void> {
  try {
    await fetch(`${BATTERY_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain: 'studio',
        confidence: 0.8,
        source: 'studio_pipeline',
        ...entry,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // battery is best-effort; never block generation
  }
}

// ---------------------------------------------------------------------------
// GET /capabilities — what the engine can build (for UI dropdowns)
// ---------------------------------------------------------------------------
studioRouter.get('/capabilities', requireAdmin, (_req: Request, res: Response) => {
  res.json({
    capabilities: GeneratorEngine.getSupportedCapabilityIds(),
    llm: {
      url: process.env.OLLAMA_URL || 'http://localhost:11434',
      model: process.env.STUDIO_LLM_MODEL || 'qwen2.5-coder:7b',
      repair_model: process.env.STUDIO_REPAIR_MODEL || 'qwen2.5-coder:7b',
    },
  });
});

// ---------------------------------------------------------------------------
// POST /interpret — dry-run: prompt → blueprint, nothing generated
// ---------------------------------------------------------------------------
studioRouter.post('/interpret', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { prompt, region, style } = req.body || {};
    if (typeof prompt !== 'string' || prompt.trim().length < 5) {
      return res.status(400).json({ error: 'prompt must be at least 5 characters' });
    }

    const result = await interpretPrompt(prompt, {
      region: typeof region === 'string' ? region : undefined,
      style: typeof style === 'string' ? style : undefined,
    });

    const analysis = GeneratorEngine.analyzeBlueprint(result.blueprint);
    return res.json({
      source: result.source,
      warnings: result.warnings,
      clarifications: result.clarifications,
      blueprint: result.blueprint,
      analysis,
    });
  } catch (error: any) {
    logger.error('[Studio] interpret error:', error);
    return res.status(500).json({
      error: 'Interpret failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// ---------------------------------------------------------------------------
// POST /generate — full pipeline: prompt → blueprint → app → verify/repair
// ---------------------------------------------------------------------------
studioRouter.post('/generate', requireAdmin, async (req: Request, res: Response) => {
  const startedAt = Date.now();
  try {
    const {
      prompt,
      region,
      style,
      blueprint: providedBlueprint,
      run_predictions = true,
      advanced_generation = true,
      advanced_config = {},
    } = req.body || {};

    let blueprint: AppBlueprint;
    let interpretSource = 'provided';
    let interpretWarnings: string[] = [];

    if (providedBlueprint && typeof providedBlueprint === 'object') {
      // Caller already has a blueprint (e.g. edited in UI after /interpret)
      blueprint = providedBlueprint as AppBlueprint;
    } else {
      if (typeof prompt !== 'string' || prompt.trim().length < 5) {
        return res
          .status(400)
          .json({ error: 'Provide either "prompt" (string) or "blueprint" (object)' });
      }
      const interpreted = await interpretPrompt(prompt, {
        region: typeof region === 'string' ? region : undefined,
        style: typeof style === 'string' ? style : undefined,
      });
      blueprint = interpreted.blueprint;
      interpretSource = interpreted.source;
      interpretWarnings = interpreted.warnings;
    }

    const app_id = uuidv4();
    logger.info(
      `[Studio] Generating "${blueprint.name}" via ${interpretSource} (domain: ${blueprint.domain})`
    );

    // 1. Deterministic full-stack generation
    let files = await GeneratorEngine.generateFromBlueprint(blueprint);

    // 2. Predictions analysis (best-effort)
    let predictions: unknown = null;
    if (run_predictions) {
      try {
        const filesJson = Object.fromEntries(files.entries());
        const manager = getPredictionsIntegrationManager();
        predictions = await manager.analyzeApp({
          app_id,
          blueprint: {
            name: blueprint.name,
            description: blueprint.description,
            domain: blueprint.domain,
            region: blueprint.region,
          },
          generated_files: filesJson,
        });
      } catch (predError) {
        logger.warn('[Studio] predictions failed (non-blocking)', {
          error: predError instanceof Error ? predError.message : String(predError),
        });
      }
    }

    // 3. Advanced generation: quality/security/docker/cicd/tests/docs/verify+repair
    let advancedResult: Awaited<
      ReturnType<ReturnType<typeof getAdvancedGeneratorIntegration>['runAdvancedGeneration']>
    > | null = null;
    if (advanced_generation) {
      try {
        const config: AdvancedGenerationConfig = {
          enable_code_quality: advanced_config.enable_code_quality ?? true,
          enable_security_scan: advanced_config.enable_security_scan ?? true,
          enable_docker: advanced_config.enable_docker ?? true,
          enable_cicd: advanced_config.enable_cicd ?? true,
          enable_tests: advanced_config.enable_tests ?? true,
          enable_documentation: advanced_config.enable_documentation ?? true,
          enable_logging: advanced_config.enable_logging ?? true,
          enable_verification: advanced_config.enable_verification ?? true,
          cicd_platform: advanced_config.cicd_platform ?? 'github',
          coverage_target: advanced_config.coverage_target ?? 80,
        };

        const filesJson = Object.fromEntries(files.entries());
        advancedResult = await getAdvancedGeneratorIntegration().runAdvancedGeneration(
          filesJson,
          blueprint,
          config
        );

        // Apply repaired files if the verification loop fixed anything
        if (advancedResult.fixed_files) {
          for (const [fp, content] of Object.entries(advancedResult.fixed_files)) {
            files.set(fp, content);
          }
        }
        for (const group of [
          advancedResult.docker_files,
          advancedResult.cicd_files,
          advancedResult.test_files,
          advancedResult.documentation_files,
        ]) {
          for (const [fp, content] of Object.entries(group)) files.set(fp, content);
        }
        if (advancedResult.logging_config) files.set('src/logger.ts', advancedResult.logging_config);
      } catch (advError) {
        logger.error('[Studio] advanced generation failed (non-blocking)', {
          error: advError instanceof Error ? advError.message : String(advError),
        });
      }
    }

    // 4. Manifest + cache (shared with /generator download path)
    const manifest = {
      name: blueprint.name,
      domain: blueprint.domain,
      version: '0.1.0',
      region: blueprint.region,
      generated_by: 'studio-v1',
      generated_at: new Date().toISOString(),
      file_count: files.size,
      interpret_source: interpretSource,
      interpret_warnings: interpretWarnings,
      ...(advancedResult && {
        verification: {
          passed: advancedResult.verification?.passed ?? null,
          failed_at: advancedResult.verification?.failedAt ?? null,
          summary: advancedResult.verification?.summary ?? null,
        },
        advanced_generation_summary: {
          passed_checks: advancedResult.passed_checks,
          failed_checks: advancedResult.failed_checks,
          total_issues: advancedResult.total_issues,
        },
      }),
    };

    generatedAppsCache.set(app_id, {
      app_name: blueprint.name,
      files,
      manifest,
      generated_at: manifest.generated_at,
    });

    // 5. Knowledge battery — every generation becomes training signal
    void recordBattery({
      prompt: typeof prompt === 'string' ? prompt.slice(0, 1000) : undefined,
      blueprint,
      app_id,
      file_count: files.size,
      verification_passed: advancedResult?.verification?.passed ?? null,
      failed_checks: advancedResult?.failed_checks ?? [],
      interpret_source: interpretSource,
    });

    const elapsed = Date.now() - startedAt;
    logger.info(`[Studio] Generated "${blueprint.name}" (${files.size} files) in ${elapsed}ms`);

    return res.json({
      id: app_id,
      app_name: blueprint.name,
      status: 'generated',
      manifest,
      blueprint,
      download_url: `/api/v1/generator/apps/${app_id}/download`,
      elapsed_ms: elapsed,
    });
  } catch (error: any) {
    logger.error('[Studio] generate error:', error);
    return res.status(500).json({
      error: 'Generation failed',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default studioRouter;
