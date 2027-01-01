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
import { requireAuth, requireAuthDevBypass } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import {
  getAdvancedGeneratorIntegration,
  type AdvancedGenerationConfig,
} from '../services/advancedGeneratorIntegration.js';
import { getPredictionsIntegrationManager } from '../services/predictionsIntegration.js';
import { generatedAppsCache } from './generator.js';
import { pool } from '../services/dbPool.js';
import { resolveUserPlan, getPlan } from '../services/planCatalog.js';
import { RUST_SIDECAR_URL_CLEAN } from '../config/sidecar.js';

export const studioRouter = Router();

// Middleware simple para desarrollo: bypasea auth completamente
const studioDevAuth = (req: AuthenticatedRequest, res: Response, next: () => void) => {
  if (process.env.NODE_ENV !== 'production') {
    req.user = {
      id: 'dev-user-123',
      email: 'dev@byebut.local',
      role: 'admin',
    } as any;
    return next();
  }
  return requireAuth(req, res, next);
};

// Usar bypass de auth en desarrollo, auth real en producción
const studioAuth = studioDevAuth;

const BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087';

// ---------------------------------------------------------------------------
// Generadores Rust (sidecar :8080) — Docker / CI/CD / logging / git-hook.
// Eran islas sin consumidor (WIRE_IT 2026-11-18); ahora el frontend los
// consume vía /api/v1/studio/generators/*. SIDECAR_API_KEY se inyecta
// server-side — nunca viaja desde el browser.
// ---------------------------------------------------------------------------

const SIDECAR_KEY_HEADERS = (): Record<string, string> =>
  process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {};

