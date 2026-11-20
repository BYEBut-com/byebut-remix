/**
 * Generator Routes - Template-based App Generation API
 * POST /api/v1/generator/create-app - Create and generate app
 * GET /api/v1/generator/apps - List user's apps
 * GET /api/v1/generator/apps/:id - Get app details
 * GET /api/v1/generator/apps/:id/download - Download ZIP
 * GET /api/v1/generator/templates - List templates (public)
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { GeneratorEngine, TemplateType, GeneratorConfig } from '../services/generatorEngine.js';
import { ZipGenerator } from '../services/zipGenerator.js';
import { logger } from '../services/logger.js';
import { pool } from '../services/dbPool.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import {
  getSecretsManager,
  CreateSecretInput,
  UpdateSecretInput,
} from '../services/secretsManager.js';
import { getLivePreviewManager, PreviewConfig } from '../services/livePreview.js';
import { getPredictionsIntegrationManager } from '../services/predictionsIntegration.js';
import {
  getAdvancedGeneratorIntegration,
  AdvancedGenerationConfig,
} from '../services/advancedGeneratorIntegration.js';
import { getSingleRouteParam } from '../utils/routeParams.js';
import {
  createProjectWorkflowReport,
  ProjectBriefSchema,
  type ProjectBrief,
  type ProjectWorkflowReport,
} from '../services/projectWorkflow.js';

export const generatorRouter = Router();

// In-memory cache for testing (bypasses DB persistence issues)
// Exported so /api/v1/studio apps share the same download path.
export const generatedAppsCache = new Map<
  string,
  {
    app_name: string;
    files: Map<string, string>;
    manifest: any;
    generated_at: string;
    owner_id?: string | null;
    is_public?: boolean;
  }
>();

// Type guards
function isValidTemplate(value: any): value is TemplateType {
  return ['wellness', 'parental', 'co2', 'biomimesis'].includes(value);
}

function mergeGeneratedFiles(target: Map<string, string>, generatedFiles: unknown): void {
  if (generatedFiles === undefined || generatedFiles === null) return;
  if (typeof generatedFiles !== 'object' || Array.isArray(generatedFiles)) {
    throw new TypeError('Generated file collection must be an object');
  }

  const entries = Object.entries(generatedFiles).map(([filepath, content]) => {
    if (typeof content !== 'string') {
      throw new TypeError(`Generated file content must be text: ${filepath}`);
    }
    return [filepath, content] as const;
  });

  for (const [filepath, content] of entries) target.set(filepath, content);
}

/**
 * POST /api/v1/generator/create-app
 * Create and generate a new app (ADMIN ONLY)
 *
 * Body:
 * - template: 'wellness' | 'parental' | 'co2'
 * - app_name: string
 * - description: string
 * - region: string (default: 'global')
 * - features: string[]
 * - customization?: { primary_color, secondary_color, features_enabled }
 * - run_predictions?: boolean (default: true)
 * - advanced_generation?: boolean (default: true)
 * - advanced_config?: {
 *     enable_code_quality?: boolean (default: true)
 *     enable_security_scan?: boolean (default: true)
 *     enable_docker?: boolean (default: true)
 *     enable_cicd?: boolean (default: true)
 *     enable_tests?: boolean (default: true)
 *     enable_documentation?: boolean (default: true)
 *     enable_logging?: boolean (default: true)
 *     enable_verification?: boolean (default: true) // Nuevo: verificación completa
 *     cicd_platform?: 'github' | 'gitlab' | 'railway' (default: 'github')
 *     coverage_target?: number (default: 80)
 *   }
 */
