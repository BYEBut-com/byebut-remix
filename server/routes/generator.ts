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
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';

export const generatorRouter = Router();

// Type guards
function isValidTemplate(value: any): value is TemplateType {
  return ['wellness', 'parental', 'co2', 'biomimesis'].includes(value);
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
    } = req.body;

    // Validate input
    if (!isValidTemplate(template)) {
      return res.status(400).json({ error: 'Invalid template (must be wellness, parental, or co2)' });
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

    const app_id = uuidv4();
    const user_id = user.id;

    // Create draft entry in DB
    try {
      await pool.query(
        `INSERT INTO generated_apps 
         (id, user_id, app_name, template, description, region, features, customization, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [app_id, user_id, app_name, template, description, region, JSON.stringify(features), JSON.stringify(customization), 'generating']
      );
    } catch (dbError: any) {
      // Check for unique constraint violation
      if (dbError.code === '23505') {
        return res.status(400).json({ error: 'App with this name already exists for your account' });
      }
      throw dbError;
    }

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

      // Create manifest
      const manifest = {
        name: app_name,
        template,
        version: '0.1.0',
        region,
        features,
        file_count: files.size,
        generated_timestamp: new Date().toISOString(),
      };

      // Convert Map to JSON-serializable object
      const filesJson: Record<string, string> = {};
      for (const [filepath, content] of files.entries()) {
        filesJson[filepath] = content;
      }

      // Update DB with generated code
      await pool.query(
        `UPDATE generated_apps 
         SET status = $2, generated_files = $3, manifest = $4, generated_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [app_id, 'generated', JSON.stringify(filesJson), JSON.stringify(manifest)]
      );

      logger.info(`[GeneratorAPI] Successfully generated app ${app_id}`);

      return res.json({
        id: app_id,
        app_name,
        template,
        status: 'generated',
        manifest,
        download_url: `/api/v1/generator/apps/${app_id}/download`,
      });
    } catch (genError: any) {
      logger.error(`[GeneratorAPI] Generation failed for ${app_id}:`, genError);

      // Update DB with error
      await pool.query(
        `UPDATE generated_apps 
         SET status = $2, error_message = $3, updated_at = NOW()
         WHERE id = $1`,
        [app_id, 'error', genError instanceof Error ? genError.message : 'Unknown error']
      );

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
      customization: typeof app.customization === 'string' ? JSON.parse(app.customization) : app.customization,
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
 * Download generated app as ZIP (ADMIN ONLY)
 */
generatorRouter.get('/apps/:id/download', requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = (req as AuthenticatedRequest).user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    const user_id = user.id;
    const appId = Array.isArray(id) ? id[0] : id;

    if (!appId) {
      return res.status(400).json({ error: 'App id is required' });
    }

    const result = await pool.query(
      `SELECT generated_files, app_name
       FROM generated_apps
       WHERE id = $1 AND user_id = $2 AND status = 'generated'`,
      [appId, user_id]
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
    const filesObj = typeof generated_files === 'string' ? JSON.parse(generated_files) : generated_files;

    for (const [filepath, content] of Object.entries(filesObj)) {
      files.set(filepath, content as string);
    }

    // Generate ZIP
    const zipBuffer = await ZipGenerator.createZip(files, app_name);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${app_name.toLowerCase().replace(/\s+/g, '-')}-${appId.slice(0, 8)}.zip"`);
    res.setHeader('Content-Length', zipBuffer.length);
    return res.send(zipBuffer);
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
      features: ['sentiment_tracking', 'screen_time_analytics', 'activity_classification', 'daily_insights'],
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

export default generatorRouter;
