// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * ByeBut Backend - Node.js/Express Server
 *
 * Responsibilities:
 * - Authentication (JWT)
 * - User/device management
 * - Proxy to Rust sidecar for heavy computations
 * - Database operations (PostgreSQL)
 * - Mercado Pago payments & billing
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Port: 3102 (frontend on 3100, rust-sidecar on 8080)
 */

import 'dotenv/config';
// Power wake patch: DEBE ser el primer import de side-effects — envuelve
// fetch/axios.create/axios default para wake-on-demand de sidecars
// dormibles (ver services/powerWakePatch.ts).
import './services/powerWakePatch.js';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { z } from 'zod';
import { logger } from './services/logger.js';
import { checkDatabaseHealth } from './services/dbCheck.js';
import { initializePool, closePool, getPoolStats } from './services/dbPool.js';
import { RustSidecarBridge } from './services/rustBridge.js';
import { checkRedisHealth } from './services/redisCheck.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { secretManager } from './services/secretManager.js';
import { startOAuthTokenRefreshCron } from './cron/oauthTokenRefresh.js';
import { loadAccessTokenFromDatabase } from './services/mercadoPago.js';
import { startDunningCron } from './scripts/dunningCronJob.js';
import { startEmailCron } from './cron/emailCron.js';
import { startStakingApyCron } from './cron/stakingApyCron.js';
import { startPaymentReconciliationCron } from './cron/paymentReconciliation.js';
import { startDistillationCron } from './cron/distillationLoopCron.js';
import { startByeLedgerScrubCron } from './cron/byeLedgerScrubCron.js';
import { startQueueProcessor } from './jobs/queue-processor.js';
import { requireAuthDevBypass, requireAdmin } from './middleware/auth.js';
import { openApiSpec } from './openapi.js';
import { healthCheck, readinessCheck } from './routes/health.js';
import swaggerUi from 'swagger-ui-express';
import { generalRateLimiter } from './middleware/rateLimiter.js';
import { initializeWebSocketServer } from './services/websocketServer.js';
import esgUnifiedRoutes from './routes/esg_unified.js';
import adsRoutes from './routes/ads.js';
import { startSystemEventBus } from './services/systemEventBus.js';
import { attachRustWsProxy } from './services/rustWsProxy.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorTracker } from './middleware/errorTracker.js';
import { metricsCollector } from './middleware/metrics.js';
import { geoBlockMiddleware } from './middleware/geo-block.js';
import { panicModeMiddleware } from './middleware/panicMode.js';
import panicRoutes from './routes/panic.js';
import { threatBanMiddleware } from './middleware/threatBan.js';
import threatRoutes from './routes/threats.js';
import { checkR2Health, r2Config } from './services/storageR2.js';
import { loadRoutes } from './routes/loader.js';
import { shutdownRedisConnections } from './services/redisLifecycle.js';

// Constants
const DEFAULT_PORT = 3102;
const FRONTEND_PORT = 3100;
const SWAGGER_PATH = '/api-docs';
const HEALTH_CHECK_PATH = '/health';
const SWAGGER_TITLE = 'ByeBut API';
const SWAGGER_DESCRIPTION = 'ByeBut Backend API Documentation';

// Initialize secret manager and validate all secrets
if (!secretManager.initialize()) {
  logger.error('Failed to initialize Secret Manager. Server cannot start safely.');
  logger.error('Validation errors:', secretManager.getValidationErrors());
  process.exit(1);
}

// ─── Validate Mercado Pago environment variables ──────────────────────────
const MercadoPagoEnvSchema = z.object({
  MERCADOPAGO_ACCESS_TOKEN: z.string().min(1, 'MERCADOPAGO_ACCESS_TOKEN is required'),
  MERCADOPAGO_PUBLIC_KEY: z.string().min(1, 'MERCADOPAGO_PUBLIC_KEY is required'),
  MERCADOPAGO_WEBHOOK_SECRET: z.string().optional(),
  FORCE_SIMULATION_MODE: z.enum(['true', 'false']).optional(),
});