generatorRouter.post('/create-app', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const {
      template,
      app_name,
      description,
      region = 'global',
      features = [],
      customization = {},
      run_predictions = true,
      advanced_generation = true,
      advanced_config = {},
      project_brief,
    } = req.body;

    // Validate input
    if (!isValidTemplate(template)) {
      return res
        .status(400)
        .json({ error: 'Invalid template (must be wellness, parental, or co2)' });
    }

    if (!app_name || typeof app_name !== 'string' || app_name.trim().length === 0) {
      return res.status(400).json({ error: 'Invalid app_name' });
    }

    if (!description || typeof description !== 'string') {
      return res.status(400).json({ error: 'Invalid description' });
    }

    if (!Array.isArray(features)) {
      return res.status(400).json({ error: 'features must be an array' });
    }
    if (
      features.some(
        (feature: unknown) => typeof feature !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(feature)
      )
    ) {
      return res.status(400).json({
        error: 'features must contain valid capability identifiers',
      });
    }

    let projectBrief: ProjectBrief | undefined;
    if (project_brief !== undefined) {
      const parsedBrief = ProjectBriefSchema.safeParse(project_brief);
      if (!parsedBrief.success) {
        return res.status(400).json({
          error: 'Invalid project_brief',
          details: parsedBrief.error.issues.map(({ path, message }) => ({ path, message })),
        });
      }
      projectBrief = parsedBrief.data;
    }

    const app_id = uuidv4();
    const user_id = user.id;
    const supportedFeatures = GeneratorEngine.getSupportedCapabilityIds();
    const unsupportedFeatures = features.filter(
      (feature: string) => !supportedFeatures.includes(feature)
    );

    // Skip DB persistence for testing - generate directly and return
    logger.info(
      `[GeneratorAPI] Generating ${template} app: ${app_name} (testing mode - no DB persistence)`
    );

    // Generate code
    try {
      logger.info(`[GeneratorAPI] Generating ${template} app: ${app_name}`);

      const config: GeneratorConfig = {
        app_name,
        description,
        region,
        features,
        customization,
      };

      const files = await GeneratorEngine.generateApp(template, config);

      // Run predictions if enabled
      let predictions: any = null;
      if (run_predictions) {
        try {
          logger.info(`[GeneratorAPI] Running predictions for app ${app_id}`);

          const filesJson: Record<string, string> = {};
          for (const [filepath, content] of files.entries()) {
            filesJson[filepath] = content;
          }

          const blueprint = {
            name: app_name,
            description,
            region,
            features,
            template,
            ...(projectBrief && { project_brief: projectBrief }),
          };

          const predictionsManager = getPredictionsIntegrationManager();
          predictions = await predictionsManager.analyzeApp({
            app_id,
            blueprint,
            generated_files: filesJson,
          });

          // Apply high-priority insights
          if (predictions.total_suggestions > 0) {
            const improvedFiles = await predictionsManager.applyInsights(filesJson, predictions);

            // Update files with improvements
            files.clear();
            for (const [filepath, content] of Object.entries(improvedFiles)) {
              files.set(filepath, content);
            }
          }

          logger.info(
            `[GeneratorAPI] Predictions completed with ${predictions.overall_confidence.toFixed(2)} confidence`
          );
        } catch (predError: any) {
          logger.error(`[GeneratorAPI] Predictions failed for ${app_id}:`, predError);
          // Continue without predictions if they fail
        }
      }

      // Run advanced generation modules if enabled
      let advancedResult: any = null;
      if (advanced_generation) {
        try {
          logger.info(`[GeneratorAPI] Running advanced generation modules for app ${app_id}`);

          const advancedConfig: AdvancedGenerationConfig = {
            enable_code_quality: advanced_config.enable_code_quality ?? true,
            enable_security_scan: advanced_config.enable_security_scan ?? true,
            enable_docker: advanced_config.enable_docker ?? true,
            enable_cicd: advanced_config.enable_cicd ?? true,
            enable_tests: advanced_config.enable_tests ?? true,
            enable_documentation: advanced_config.enable_documentation ?? true,
            enable_logging: advanced_config.enable_logging ?? true,
            enable_verification: advanced_config.enable_verification ?? true, // Nuevo
            cicd_platform: advanced_config.cicd_platform ?? 'github',
            coverage_target: advanced_config.coverage_target ?? 80,
          };

          const filesJson: Record<string, string> = {};
          for (const [filepath, content] of files.entries()) {
            filesJson[filepath] = content;
          }

          const blueprint = {
            name: app_name,
            description,
            region,
            features,
            template,
            ...(projectBrief && { project_brief: projectBrief }),
          };

          const advancedIntegration = getAdvancedGeneratorIntegration();
          advancedResult = await advancedIntegration.runAdvancedGeneration(
            filesJson,
            blueprint,
            advancedConfig
          );

          // Merge generated files with advanced generation output
          mergeGeneratedFiles(files, advancedResult.docker_files);
          mergeGeneratedFiles(files, advancedResult.cicd_files);
          mergeGeneratedFiles(files, advancedResult.test_files);
          mergeGeneratedFiles(files, advancedResult.documentation_files);
          if (advancedResult.logging_config) {
            files.set('src/logger.ts', advancedResult.logging_config);
          }

          logger.info(
            `[GeneratorAPI] Advanced generation completed: ${advancedResult.passed_checks.length} passed, ${advancedResult.failed_checks.length} failed`
          );
        } catch (advError: any) {
          logger.error(`[GeneratorAPI] Advanced generation failed for ${app_id}:`, advError);
          // Continue without advanced generation if it fails
        }
      }

      let workflowReport: ProjectWorkflowReport | null = null;
      if (projectBrief) {
        workflowReport = createProjectWorkflowReport({
          brief: projectBrief,
          template,
          requestedFeatures: features,
          supportedFeatures,
          generatedFiles: files,
          passedChecks: advancedResult?.passed_checks ?? [],
          failedChecks: advancedResult?.failed_checks ?? [],
          predictionEngines: predictions?.engines,
        });
        files.set('PROJECT_PLAN.md', workflowReport.markdown);
      }

      // Create manifest
      const manifest = {
        name: app_name,
        template,
        version: '0.1.0',
        region,
        features,
        file_count: files.size,
        generated_timestamp: new Date().toISOString(),
        feature_generation: {
          requested: features,
          unsupported: unsupportedFeatures,
        },
        ...(predictions && {
          predictions_summary: {
            overall_confidence: predictions.overall_confidence,
            total_suggestions: predictions.total_suggestions,
            total_warnings: predictions.total_warnings,
          },
        }),
        ...(advancedResult && {
          advanced_generation_summary: {
            passed_checks: advancedResult.passed_checks,
            failed_checks: advancedResult.failed_checks,
            total_issues: advancedResult.total_issues,
          },
        }),
        ...(workflowReport && {
          project_workflow: workflowReport.stages.map(({ step, status }) => ({ step, status })),
        }),
      };

      // Convert Map to JSON-serializable object
      const filesJson: Record<string, string> = {};
      for (const [filepath, content] of files.entries()) {
        filesJson[filepath] = content;
      }

      // Skip DB update for testing - store in memory cache instead
      logger.info(
        `[GeneratorAPI] Successfully generated app ${app_id} (testing mode - memory cache)`
      );

      // Store in memory cache for download
      generatedAppsCache.set(app_id, {
        app_name,
        files,
        manifest,
        generated_at: new Date().toISOString(),
      });

      return res.json({
        id: app_id,
        app_name,
        template,
        status: 'generated',
        manifest,
        ...(workflowReport && {
          workflow_report: {
            stages: workflowReport.stages,
            prediction_engines: workflowReport.prediction_engines,
            unsupported_feature_ids: workflowReport.unsupported_feature_ids,
          },
        }),
        feature_generation: {
          requested: features,
          unsupported: unsupportedFeatures,
        },
        download_url: `/api/v1/generator/apps/${app_id}/download`,
      });
    } catch (genError: any) {
      logger.error(`[GeneratorAPI] Generation failed for ${app_id}:`, genError);

      // Skip DB update for testing
      return res.status(500).json({
        error: 'Generation failed',
        details: genError instanceof Error ? genError.message : 'Unknown error',
      });
    }
  } catch (error: any) {
    logger.error('[GeneratorAPI] create-app error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/apps
 * List all apps for current user (ADMIN ONLY)
 */
generatorRouter.get('/apps', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const user_id = user.id;
    const result = await pool.query(
      `SELECT id, app_name, template, status, created_at, generated_at, manifest
       FROM generated_apps
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [user_id]
    );

    return res.json({
      apps: result.rows.map((row) => ({
        ...row,
        manifest: typeof row.manifest === 'string' ? JSON.parse(row.manifest) : row.manifest,
      })),
    });
  } catch (error: any) {
    logger.error('[GeneratorAPI] apps list error:', error);
    return res.status(500).json({
      error: 'Failed to list apps',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/apps/:id
 * Get single app details (ADMIN ONLY)
 */
generatorRouter.get('/apps/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const user_id = user.id;

    const result = await pool.query(
      `SELECT id, app_name, template, description, region, features, customization, status, manifest, created_at, generated_at
       FROM generated_apps
       WHERE id = $1 AND user_id = $2`,
      [id, user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const app = result.rows[0];
    return res.json({
      ...app,
      features: typeof app.features === 'string' ? JSON.parse(app.features) : app.features,
      customization:
        typeof app.customization === 'string' ? JSON.parse(app.customization) : app.customization,
      manifest: typeof app.manifest === 'string' ? JSON.parse(app.manifest) : app.manifest,
    });
  } catch (error: any) {
    logger.error('[GeneratorAPI] apps/:id error:', error);
    return res.status(500).json({
      error: 'Failed to get app',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/apps/:id/download
 * Download generated app as ZIP.
 * Access: admin/owner, app owner, or any user when the app is public
 * (is_public opt-in en generated_apps / cache flag). Galería depende de esto.
 */
generatorRouter.get('/apps/:id/download', async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const appId = Array.isArray(id) ? id[0] : id;

    if (!appId) {
      return res.status(400).json({ error: 'App id is required' });
    }

    const isAdmin = user.role === 'admin' || user.role === 'owner';
    const cachedApp = generatedAppsCache.get(appId);

    // Access check: admin, owner (cache flag o DB), o app pública.
    let allowed = isAdmin;
    if (!allowed && cachedApp) {
      if (cachedApp.owner_id && cachedApp.owner_id === user.id) allowed = true;
      else if (cachedApp.is_public === true) allowed = true;
    }
    if (!allowed) {
      try {
        const accessCheck = await pool.query(
          `SELECT 1 FROM generated_apps
           WHERE id = $1 AND (user_id = $2 OR is_public = true)
           LIMIT 1`,
          [appId, user.id]
        );
        allowed = accessCheck.rows.length > 0;
      } catch {
        allowed = false;
      }
    }
    if (!allowed) {
      return res.status(403).json({ error: 'Forbidden: app is private' });
    }

    // Try memory cache first (for testing without DB)
    if (cachedApp) {
      logger.info(`[GeneratorAPI] Downloading app ${appId} from memory cache`);
      const { app_name, files } = cachedApp;

      // Generate ZIP
      const zipBuffer = await ZipGenerator.createZip(files, app_name);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${app_name.toLowerCase().replace(/\s+/g, '-')}-${appId.slice(0, 8)}.zip"`
      );
      res.setHeader('Content-Length', zipBuffer.length);
      return res.send(zipBuffer);
    }

    // Fallback to DB (if pool is available)
    try {
      const result = await pool.query(
        `SELECT generated_files, app_name
         FROM generated_apps
         WHERE id = $1 AND status = 'generated'
           AND (user_id = $2 OR is_public = true)`,
        [appId, user.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'App not found or not generated' });
      }

      const { generated_files, app_name } = result.rows[0];

      if (!generated_files) {
        return res.status(400).json({ error: 'No generated files found' });
      }

      // Convert from JSONB to Map
      const files = new Map<string, string>();
      const filesObj =
        typeof generated_files === 'string' ? JSON.parse(generated_files) : generated_files;

      for (const [filepath, content] of Object.entries(filesObj)) {
        files.set(filepath, content as string);
      }

      // Generate ZIP
      const zipBuffer = await ZipGenerator.createZip(files, app_name);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${app_name.toLowerCase().replace(/\s+/g, '-')}-${appId.slice(0, 8)}.zip"`
      );
      res.setHeader('Content-Length', zipBuffer.length);
      return res.send(zipBuffer);
    } catch (dbError: any) {
      logger.warn('[GeneratorAPI] DB query failed, returning 404', { error: dbError.message });
      return res.status(404).json({ error: 'App not found (DB unavailable, try regenerating)' });
    }
  } catch (error: any) {
    logger.error('[GeneratorAPI] download error:', error);
    return res.status(500).json({
      error: 'Failed to download app',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/v1/generator/apps/:id
 * Delete a generated app (ADMIN ONLY)
 */
generatorRouter.delete('/apps/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const user_id = user.id;

    const result = await pool.query(
      `DELETE FROM generated_apps WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    logger.info(`[GeneratorAPI] Deleted app ${id}`);
    return res.json({ success: true, message: 'App deleted' });
  } catch (error: any) {
    logger.error('[GeneratorAPI] delete error:', error);
    return res.status(500).json({
      error: 'Failed to delete app',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/templates
 * List available templates (public endpoint)
 */
generatorRouter.get('/templates', (req: Request, res: Response) => {
  return res.json([
    // Original templates
    {
      id: 'wellness',
      name: 'Wellness Dashboard',
      description: 'Track screen time, sentiment, and activity patterns for digital wellbeing',
      features: [
        'sentiment_tracking',
        'screen_time_analytics',
        'activity_classification',
        'daily_insights',
      ],
      icon: '💚',
      color: '#10b981',
      region_aware: false,
      language: 'typescript',
      framework: 'nextjs',
    },
    {
      id: 'parental',
      name: 'Parental Control Hub',
      description: 'Manage app blocking, schedules, and content filtering for child safety',
      features: ['app_blocking', 'schedule_enforcement', 'content_filtering', 'device_management'],
      icon: '🛡️',
      color: '#06b6d4',
      region_aware: false,
      language: 'typescript',
      framework: 'nextjs',
    },
    {
      id: 'co2',
      name: 'CO2 Impact Tracker',
      description: 'Measure device energy savings and generate ESG impact certificates',
      features: ['co2_calculator', 'energy_tracking', 'esg_certificates', 'impact_reports'],
      icon: '🌱',
      color: '#06b6d4',
      region_aware: true,
      regions: ['ES', 'US', 'EU', 'global'],
      language: 'typescript',
      framework: 'nextjs',
    },
    {
      id: 'biomimesis',
      name: 'Biomimetic Lattice Simulator',
      description: 'Simulate and optimize biomimetic lattice structures for advanced materials',
      features: ['data_visualization', 'crud_api', 'export_reports', 'real_time'],
      icon: '🔬',
      color: '#8b5cf6',
      region_aware: false,
      language: 'typescript',
      framework: 'nextjs',
    },
    // JavaScript/TypeScript templates
    {
      id: 'typescript_nextjs',
      name: 'Next.js 14+ App',
      description: 'Modern Next.js 14+ with App Router for full-stack web applications',
      features: ['data_visualization', 'crud_api', 'auth_system'],
      icon: '⚛️',
      color: '#3b82f6',
      language: 'typescript',
      framework: 'nextjs',
    },
    {
      id: 'typescript_react',
      name: 'React SPA',
      description: 'React Single Page Application with Vite for fast development',
      features: ['data_visualization', 'crud_api'],
      icon: '⚛️',
      color: '#3b82f6',
      language: 'typescript',
      framework: 'react',
    },
    {
      id: 'typescript_node_express',
      name: 'Express.js API',
      description: 'Express.js REST API backend with TypeScript',
      features: ['crud_api', 'auth_system'],
      icon: '🟢',
      color: '#22c55e',
      language: 'typescript',
      framework: 'express',
    },
    {
      id: 'typescript_node_fastify',
      name: 'Fastify API',
      description: 'Fastify high-performance REST API backend',
      features: ['crud_api'],
      icon: '🟢',
      color: '#22c55e',
      language: 'typescript',
      framework: 'fastify',
    },
    {
      id: 'typescript_nestjs',
      name: 'NestJS Enterprise',
      description: 'NestJS enterprise-grade backend with TypeScript',
      features: ['crud_api', 'auth_system', 'notifications'],
      icon: '🟢',
      color: '#22c55e',
      language: 'typescript',
      framework: 'nestjs',
    },
    {
      id: 'typescript_serverless',
      name: 'Serverless Functions',
      description: 'AWS Lambda/Azure Functions with TypeScript',
      features: ['crud_api'],
      icon: '⚡',
      color: '#f59e0b',
      language: 'typescript',
      framework: 'serverless',
    },
    // Python templates
    {
      id: 'python_django',
      name: 'Django Web App',
      description: 'Django full-stack web framework with batteries included',
      features: ['crud_api', 'auth_system', 'data_visualization'],
      icon: '🐍',
      color: '#306998',
      language: 'python',
      framework: 'django',
    },
    {
      id: 'python_flask',
      name: 'Flask Microframework',
      description: 'Flask lightweight microframework for web APIs',
      features: ['crud_api'],
      icon: '🐍',
      color: '#306998',
      language: 'python',
      framework: 'flask',
    },
    {
      id: 'python_fastapi',
      name: 'FastAPI Async',
      description: 'FastAPI modern async backend with automatic documentation',
      features: ['crud_api', 'auth_system'],
      icon: '🐍',
      color: '#306998',
      language: 'python',
      framework: 'fastapi',
    },
    {
      id: 'python_streamlit',
      name: 'Streamlit Data App',
      description: 'Streamlit data visualization and ML applications',
      features: ['data_visualization', 'export_reports'],
      icon: '📊',
      color: '#ff4b4b',
      language: 'python',
      framework: 'streamlit',
    },
    {
      id: 'python_dash',
      name: 'Plotly Dash',
      description: 'Plotly Dash interactive analytics dashboards',
      features: ['data_visualization', 'export_reports'],
      icon: '📊',
      color: '#ff4b4b',
      language: 'python',
      framework: 'dash',
    },
    // Go templates
    {
      id: 'go_gin',
      name: 'Gin Web Framework',
      description: 'Gin high-performance HTTP web framework',
      features: ['crud_api'],
      icon: '🔵',
      color: '#00add8',
      language: 'go',
      framework: 'gin',
    },
    {
      id: 'go_echo',
      name: 'Echo Framework',
      description: 'Echo minimalist HTTP framework',
      features: ['crud_api'],
      icon: '🔵',
      color: '#00add8',
      language: 'go',
      framework: 'echo',
    },
    {
      id: 'go_standard_library',
      name: 'Go Standard Library',
      description: 'Pure Go stdlib HTTP server for maximum performance',
      features: ['crud_api'],
      icon: '🔵',
      color: '#00add8',
      language: 'go',
      framework: 'stdlib',
    },
    {
      id: 'go_grpc',
      name: 'gRPC Microservices',
      description: 'gRPC-based microservices with Protocol Buffers',
      features: ['crud_api'],
      icon: '🔵',
      color: '#00add8',
      language: 'go',
      framework: 'grpc',
    },
    // Java/Kotlin templates
    {
      id: 'java_spring_boot',
      name: 'Spring Boot',
      description: 'Spring Boot enterprise Java backend',
      features: ['crud_api', 'auth_system'],
      icon: '☕',
      color: '#e76f00',
      language: 'java',
      framework: 'spring-boot',
    },
    {
      id: 'java_quarkus',
      name: 'Quarkus Cloud-Native',
      description: 'Quarkus cloud-native Java framework',
      features: ['crud_api'],
      icon: '☕',
      color: '#e76f00',
      language: 'java',
      framework: 'quarkus',
    },
    {
      id: 'kotlin_spring_boot',
      name: 'Kotlin Spring Boot',
      description: 'Kotlin with Spring Boot for modern JVM development',
      features: ['crud_api', 'auth_system'],
      icon: '🟣',
      color: '#7f52ff',
      language: 'kotlin',
      framework: 'spring-boot',
    },
    {
      id: 'kotlinktor',
      name: 'Ktor Async',
      description: 'Ktor async framework for Kotlin',
      features: ['crud_api'],
      icon: '🟣',
      color: '#7f52ff',
      language: 'kotlin',
      framework: 'ktor',
    },
    // C#/.NET templates
    {
      id: 'csharp_aspnet_core',
      name: 'ASP.NET Core MVC',
      description: 'ASP.NET Core full-stack web application',
      features: ['crud_api', 'auth_system'],
      icon: '🟢',
      color: '#512bd4',
      language: 'csharp',
      framework: 'aspnet-core',
    },
    {
      id: 'csharp_aspnet_webapi',
      name: 'ASP.NET Web API',
      description: 'ASP.NET Core Web API backend',
      features: ['crud_api'],
      icon: '🟢',
      color: '#512bd4',
      language: 'csharp',
      framework: 'aspnet-webapi',
    },
    {
      id: 'csharp_blazor',
      name: 'Blazor Server',
      description: 'Blazor server-side SPA with C#',
      features: ['crud_api', 'data_visualization'],
      icon: '🟢',
      color: '#512bd4',
      language: 'csharp',
      framework: 'blazor',
    },
    // PHP templates
    {
      id: 'php_laravel',
      name: 'Laravel Full-Stack',
      description: 'Laravel elegant PHP framework',
      features: ['crud_api', 'auth_system'],
      icon: '🐘',
      color: '#777bb4',
      language: 'php',
      framework: 'laravel',
    },
    {
      id: 'php_wordpress',
      name: 'WordPress Plugin',
      description: 'WordPress plugin or theme development',
      features: ['crud_api'],
      icon: '🐘',
      color: '#777bb4',
      language: 'php',
      framework: 'wordpress',
    },
    // Ruby templates
    {
      id: 'ruby_rails',
      name: 'Rails Full-Stack',
      description: 'Ruby on Rails convention over configuration framework',
      features: ['crud_api', 'auth_system'],
      icon: '💎',
      color: '#cc342d',
      language: 'ruby',
      framework: 'rails',
    },
    {
      id: 'ruby_sinatra',
      name: 'Sinatra Microframework',
      description: 'Sinatra lightweight Ruby DSL',
      features: ['crud_api'],
      icon: '💎',
      color: '#cc342d',
      language: 'ruby',
      framework: 'sinatra',
    },
    // Swift templates
    {
      id: 'swift_uikit',
      name: 'SwiftUI iOS App',
      description: 'SwiftUI native iOS application',
      features: ['crud_api', 'data_visualization'],
      icon: '🍎',
      color: '#ff695c',
      language: 'swift',
      framework: 'swiftui',
    },
    {
      id: 'swift_vapor',
      name: 'Vapor Server-Side',
      description: 'Vapor server-side Swift framework',
      features: ['crud_api'],
      icon: '🍎',
      color: '#ff695c',
      language: 'swift',
      framework: 'vapor',
    },
    // Dart templates
    {
      id: 'dart_flutter',
      name: 'Flutter Cross-Platform',
      description: 'Flutter cross-platform mobile and web application',
      features: ['crud_api', 'data_visualization'],
      icon: '🎯',
      color: '#0175c2',
      language: 'dart',
      framework: 'flutter',
    },
    {
      id: 'dart_serverpod',
      name: 'Serverpod Backend',
      description: 'Serverpod Flutter backend framework',
      features: ['crud_api'],
      icon: '🎯',
      color: '#0175c2',
      language: 'dart',
      framework: 'serverpod',
    },
    // C++ templates
    {
      id: 'cpp_boost_asio',
      name: 'Boost.Asio Server',
      description: 'Boost.Asio C++ HTTP server for high performance',
      features: ['crud_api'],
      icon: '⚙️',
      color: '#00599c',
      language: 'cpp',
      framework: 'boost-asio',
    },
    {
      id: 'cpp_otel',
      name: 'OpenTelemetry',
      description: 'OpenTelemetry C++ telemetry and monitoring',
      features: ['export_reports'],
      icon: '⚙️',
      color: '#00599c',
      language: 'cpp',
      framework: 'opentelemetry',
    },
  ]);
});

/**
 * POST /api/v1/generator/secrets/:id
 * Create a secret for an app (ADMIN ONLY)
 */
generatorRouter.post('/secrets/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    if (!app_id) return res.status(400).json({ error: 'Invalid app id' });
    const { secret_key, secret_value, scope = 'app', expires_at } = req.body;

    if (!secret_key || typeof secret_key !== 'string') {
      return res.status(400).json({ error: 'secret_key is required' });
    }

    if (!secret_value || typeof secret_value !== 'string') {
      return res.status(400).json({ error: 'secret_value is required' });
    }

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const secretsManager = getSecretsManager();
    const input: CreateSecretInput = {
      app_id,
      secret_key,
      secret_value,
      scope,
      expires_at: expires_at ? new Date(expires_at) : undefined,
    };

    const result = await secretsManager.createSecret(input);

    logger.info(`[SecretsManager] Created secret ${secret_key} for app ${app_id}`);
    return res.json(result);
  } catch (error: any) {
    logger.error('[SecretsManager] create error:', error);
    return res.status(500).json({
      error: 'Failed to create secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/secrets/:id
 * List all secrets for an app (ADMIN ONLY)
 */
generatorRouter.get('/secrets/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    if (!app_id) return res.status(400).json({ error: 'Invalid app id' });

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const secretsManager = getSecretsManager();
    const secrets = await secretsManager.listSecrets(app_id);

    return res.json({ secrets });
  } catch (error: any) {
    logger.error('[SecretsManager] list error:', error);
    return res.status(500).json({
      error: 'Failed to list secrets',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/secrets/:id/:key
 * Get a specific secret value (ADMIN ONLY)
 */
generatorRouter.get('/secrets/:id/:key', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    const secret_key = getSingleRouteParam(req.params.key);
    if (!app_id || !secret_key) {
      return res.status(400).json({ error: 'Invalid app id or secret key' });
    }

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const secretsManager = getSecretsManager();
    const secret = await secretsManager.getSecret(app_id, secret_key);

    if (!secret) {
      return res.status(404).json({ error: 'Secret not found' });
    }

    return res.json(secret);
  } catch (error: any) {
    logger.error('[SecretsManager] get error:', error);
    return res.status(500).json({
      error: 'Failed to get secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PUT /api/v1/generator/secrets/:id/:key
 * Update a secret (creates new version) (ADMIN ONLY)
 */
generatorRouter.put('/secrets/:id/:key', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    const secret_key = getSingleRouteParam(req.params.key);
    if (!app_id || !secret_key) {
      return res.status(400).json({ error: 'Invalid app id or secret key' });
    }
    const { secret_value, expires_at } = req.body;

    if (!secret_value || typeof secret_value !== 'string') {
      return res.status(400).json({ error: 'secret_value is required' });
    }

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const secretsManager = getSecretsManager();
    const input: UpdateSecretInput = {
      secret_value,
      expires_at: expires_at ? new Date(expires_at) : undefined,
    };

    const result = await secretsManager.updateSecret(app_id, secret_key, input);

    logger.info(`[SecretsManager] Updated secret ${secret_key} for app ${app_id}`);
    return res.json(result);
  } catch (error: any) {
    logger.error('[SecretsManager] update error:', error);
    return res.status(500).json({
      error: 'Failed to update secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/v1/generator/secrets/:id/:key
 * Delete a secret (ADMIN ONLY)
 */
generatorRouter.delete('/secrets/:id/:key', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    const secret_key = getSingleRouteParam(req.params.key);
    if (!app_id || !secret_key) {
      return res.status(400).json({ error: 'Invalid app id or secret key' });
    }

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const secretsManager = getSecretsManager();
    const deleted = await secretsManager.deleteSecret(app_id, secret_key);

    if (!deleted) {
      return res.status(404).json({ error: 'Secret not found' });
    }

    logger.info(`[SecretsManager] Deleted secret ${secret_key} for app ${app_id}`);
    return res.json({ success: true });
  } catch (error: any) {
    logger.error('[SecretsManager] delete error:', error);
    return res.status(500).json({
      error: 'Failed to delete secret',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/generator/secrets/:id/:key/rotate
 * Rotate a secret (increment version, re-encrypt) (ADMIN ONLY)
 */
generatorRouter.post(
  '/secrets/:id/:key/rotate',
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const app_id = getSingleRouteParam(req.params.id);
      const secret_key = getSingleRouteParam(req.params.key);
      if (!app_id || !secret_key) {
        return res.status(400).json({ error: 'Invalid app id or secret key' });
      }

      // Verify app ownership
      const appCheck = await pool.query(
        `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
        [app_id, user.id]
      );

      if (appCheck.rows.length === 0) {
        return res.status(404).json({ error: 'App not found' });
      }

      const secretsManager = getSecretsManager();
      const result = await secretsManager.rotateSecret(app_id, secret_key);

      logger.info(`[SecretsManager] Rotated secret ${secret_key} for app ${app_id}`);
      return res.json(result);
    } catch (error: any) {
      logger.error('[SecretsManager] rotate error:', error);
      return res.status(500).json({
        error: 'Failed to rotate secret',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * POST /api/v1/generator/preview/:id
 * Start a live preview server for an app (ADMIN ONLY)
 */
generatorRouter.post('/preview/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    if (!app_id) return res.status(400).json({ error: 'Invalid app id' });
    const { port, timeout_minutes } = req.body;

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const livePreviewManager = getLivePreviewManager();
    const config: PreviewConfig = {
      app_id,
      port,
      timeout_minutes,
    };

    const preview = await livePreviewManager.startPreview(config);

    logger.info(`[LivePreview] Started preview for app ${app_id}`);
    return res.json({
      app_id: preview.app_id,
      url: preview.url,
      port: preview.port,
      status: preview.status,
    });
  } catch (error: any) {
    logger.error('[LivePreview] start error:', error);
    return res.status(500).json({
      error: 'Failed to start preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/preview/:id
 * Get preview status for an app (ADMIN ONLY)
 */
generatorRouter.get('/preview/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    if (!app_id) return res.status(400).json({ error: 'Invalid app id' });

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const livePreviewManager = getLivePreviewManager();
    const preview = livePreviewManager.getPreviewStatus(app_id);

    if (!preview) {
      return res.status(404).json({ error: 'Preview not found' });
    }

    return res.json({
      app_id: preview.app_id,
      url: preview.url,
      port: preview.port,
      status: preview.status,
      created_at: preview.created_at,
      last_updated: preview.last_updated,
    });
  } catch (error: any) {
    logger.error('[LivePreview] get status error:', error);
    return res.status(500).json({
      error: 'Failed to get preview status',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/v1/generator/preview/:id
 * Stop a preview server for an app (ADMIN ONLY)
 */
generatorRouter.delete('/preview/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    if (!app_id) return res.status(400).json({ error: 'Invalid app id' });

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const livePreviewManager = getLivePreviewManager();
    const stopped = await livePreviewManager.stopPreview(app_id);

    if (!stopped) {
      return res.status(404).json({ error: 'Preview not found' });
    }

    logger.info(`[LivePreview] Stopped preview for app ${app_id}`);
    return res.json({ success: true });
  } catch (error: any) {
    logger.error('[LivePreview] stop error:', error);
    return res.status(500).json({
      error: 'Failed to stop preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/generator/preview/:id/restart
 * Restart a preview server (trigger hot-reload) (ADMIN ONLY)
 */
generatorRouter.post('/preview/:id/restart', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const app_id = getSingleRouteParam(req.params.id);
    if (!app_id) return res.status(400).json({ error: 'Invalid app id' });

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const livePreviewManager = getLivePreviewManager();
    const preview = await livePreviewManager.restartPreview(app_id);

    logger.info(`[LivePreview] Restarted preview for app ${app_id}`);
    return res.json({
      app_id: preview.app_id,
      url: preview.url,
      port: preview.port,
      status: preview.status,
    });
  } catch (error: any) {
    logger.error('[LivePreview] restart error:', error);
    return res.status(500).json({
      error: 'Failed to restart preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/generator/previews
 * List all active previews (ADMIN ONLY)
 */
generatorRouter.get('/previews', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const livePreviewManager = getLivePreviewManager();
    const previews = livePreviewManager.listActivePreviews();

    // Filter to only show user's previews
    const userAppIds = (
      await pool.query(`SELECT id FROM generated_apps WHERE user_id = $1`, [user.id])
    ).rows.map((row) => row.id);

    const userPreviews = previews.filter((p) => userAppIds.includes(p.app_id));

    return res.json({ previews: userPreviews });
  } catch (error: any) {
    logger.error('[LivePreview] list error:', error);
    return res.status(500).json({
      error: 'Failed to list previews',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/predictions/analyze
 * Run prediction engines on a generated app (ADMIN ONLY)
 */
generatorRouter.post('/predictions/analyze', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { app_id, blueprint, generated_files } = req.body;

    if (!app_id) {
      return res.status(400).json({ error: 'app_id is required' });
    }

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const predictionsManager = getPredictionsIntegrationManager();
    const analysis = await predictionsManager.analyzeApp({
      app_id,
      blueprint,
      generated_files,
    });

    logger.info(`[PredictionsIntegration] Analysis completed for app ${app_id}`);
    return res.json(analysis);
  } catch (error: any) {
    logger.error('[PredictionsIntegration] analyze error:', error);
    return res.status(500).json({
      error: 'Failed to analyze app',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/predictions/apply
 * Apply prediction insights to generated code (ADMIN ONLY)
 */
generatorRouter.post('/predictions/apply', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { app_id, generated_files, analysis } = req.body;

    if (!app_id || !generated_files) {
      return res.status(400).json({ error: 'app_id and generated_files are required' });
    }

    // Verify app ownership
    const appCheck = await pool.query(
      `SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2`,
      [app_id, user.id]
    );

    if (appCheck.rows.length === 0) {
      return res.status(404).json({ error: 'App not found' });
    }

    const predictionsManager = getPredictionsIntegrationManager();
    const improvedFiles = await predictionsManager.applyInsights(generated_files, analysis);

    logger.info(`[PredictionsIntegration] Applied insights for app ${app_id}`);
    return res.json({
      app_id,
      improvedFiles,
      message: 'Insights applied successfully',
    });
  } catch (error: any) {
    logger.error('[PredictionsIntegration] apply error:', error);
    return res.status(500).json({
      error: 'Failed to apply insights',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/predictions/engines
 * List available prediction engines (ADMIN ONLY)
 */
generatorRouter.get('/predictions/engines', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const predictionsManager = getPredictionsIntegrationManager();
    const engines = predictionsManager.getEngines();

    return res.json({ engines });
  } catch (error: any) {
    logger.error('[PredictionsIntegration] engines error:', error);
    return res.status(500).json({
      error: 'Failed to list engines',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default generatorRouter;