async function proxyToRustGenerators(
  path: string,
  body: Record<string, unknown>,
  res: Response
): Promise<void> {
  try {
    const upstream = await fetch(`${RUST_SIDECAR_URL_CLEAN}/api/v1/studio/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...SIDECAR_KEY_HEADERS() },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await upstream.json().catch(() => ({}));
    res.status(upstream.status).json(data);
  } catch (error) {
    logger.error('[Studio] rust generators proxy failed', {
      path,
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(502).json({ error: 'Rust sidecar generators unavailable' });
  }
}

const str = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.trim() : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

// ---------------------------------------------------------------------------
// Quota de generaciones por usuario (metering estilo prediction-saas:
// in-memory por proceso, ventana mensual). Billing-ready: cada generate ya
// graba en battery :8087 domain=studio; acá se expone el consumo para que un
// futuro ledger de suscripciones lo consuma.
//
// Límite por plan (services/planCatalog.ts → studioGenerationsPerMonth):
//   free=10, basic=50, premium=200, family=25, enterprise/government/hospital=∞.
// Overrides:
//   STUDIO_GENERATIONS_PER_MONTH=N  → pisa el límite de TODOS los planes (ops).
//   STUDIO_QUOTA_DISABLED=on        → bypass total (dev).
//   0 en catálogo o override        → ilimitado.
// Admins/owners bypasean la quota.
// ---------------------------------------------------------------------------

const STUDIO_QUOTA_OVERRIDE = (() => {
  const raw = process.env.STUDIO_GENERATIONS_PER_MONTH;
  if (raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
})();
const STUDIO_QUOTA_DISABLED = process.env.STUDIO_QUOTA_DISABLED === 'on';

interface StudioUsageRecord {
  month: string; // "YYYY-MM"
  count: number;
}
const studioUsage = new Map<string, StudioUsageRecord>();

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

/** Límite mensual de generaciones para este request (0 = ilimitado). */
function studioQuotaLimit(req: AuthenticatedRequest): number {
  if (STUDIO_QUOTA_OVERRIDE !== null) return STUDIO_QUOTA_OVERRIDE;
  const plan = getPlan(resolveUserPlan(req.user as never));
  return plan.studioGenerationsPerMonth;
}

function getStudioUsage(userId: string, limit: number): { used: number; limit: number } {
  const month = currentMonthKey();
  const rec = studioUsage.get(userId);
  const used = rec && rec.month === month ? rec.count : 0;
  return { used, limit };
}

function bumpStudioUsage(userId: string): void {
  const month = currentMonthKey();
  const rec = studioUsage.get(userId);
  if (!rec || rec.month !== month) {
    studioUsage.set(userId, { month, count: 1 });
  } else {
    rec.count += 1;
  }
}

function isStudioAdmin(req: AuthenticatedRequest): boolean {
  const role = req.user?.app_metadata?.role || req.user?.role || req.user?.metadata?.role;
  return role === 'admin' || role === 'owner';
}

/** Gate de quota para POST /generate. Corre después de requireAuth. */
function studioQuota(req: AuthenticatedRequest, res: Response, next: () => void): void {
  if (STUDIO_QUOTA_DISABLED || isStudioAdmin(req)) return next();
  const userId = req.user?.id;
  if (!userId) return next(); // requireAuth ya garantizó user; fail-open defensivo
  const { used, limit } = getStudioUsage(userId, studioQuotaLimit(req));
  if (limit > 0 && used >= limit) {
    res.status(402).json({
      error: 'Generation quota exceeded',
      message: `Llegaste al límite de ${limit} generaciones/mes de tu plan. Upgrade para más.`,
      quota: { used, limit, remaining: 0 },
    });
    return;
  }
  next();
}

// GET /usage — consumo de quota del usuario autenticado (para UI/billing).
studioRouter.get('/usage', studioAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id ?? 'anonymous';
  const plan = getPlan(resolveUserPlan(req.user as never));
  const { used, limit } = getStudioUsage(userId, studioQuotaLimit(req));
  res.json({
    user_id: userId,
    plan: plan.id,
    month: currentMonthKey(),
    quota: {
      used,
      limit,
      remaining: limit > 0 ? Math.max(0, limit - used) : null,
      unlimited: limit === 0 || STUDIO_QUOTA_DISABLED || isStudioAdmin(req),
    },
  });
});

// GET /gallery — vitrina pública de apps generadas (metadata solamente).
// Fuente persistente: generated_apps WHERE is_public = true (opt-in del dueño).
// Nunca expone prompts, archivos ni contenido privado. Cache solo enriquece
// manifest de entradas ya publicadas (sobrevive restarts vía Postgres).
studioRouter.get('/gallery', studioAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limitParam = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;
    const domainFilter = typeof req.query.domain === 'string' ? req.query.domain : null;

    const params: unknown[] = [];
    let where = 'is_public = true';
    if (domainFilter) {
      params.push(domainFilter);
      where += ` AND domain = $${params.length}`;
    }
    params.push(limit);
    const result = await pool.query(
      `SELECT id, app_name, domain, gallery_description, manifest,
              published_at, generated_at, created_at
       FROM generated_apps
       WHERE ${where}
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT $${params.length}`,
      params
    );

    const entries = result.rows.map((row: Record<string, unknown>) => {
      const manifest =
        typeof row.manifest === 'string'
          ? JSON.parse(row.manifest)
          : (row.manifest as Record<string, unknown> | null);
      const cached = generatedAppsCache.get(String(row.id));
      const m = (cached?.manifest ?? manifest ?? {}) as Record<string, unknown>;
      const verification = (m.verification ?? null) as Record<string, unknown> | null;
      return {
        id: row.id,
        app_name: row.app_name,
        description: row.gallery_description ?? null,
        domain: row.domain ?? (typeof m.domain === 'string' ? m.domain : null),
        file_count: cached?.files.size ?? (typeof m.file_count === 'number' ? m.file_count : null),
        published_at: row.published_at,
        generated_at: row.generated_at ?? row.created_at,
        generated_by: typeof m.generated_by === 'string' ? m.generated_by : null,
        verification: verification
          ? {
              passed: verification.passed ?? null,
              summary: verification.summary ?? null,
            }
          : null,
        download_url: `/api/v1/generator/apps/${row.id}/download`,
      };
    });

    res.json({
      success: true,
      count: entries.length,
      gallery: entries,
      note: 'Vitrina de apps generadas por la comunidad. Solo metadata pública.',
    });
  } catch (error: any) {
    logger.error('[Studio] gallery error:', error);
    res.status(500).json({
      success: false,
      error: 'Gallery unavailable',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

// POST /apps/:id/publish — el dueño publica/despublica su app en el gallery.
// Body: { is_public: boolean, gallery_description?: string }
studioRouter.post(
  '/apps/:id/publish',
  studioAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });
      const { id } = req.params;
      const isPublic = req.body?.is_public === true;
      const description =
        typeof req.body?.gallery_description === 'string'
          ? req.body.gallery_description.slice(0, 500)
          : null;

      const result = await pool.query(
        `UPDATE generated_apps
         SET is_public = $3,
             gallery_description = COALESCE($4, gallery_description),
             published_at = CASE WHEN $3 THEN COALESCE(published_at, now()) ELSE published_at END
         WHERE id = $1 AND user_id = $2
         RETURNING id, is_public, published_at`,
        [id, userId, isPublic, description]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'App not found' });
      }
      return res.json({ success: true, app: result.rows[0] });
    } catch (error: any) {
      logger.error('[Studio] publish error:', error);
      return res.status(500).json({
        error: 'Publish failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

// POST /generators/docker — {app_name, app_type?, port?, enable_redis?, enable_postgres?}
studioRouter.post('/generators/docker', studioAuth, async (req: Request, res: Response) => {
  const b = req.body || {};
  await proxyToRustGenerators(
    'docker',
    {
      app_name: str(b.app_name, 'generated-app'),
      app_type: str(b.app_type, 'nodejs'),
      port: typeof b.port === 'number' ? b.port : 3000,
      enable_redis: bool(b.enable_redis, false),
      enable_postgres: bool(b.enable_postgres, false),
      node_version: str(b.node_version, '20'),
      python_version: null,
      go_version: null,
      rust_version: null,
    },
    res
  );
});

// POST /generators/cicd — {app_name, app_type?, platform?, deploy_target?}
studioRouter.post('/generators/cicd', studioAuth, async (req: Request, res: Response) => {
  const b = req.body || {};
  await proxyToRustGenerators(
    'cicd',
    {
      app_name: str(b.app_name, 'generated-app'),
      app_type: str(b.app_type, 'nodejs'),
      platform: str(b.platform, 'github'),
      enable_tests: bool(b.enable_tests, true),
      enable_linting: bool(b.enable_linting, true),
      enable_security_scan: bool(b.enable_security_scan, true),
      enable_docker: bool(b.enable_docker, true),
      deploy_target: str(b.deploy_target, 'vercel'),
    },
    res
  );
});

// POST /generators/logging — {app_name, log_format?, log_level?, enable_metrics?, metrics_backend?, enable_sentry?}
studioRouter.post('/generators/logging', studioAuth, async (req: Request, res: Response) => {
  const b = req.body || {};
  await proxyToRustGenerators(
    'logging',
    {
      app_name: str(b.app_name, 'generated-app'),
      log_format: str(b.log_format, 'json'),
      log_level: str(b.log_level, 'info'),
      enable_metrics: bool(b.enable_metrics, true),
      metrics_backend: str(b.metrics_backend, 'prometheus'),
      enable_sentry: bool(b.enable_sentry, false),
      sentry_dsn: typeof b.sentry_dsn === 'string' ? b.sentry_dsn : null,
    },
    res
  );
});

// POST /generators/git-hook/install|uninstall — {repo_path, config?}
// Efecto lateral real: escribe/borra `.git/hooks/pre-push` en repo_path.
const GIT_HOOK_DEFAULTS = {
  enable_cicd_prediction: true,
  enable_quality_check: true,
  enable_security_scan: true,
  block_on_failure: true,
  verbose: true,
};

for (const action of ['install', 'uninstall'] as const) {
  studioRouter.post(
    `/generators/git-hook/${action}`,
    requireAdmin,
    async (req: Request, res: Response) => {
      const b = req.body || {};
      if (typeof b.repo_path !== 'string' || !b.repo_path.trim()) {
        return res.status(400).json({ error: 'repo_path is required' });
      }
      await proxyToRustGenerators(
        `git-hook/${action}`,
        {
          config: {
            ...GIT_HOOK_DEFAULTS,
            ...(typeof b.config === 'object' && b.config ? b.config : {}),
          },
          repo_path: b.repo_path.trim(),
        },
        res
      );

      return;
    }
  );
}

/** Best-effort: feed the knowledge battery with every studio generation.
 *  Schema exigido por POST :8087/api/v1/battery/record: `query` (string) +
 *  `output` (JSON). Sin `file` cae en battery_inbox.jsonl; usamos archivo
 *  propio para no mezclar dominios. */
async function recordBattery(entry: {
  query: string;
  output: unknown;
  dedup_key?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await fetch(`${BATTERY_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain: 'studio',
        confidence: 0.8,
        source: 'studio_pipeline',
        file: 'studio_generations.jsonl',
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
studioRouter.get('/capabilities', studioAuth, (_req: Request, res: Response) => {
  res.json({
    capabilities: GeneratorEngine.getSupportedCapabilityIds(),
    llm: {
      engine: 'byemind',
      url: process.env.BYEMIND_URL || process.env.OLLAMA_URL || 'http://localhost:11434',
      model: process.env.STUDIO_LLM_MODEL || 'qwen2.5:1.5b-instruct',
      repair_model: process.env.STUDIO_REPAIR_MODEL || 'qwen3.5:4b',
    },
  });
});

// ---------------------------------------------------------------------------
// POST /interpret — dry-run: prompt → blueprint, nothing generated
// ---------------------------------------------------------------------------
studioRouter.post('/interpret', studioAuth, async (req: AuthenticatedRequest, res: Response) => {
  console.log('[Studio] /interpret called', {
    user: req.user?.id,
    hasAuth: !!req.headers.authorization,
  });
  try {
    const { prompt, region, style } = req.body || {};
    if (typeof prompt !== 'string' || prompt.trim().length < 5) {
      return res.status(400).json({ error: 'prompt must be at least 5 characters' });
    }

    const result = await interpretPrompt(prompt, {
      region: typeof region === 'string' ? region : undefined,
      style: typeof style === 'string' ? style : undefined,
      noLlm: req.body?.no_llm === true,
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
studioRouter.post(
  '/generate',
  studioAuth,
  studioQuota,
  async (req: AuthenticatedRequest, res: Response) => {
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
          noLlm: req.body?.no_llm === true,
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
      const files = await GeneratorEngine.generateFromBlueprint(blueprint);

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
          if (advancedResult.logging_config)
            files.set('src/logger.ts', advancedResult.logging_config);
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

      // 4b. Persistencia en generated_apps (opt-in público vía publish_to_gallery).
      // Non-blocking: si la DB falla, la generación igual devuelve el zip.
      const publishToGallery = req.body?.publish_to_gallery === true;
      const galleryDescription =
        typeof req.body?.gallery_description === 'string'
          ? req.body.gallery_description.slice(0, 500)
          : null;
      const filesObj: Record<string, string> = {};
      files.forEach((content, fp) => {
        filesObj[fp] = content;
      });

      generatedAppsCache.set(app_id, {
        app_name: blueprint.name,
        files,
        manifest,
        generated_at: manifest.generated_at,
        owner_id: req.user?.id ?? null,
        is_public: publishToGallery,
      });

      void (async () => {
        try {
          await pool.query(
            `INSERT INTO generated_apps
             (id, user_id, app_name, template, description, status,
              generated_files, manifest, is_public, gallery_description,
              domain, published_at, generated_at, created_at)
           VALUES ($1,$2,$3,'studio',$4,'generated',$5,$6,$7,$8,$9,$10,now(),now())
           ON CONFLICT (id) DO NOTHING`,
            [
              app_id,
              req.user?.id ?? null,
              blueprint.name,
              typeof prompt === 'string' ? prompt.slice(0, 500) : null,
              JSON.stringify(filesObj),
              JSON.stringify(manifest),
              publishToGallery,
              publishToGallery ? galleryDescription : null,
              typeof blueprint.domain === 'string' ? blueprint.domain : null,
              publishToGallery ? new Date().toISOString() : null,
            ]
          );

          // **FASE 1 INTEGRATION**: registrar capabilities exitosas para RAG
          const { recordSuccessfulGeneration } =
            await import('../services/domainCapabilityPredictor.js');
          const capIds = blueprint.capabilities.map((c: any) => c.id);
          await recordSuccessfulGeneration(
            typeof prompt === 'string' ? prompt : blueprint.name,
            blueprint.domain || 'general',
            capIds,
            app_id
          );
        } catch (dbErr) {
          logger.warn('[Studio] generated_apps persist failed (non-blocking)', {
            error: dbErr instanceof Error ? dbErr.message : String(dbErr),
          });
        }
      })();

      // 5. Knowledge battery — every generation becomes training signal
      const verificationPassed = advancedResult?.verification?.passed ?? null;
      const failedChecks = advancedResult?.failed_checks ?? [];
      void recordBattery({
        query:
          (typeof prompt === 'string' && prompt.trim().slice(0, 1000)) ||
          `Generar app "${blueprint.name}" (${blueprint.domain || 'general'})`,
        output: {
          blueprint,
          app_id,
          file_count: files.size,
          verification_passed: verificationPassed,
          failed_checks: failedChecks,
          interpret_source: interpretSource,
        },
        dedup_key: app_id,
        metadata: {
          app_id,
          file_count: files.size,
          verification_passed: verificationPassed,
          failed_checks: failedChecks,
          interpret_source: interpretSource,
        },
      });

      const elapsed = Date.now() - startedAt;
      logger.info(`[Studio] Generated "${blueprint.name}" (${files.size} files) in ${elapsed}ms`);

      const userId = req.user?.id;
      if (userId && !STUDIO_QUOTA_DISABLED && !isStudioAdmin(req as AuthenticatedRequest)) {
        bumpStudioUsage(userId);
      }
      const quota = userId ? getStudioUsage(userId, studioQuotaLimit(req)) : null;

      return res.json({
        id: app_id,
        app_name: blueprint.name,
        status: 'generated',
        manifest,
        blueprint,
        download_url: `/api/v1/generator/apps/${app_id}/download`,
        elapsed_ms: elapsed,
        quota: quota
          ? {
              used: quota.used,
              limit: quota.limit,
              remaining: quota.limit > 0 ? Math.max(0, quota.limit - quota.used) : null,
            }
          : null,
      });
    } catch (error: any) {
      logger.error('[Studio] generate error:', error);
      return res.status(500).json({
        error: 'Generation failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

export default studioRouter;