const mercadoPagoEnvValidation = MercadoPagoEnvSchema.safeParse({
  MERCADOPAGO_ACCESS_TOKEN: process.env.MERCADOPAGO_ACCESS_TOKEN,
  MERCADOPAGO_PUBLIC_KEY: process.env.MERCADOPAGO_PUBLIC_KEY,
  MERCADOPAGO_WEBHOOK_SECRET: process.env.MERCADOPAGO_WEBHOOK_SECRET,
  FORCE_SIMULATION_MODE: process.env.FORCE_SIMULATION_MODE,
});

if (!mercadoPagoEnvValidation.success) {
  logger.error('Missing required Mercado Pago environment variables for checkout functionality');
  logger.error('Validation errors:', mercadoPagoEnvValidation.error.issues);
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  } else {
    logger.warn(
      'Continuing in development mode, but payments will fail. Configure .env for checkout to work.'
    );
  }
}

const app = express();
const PORT = process.env.PORT || 3102;
const isProductionRuntime =
  process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT);
const HOST = process.env.HOST || (isProductionRuntime ? '0.0.0.0' : '127.0.0.1');

// ─── Trust Proxy (Railway/reverse proxy compatibility) ───────────────────────
// Railway and other cloud providers use reverse proxies, so we need to trust
// the X-Forwarded-* headers for proper IP detection and rate limiting
app.set('trust proxy', 1);

const RUST_SIDECAR_URL =
  process.env.RUST_SIDECAR_URL ||
  (process.env.NODE_ENV === 'production' ? 'http://rust-sidecar:8080' : 'http://localhost:8080');

// ─── Seguridad: Helmet (headers HTTP seguros) ─────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", process.env.SUPABASE_URL || ''],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);

// ─── CORS restrictivo por origen ──────────────────────────────────────────
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  process.env.FRONTEND_URL ||
  'http://localhost:3100'
)
  .split(',')
  .map((o) => o.trim());

if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('https://www.byebut.com');
  allowedOrigins.push('https://byebut.com');
}
allowedOrigins.push('https://ais-dev-pmuogwevcylqfoizbucd4v-938241340707.us-east1.run.app');

const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        isDevelopment &&
        (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
      ) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) return callback(null, true);
      console.warn('[CORS] Blocked origin:', origin);
      return callback(new Error(`CORS: Origin '${origin}' not allowed`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Origin',
      'X-Requested-With',
      'Content-Type',
      'Accept',
      'Authorization',
      'X-Tenant-ID',
      'baggage',
    ],
    credentials: true,
  })
);

// ─── Compression (gzip/deflate for responses) ─────────────────────────────
app.use(
  compression({
    filter: (req, res) => {
      if (req.headers['x-no-compression']) {
        return false;
      }
      return compression.filter(req, res);
    },
    level: 6, // Balance between speed and compression ratio
  })
);

// ─── Body parsers ──────────────────────────────────────────────────────────
// Límite aumentado para endpoints de audio/speech que envían samples grandes
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ─── Cookies (httpOnly session tokens) ──────────────────────────────────────
import cookieParser from 'cookie-parser';
app.use(cookieParser());

// ─── Monitoring middlewares ───────────────────────────────────────────────
app.use(requestLogger);
app.use(metricsCollector);
app.use(errorTracker);

// ─── Health checks ─────────────────────────────────────────────────────────
app.get('/health', healthCheck);
app.get('/salud', healthCheck); // Alias para Railway health check (español)
app.get('/ready', readinessCheck);

// Initialize Rust bridge
export const rustBridge = new RustSidecarBridge(RUST_SIDECAR_URL, {
  timeout: 5000,
  metricsEnabled: true,
});

app.get('/api/ping', (_req: Request, res: Response) => {
  res.status(200).json({ ok: true });
});

const HEALTH_DEPENDENCY_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, fallback: T, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) =>
      setTimeout(() => {
        logger.warn(`Health check dependency timed out: ${label}`);
        resolve(fallback);
      }, HEALTH_DEPENDENCY_TIMEOUT_MS)
    ),
  ]);
}

app.get('/api/health', async (_req: Request, res: Response) => {
  const [database, redis, rust] = await Promise.all([
    withTimeout(
      checkDatabaseHealth(),
      { status: 'unhealthy' as const, message: 'health check timeout' },
      'database'
    ),
    withTimeout(
      checkRedisHealth(),
      {
        status: 'degraded' as const,
        configured: !!process.env.REDIS_URL,
        message: 'health check timeout',
      },
      'redis'
    ),
    withTimeout(
      rustBridge.healthCheck().catch(() => ({ status: 'down' })),
      { status: 'down' },
      'rust-sidecar'
    ),
  ]);
  const rustStatus = rust.status === 'ok' || rust.status === 'healthy' ? 'up' : 'down';
  const overallStatus =
    database.status === 'unhealthy'
      ? 'unhealthy'
      : database.status !== 'healthy' || rustStatus === 'down' || redis.status === 'degraded'
        ? 'degraded'
        : 'healthy';

  res.status(database.status === 'unhealthy' ? 503 : 200).json({
    status: overallStatus,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    sidecar: rustStatus === 'down' ? 'down' : 'up',
    services: {
      node: { status: 'up' },
      database: { status: database.status, latencyMs: database.latencyMs },
      redis: {
        status: redis.status,
        configured: redis.configured,
        latencyMs: redis.latencyMs,
        message: redis.configured
          ? 'Caching is optional.'
          : 'Caching is optional and not configured.',
      },
      compute: {
        status: rustStatus,
        message: 'Local compute is optional for the core API.',
      },
    },
  });
});

app.get('/api/health/admin', async (req: Request, res: Response) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token || token !== process.env.ADMIN_HEALTH_TOKEN) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Admin token required for detailed health check',
      });
    }

    const [rustHealth, dbHealth, redisHealth] = await Promise.all([
      withTimeout(rustBridge.healthCheck(), { status: 'down' }, 'rust-sidecar'),
      withTimeout(
        checkDatabaseHealth(),
        { status: 'unhealthy' as const, message: 'health check timeout' },
        'database'
      ),
      withTimeout(
        checkRedisHealth(),
        {
          status: 'degraded' as const,
          configured: !!process.env.REDIS_URL,
          message: 'health check timeout',
        },
        'redis'
      ),
    ]);

    const sidecarUp = rustHealth.status === 'ok' || rustHealth.status === 'healthy';
    const databaseCritical = dbHealth.status === 'unhealthy';
    const isDegraded = !sidecarUp || redisHealth.status === 'degraded';
    const poolStats = getPoolStats();

    return res.status(databaseCritical ? 503 : 200).json({
      status: databaseCritical ? 'unhealthy' : isDegraded ? 'degraded' : 'healthy',
      timestamp: new Date().toISOString(),
      sidecar: sidecarUp ? 'up' : 'down',
      services: {
        node: {
          status: 'up',
          version: process.version,
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          cpuUsage: process.cpuUsage(),
        },
        database: { ...dbHealth, pool: poolStats },
        redis: redisHealth,
        rust: rustHealth,
      },
    });
  } catch (error) {
    res.status(503).json({
      status: 'degraded',
      timestamp: new Date().toISOString(),
      sidecar: 'down',
      services: {
        node: { status: 'up', version: process.version },
        redis: { status: 'degraded', message: 'Redis check failed during admin health check' },
        rust: { status: 'down', error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
    return;
  }
});

app.get('/api/health/r2', async (_req: Request, res: Response) => {
  const health = await checkR2Health();
  // Estado honesto: 'ok' | 'unconfigured' (not_configured) | 'error' (unhealthy + reason).
  const normalized = {
    ...health,
    service: 'r2-storage',
    status:
      health.status === 'ok'
        ? 'ok'
        : health.status === 'unconfigured'
          ? 'not_configured'
          : 'unhealthy',
  };

  res.status(200).json(normalized);
});

// Redis health check endpoint (using static import)
app.get('/api/health/redis', async (_req: Request, res: Response) => {
  try {
    const result = await checkRedisHealth();
    // Redis is optional - always return 200 for graceful degradation
    res.status(200).json({ service: 'redis', ...result });
  } catch (error) {
    // If checkRedisHealth fails, return degraded status
    logger.warn('[RedisHealth] Check failed, returning degraded status', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(200).json({
      service: 'redis',
      status: 'degraded',
      configured: true,
      message: 'Redis health check failed. System will work without caching.',
    });
  }
});

// Bucket/accountId/endpoint de R2 son configuración interna — admin only.
app.get('/api/r2/config', requireAdmin, (_req: Request, res: Response) => {
  res.json({
    bucket: r2Config.bucket,
    accountId: r2Config.accountId,
    endpoint: r2Config.endpoint,
    isConfigured: r2Config.isConfigured,
  });
});

// Métricas del compute interno + uptime — admin only (el detalle ya
// existía en /api/metrics/admin con token; este quedaba público).
app.get('/api/metrics', requireAdmin, (_req: Request, res: Response) => {
  const metrics = rustBridge.getMetrics();
  res.json({
    timestamp: new Date().toISOString(),
    rust_sidecar: { sidecar_unreachable: metrics.sidecarUnreachableCount, status: 'operational' },
    node: { uptime: process.uptime() },
  });
});

app.get('/api/metrics/admin', (req: Request, res: Response) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token || token !== process.env.ADMIN_HEALTH_TOKEN) {
    return res
      .status(401)
      .json({ error: 'UNAUTHORIZED', message: 'Admin token required for detailed metrics' });
  }

  const metrics = rustBridge.getMetrics();
  const poolStats = getPoolStats();

  res.json({
    timestamp: new Date().toISOString(),
    rust_sidecar: { ...metrics, sidecar_unreachable: metrics.sidecarUnreachableCount },
    node: { memory: process.memoryUsage(), uptime: process.uptime(), cpuUsage: process.cpuUsage() },
    database: { pool: poolStats },
  });
  return;
});

// ─── Geo-Blocking Middleware (OFAC SDN List) ───────────────────────────────
// Aplicar geo-blocking a todas las rutas excepto health checks
// Bloquea IPs de jurisdicciones sancionadas
// OPTIMIZADO: Ahora con cache de 1 hora para evitar timeouts
app.use(geoBlockMiddleware);

// ─── Threat Mesh (red P2P de vacunas de seguridad) ────────────────────────
// Se monta ANTES del panic mode: las alertas de amenazas deben seguir
// propagándose aunque el sistema esté congelado. El ban de IPs de la malla
// aplica en el edge, antes del rate limiter.
app.use(threatBanMiddleware);
app.use('/api/v1/threats', threatRoutes);

// ─── Panic Mode (interruptor global de emergencia) ─────────────────────────
// Si está activo, todo el API responde 503 excepto health checks y los
// endpoints de control del propio panic mode. Se monta antes del rate
// limiter y de las rutas de negocio para congelar el sistema rápido.
app.use(panicModeMiddleware);
app.use('/api/admin/panic', panicRoutes);

// Bridge routes – proxy to Rust sidecar
// Swarm status con x-tenant-id controlado por el cliente — admin only.
app.get('/api/bridge/swarm/status', requireAdmin, async (req: Request, res: Response) => {
  const tenantId = (req.headers['x-tenant-id'] as string) || 'default_family';

  try {
    const result = await rustBridge.getSwarmStatus(tenantId);
    return res.json(result);
  } catch (error) {
    return res.status(503).json({
      error: 'Service Unavailable',
      message: 'Rust sidecar is not responding',
      timestamp: new Date().toISOString(),
    });
  }
});

// ─── Rate limiting general ─────────────────────────────────────────────────
app.use('/api', generalRateLimiter);

// ─── GraphQL endpoint — REMOVIDO (2026-12) ────────────────────────────────
// El "handler" era un regex sobre el string de query (no GraphQL real),
// subscriptions eran código muerto sin transporte, y no había NINGÚN
// consumidor en landing-next ni en server/routes (verificado con rg).
// Se eliminaron server/graphql/, services/subscriptionEventEmitter.ts y
// el test graphql-subscriptions-bug-condition. Si se necesita GraphQL de
// verdad, implementar con graphql-js + yoga/express middleware.

// ─── Ruta raíz ─────────────────────────────────────────────────────────────
app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'ByeBut API Server',
    version: '1.0.0',
    api_version: 'v1.0.0',
    status: 'running',
    health: '/health',
  });
});

// ─── API Version Endpoint ──────────────────────────────────────────────────
app.get('/api/version', (_req: Request, res: Response) => {
  res.json({
    version: '1.0.0',
    api_version: 'v1.0.0',
    status: 'stable',
    released: '2026-10-15',
    breaking_changes: [],
    deprecations: [],
  });
});

// File & image analysis: /api/v1/analyze/{file,image} vive en
// routes/analyze.ts (proxy multipart al monolito :8080) — montado por
// loadRoutes. El stub 501 anterior quedó obsoleto: el sidecar sí
// implementa ambos endpoints.

// ─── OpenAPI / Swagger documentation ──────────────────────────────────────
// The spec includes internal operations; all OpenAPI and Swagger routes
// require an administrator session.
app.get('/api/openapi.json', requireAdmin, (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.json(openApiSpec);
});

app.use(
  '/api/docs',
  requireAdmin,
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'ByeBut API Docs',
    customCss: '.swagger-ui .topbar { background-color: #0f172a; }',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      tryItOutEnabled: true,
    },
  })
);

// Versioned API documentation (v1)
app.use(
  '/api/v1/docs',
  requireAdmin,
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'ByeBut API Docs v1',
    customCss: '.swagger-ui .topbar { background-color: #0f172a; }',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      tryItOutEnabled: true,
    },
  })
);

// ── Compatibility alias: /api-docs (matches SWAGGER_PATH constant) ─────────
// Admin-gated Swagger UI with relaxed CSP for its bundled assets.
app.use(
  SWAGGER_PATH, // '/api-docs'
  requireAdmin,
  (_req: Request, res: Response, next: NextFunction) => {
    // Swagger UI loads scripts/styles from its own bundle — override Helmet's
    // restrictive CSP only for this path so the UI renders correctly.
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "connect-src 'self'",
        "font-src 'self' data:",
      ].join('; ')
    );
    next();
  },
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'ByeBut API — Interactive Docs',
    customCss: `
      .swagger-ui .topbar { background-color: #0f172a; }
      .swagger-ui .topbar .download-url-wrapper { display: none; }
      .swagger-ui .info .title { color: #f8fafc; }
    `,
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      tryItOutEnabled: true,
      docExpansion: 'list',
      defaultModelsExpandDepth: 2,
      url: '/api/openapi.json',
    },
  })
);

// ─── Tenant Isolation Middleware (P2-1) ───────────────────────────────────────
// Apply optional tenant isolation to all API routes
// Enterprise customers can use x-tenant-id header for multi-tenancy
// NOTA: debe montarse ANTES de loadRoutes — si va después, Express nunca lo
// ejecuta para requests que un router ya manejó (middleware muerto).
import { optionalTenant } from './middleware/tenant.js';
app.use('/api', optionalTenant);

// ─── API Version Headers ─────────────────────────────────────────────────────
// Add API version headers to all responses
app.use((req, res, next) => {
  res.setHeader('X-API-Version', '1.0.0');
  res.setHeader('X-API-Status', 'stable');
  if (req.tenantId) {
    res.setHeader('X-Tenant-ID', req.tenantId);
  }
  next();
});

// ─── Mount all business routes ─────────────────────────────────────────────
loadRoutes(app);

// BYEGlyph (/api/v1/glyphs) y Market Reports (/api/v1/market-reports) se
// montan dentro de loadRoutes → apiV1Router (server/routes/loader.ts) para
// que el wiring-audit los vea; siguen heredando panicModeMiddleware igual.

// ==============================================
// TIMELINE HEALTH ENDPOINTS
// ==============================================
// NOTA: deben registrarse ANTES de notFoundHandler/errorHandler — si van
// después, Express responde 404 y estas rutas son inalcanzables.
import {
  timelineHealthCheck,
  livenessProbe,
  readinessProbe,
  metricsEndpoint,
} from './routes/timeline-health.js';

// /health/timeline expone pool stats, memoria, CPUs y SUPABASE_URL — interno.
// /metrics (Prometheus) igual: métricas de proceso detalladas. Admin only.
// Los probes de orquestación (liveness/readiness) quedan públicos y mínimos.
app.get('/health/timeline', requireAdmin, timelineHealthCheck);
app.get('/health/liveness', livenessProbe); // Liveness probe for Kubernetes/Railway
app.get('/health/readiness', readinessProbe); // Readiness probe for load balancers
app.get('/metrics', requireAdmin, metricsEndpoint);

// Health endpoints with version prefix
app.get('/api/v1/health', healthCheck);
app.get('/api/v1/health/timeline', requireAdmin, timelineHealthCheck);

// 404 handler
app.use(notFoundHandler);

// Centralized error handler
app.use(errorHandler);

// Process exception handlers for global safety
process.on('uncaughtException', (err: Error) => {
  logger.error('CRITICAL: Uncaught Exception detected', err);
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('CRITICAL: Unhandled Rejection detected', reason);
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────
async function gracefulShutdown(signal: string) {
  logger.info(`${signal} received — starting graceful shutdown`);
  try {
    const { stopChallengeProgressJob } = await import('./services/challengeProgressService.js');
    stopChallengeProgressJob();
  } catch {
    /* job may not have started */
  }
  try {
    await closePool();
  } catch {
    /* pool already closed */
  }
  try {
    await shutdownRedisConnections();
  } catch {
    /* redis already closed */
  }
  logger.info('Graceful shutdown complete.');
  process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Initialize database pool and start server
async function startServer() {
  try {
    // ─── Redis Health Check (FAIL-FAST) ──────────────────────────────────────
    // Per P0-5: Redis is REQUIRED for production. Fail fast if unavailable.
    const redisHealthAtStartup = await checkRedisHealth();

    if (process.env.NODE_ENV === 'production' || process.env.REDIS_REQUIRED === 'true') {
      // Production or explicitly required: Redis MUST be available
      if (redisHealthAtStartup.status !== 'healthy') {
        logger.error('🚨 CRITICAL: Redis health check failed at startup', {
          status: redisHealthAtStartup.status,
          message: redisHealthAtStartup.message,
          configured: redisHealthAtStartup.configured,
          environment: process.env.NODE_ENV,
        });
        logger.error(
          '❌ Redis is REQUIRED for this environment. Cannot proceed without a healthy Redis connection.'
        );
        logger.error('   Environment: ' + process.env.NODE_ENV);
        logger.error('   REDIS_URL: ' + (process.env.REDIS_URL ? '✓ set' : '✗ not set'));
        process.exit(1);
      }
      logger.info('✅ Redis health check passed at startup', {
        status: redisHealthAtStartup.status,
        latencyMs: redisHealthAtStartup.latencyMs,
      });
    } else {
      // Development: Redis is optional but log status
      if (redisHealthAtStartup.status === 'healthy') {
        logger.info('✅ Redis is healthy and ready for use', {
          latencyMs: redisHealthAtStartup.latencyMs,
        });
      } else if (redisHealthAtStartup.configured) {
        logger.warn('⚠️  Redis is configured but not healthy. System will work without caching.', {
          status: redisHealthAtStartup.status,
          message: redisHealthAtStartup.message,
        });
      } else {
        logger.info('ℹ️  Redis is not configured. System will work without caching.', {
          message: redisHealthAtStartup.message,
        });
      }
    }

    try {
      await initializePool();
    } catch (dbError) {
      logger.warn(
        '⚠️  Database pool initialization failed - continuing without direct PostgreSQL connection'
      );
    }

    // UMS metrics producer: emite métricas reales del proceso a Redis cada
    // UMS_PRODUCER_INTERVAL_MS (default 60s). Observabilidad, no background
    // job de negocio — corre siempre; fail-safe si Redis no está disponible.
    try {
      const { startMetricsProducer } = await import('./services/metricsProducer.js');
      startMetricsProducer();
    } catch (metricsProducerError) {
      logger.warn('⚠️  metricsProducer initialization failed', {
        error:
          metricsProducerError instanceof Error
            ? metricsProducerError.message
            : String(metricsProducerError),
      });
    }

    const backgroundJobsEnabled =
      isProductionRuntime || process.env.ENABLE_BACKGROUND_JOBS === 'true';
    if (backgroundJobsEnabled) {
      try {
        await loadAccessTokenFromDatabase();
        startOAuthTokenRefreshCron();
        logger.info('🔐 OAuth token refresh cron job initialized');
      } catch (oauthError) {
        logger.warn(
          '⚠️  OAuth token refresh initialization failed - continuing without automatic refresh'
        );
      }

      try {
        startDunningCron();
        logger.info('💳 Dunning cron job initialized');
      } catch (dunningError) {
        logger.warn(
          '⚠️  Dunning cron job initialization failed - continuing without automated payment retries'
        );
      }

      try {
        startEmailCron();
        logger.info('📧 Email cron job initialized (trial-to-paid automation)');
      } catch (emailError) {
        logger.warn(
          '⚠️  Email cron job initialization failed - continuing without automated email notifications'
        );
      }

      try {
        startStakingApyCron();
        logger.info('🏦 Staking APY distribution cron job initialized');
      } catch (stakingError) {
        logger.warn(
          '⚠️  Staking APY cron job initialization failed - continuing without automated staking rewards'
        );
      }

      try {
        startDistillationCron();
        logger.info('🧠 Distillation loop cron job initialized (knowledge harvesting)');
      } catch (distillError) {
        logger.warn(
          '⚠️  Distillation loop cron initialization failed - continuing without automated knowledge harvesting'
        );
      }

      try {
        const { startByeAnchorCron } = await import('./cron/byeSnapshotAnchorCron.js');
        startByeAnchorCron();
        logger.info('🔗 Wallet snapshot anchor cron job initialized (daily L1 checkpoint)');
      } catch (anchorError) {
        logger.warn(
          '⚠️  Wallet anchor cron initialization failed - continuing without L1 checkpoints'
        );
      }

      try {
        const { startHeartbeatSyncCron } = await import('./cron/heartbeatSync.js');
        startHeartbeatSyncCron();
        logger.info('💓 Heartbeat sync cron job initialized (Redis → Postgres)');
      } catch (heartbeatSyncError) {
        logger.warn(
          '⚠️  Heartbeat sync cron job initialization failed - heartbeats will sync synchronously'
        );
      }

      try {
        const { startNFTYieldDistributionCron } =
          await import('./cron/nftYieldDistributionCron.js');
        startNFTYieldDistributionCron();
        logger.info('🌿 NFT yield distribution cron job initialized (every 24h)');
      } catch (nftYieldError) {
        logger.warn(
          '⚠️  NFT yield cron job initialization failed - continuing without automated yield distribution'
        );
      }

      try {
        startPaymentReconciliationCron();
        logger.info('💰 Payment reconciliation cron job initialized');
      } catch (reconciliationError) {
        logger.warn(
          '⚠️  Payment reconciliation cron job initialization failed - continuing without automated payment reconciliation'
        );
      }

      try {
        startByeLedgerScrubCron();
        logger.info('🧮 $BYE ledger scrub (ECC parity) cron initialized');
      } catch (scrubError) {
        logger.warn(
          '⚠️  $BYE ledger scrub cron initialization failed - continuing without ECC scrub'
        );
      }

      try {
        startQueueProcessor();
        logger.info('📤 Marketing queue processor initialized (30s interval)');
      } catch (queueError) {
        logger.warn(
          '⚠️  Marketing queue processor initialization failed - continuing without background queue processing'
        );
      }

      // Limpiezas diarias que antes eran scripts one-shot huérfanos
      // (npm scripts *:cron sin scheduler externo). Ahora corren in-app.
      try {
        const { startVerificationCleanupCron } = await import('./scripts/verificationCronJob.js');
        startVerificationCleanupCron();
        logger.info('🔐 Verification codes cleanup cron initialized (every 24h)');
      } catch (verificationCronError) {
        logger.warn(
          '⚠️  Verification cleanup cron initialization failed - continuing without scheduled cleanup'
        );
      }

      try {
        const { startDataExportsCleanupCron } = await import('./scripts/dataExportsCronJob.js');
        startDataExportsCleanupCron();
        logger.info('📦 Data exports cleanup cron initialized (every 24h)');
      } catch (dataExportsCronError) {
        logger.warn(
          '⚠️  Data exports cleanup cron initialization failed - continuing without scheduled cleanup'
        );
      }

      // Persistencia + failover + cleanup de geo-routing (cada 15min).
      // El router geoRouting.ts solo mantiene health checks en memoria.
      try {
        const { startGeoRoutingCron } = await import('./scripts/geoRoutingCronJob.js');
        startGeoRoutingCron();
        logger.info('🌍 Geo-routing maintenance cron initialized (every 15min)');
      } catch (geoRoutingCronError) {
        logger.warn(
          '⚠️  Geo-routing cron initialization failed - continuing without scheduled geo-routing maintenance'
        );
      }

      // Trial automation: expira trials, auto-cobra preapproval MP y
      // convierte a free plan. Sin este wiring el job era dead code.
      try {
        const { scheduleTrialEndJob } = await import('./jobs/trialEndJob.js');
        scheduleTrialEndJob();
        logger.info('⏰ Trial end job initialized (daily 02:00 UTC)');
      } catch (trialEndError) {
        logger.warn(
          '⚠️  Trial end job initialization failed - trials will not auto-expire or auto-charge'
        );
      }
    } else {
      logger.info(
        'Background jobs disabled outside production; set ENABLE_BACKGROUND_JOBS=true to opt in.'
      );
    }

    if (process.env.ENABLE_AUXILIARY_JOBS === 'true') {
      try {
        const { startBackupCron } = await import('./scripts/backupCronJob.js');
        startBackupCron();
        logger.info('Backup cron job initialized');
      } catch (error) {
        logger.error('Backup cron initialization failed', error, {
          event: 'job.init_failed',
          path: 'backup',
        });
      }

      try {
        const { startRetentionCron } = await import('./scripts/retentionCronJob.js');
        startRetentionCron();
        logger.info('Retention cron job initialized');
      } catch (error) {
        logger.error('Retention cron initialization failed', error, {
          event: 'job.init_failed',
          path: 'retention',
        });
      }
    }

    const server = app.listen(Number(PORT), HOST, () => {
      logger.info(`🚀 ByeBut Backend running on http://${HOST}:${PORT}`);
      logger.info(`📡 Rust sidecar expected at ${RUST_SIDECAR_URL}`);
      logger.info(`📖 API Docs: http://localhost:${PORT}/api/docs`);
    });

    try {
      // Proxy /rust-ws/* → ws-server Rust (:8085) en el mismo puerto público.
      attachRustWsProxy(server);
    } catch (error) {
      logger.error('Failed to attach Rust WS proxy', { error });
    }

    try {
      // WS unificado embebido en el mismo puerto HTTP (single-port deploy).
      // WS_EMBED=off fuerza el modo standalone legacy en WS_PORT (:8082).
      initializeWebSocketServer(server);
      // Tail del event stream del observer → push WS al topic system.events
      startSystemEventBus();
      logger.info(
        `🔌 WebSocket server initialized (${process.env.WS_EMBED === 'off' ? `standalone :${process.env.WS_PORT || 8082}` : 'embedded on API port'})`
      );
    } catch (error) {
      logger.error('Failed to initialize WebSocket server', { error });
    }

    try {
      // FindingsAlerter: tail de security-findings-*.jsonl de la Aduana →
      // threatMesh.emitAlert en HIGH/CRITICAL (cierra el loop findings→swarm).
      const { startFindingsAlerter } = await import('./services/findingsAlerter.js');
      startFindingsAlerter();
    } catch (error) {
      logger.warn('FindingsAlerter initialization failed - continuing without finding alerts', {
        error: String(error),
      });
    }

    try {
      // Compass + Escuadra scheduler: sweeps programados (square → compass)
      // para que history/forecasts tengan serie temporal sin depender de
      // que alguien abra el dashboard. BYEBUT_COMPASS_SCHEDULER=off lo apaga.
      const { startCompassScheduler } = await import('./services/compass/scheduler.js');
      startCompassScheduler();
    } catch (error) {
      logger.warn('Compass scheduler initialization failed - continuing without scheduled sweeps', {
        error: String(error),
      });
    }

    try {
      // Gates radar: claims/legal/keep-honest/docs-verify/hmac corren solos
      // cada 30min y persisten .local-runtime/gates-radar-latest.json.
      // BYEBUT_GATES_RADAR=off lo apaga.
      if (process.env.BYEBUT_GATES_RADAR !== 'off') {
        const { startGatesRadarCron } = await import('./cron/gatesRadarCron.js');
        startGatesRadarCron();
      }
    } catch (error) {
      logger.warn('Gates radar initialization failed - continuing without scheduled gates', {
        error: String(error),
      });
    }

    logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);

    server.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(
          `❌ Port ${PORT} is already in use. Please run 'npm run clean:ports' to clean up.`
        );
        process.exit(1);
      } else {
        logger.error('Failed to start server', error);
        process.exit(1);
      }
    });
  } catch (error) {
    logger.error('Failed to start server', error);
    process.exit(1);
  }
}

startServer();

export default app;

// env-reload-probe
