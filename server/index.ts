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
 * Port: 3002 (frontend on 3000, Rust on 8080, Go on 8081)
 */

import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { logger } from './services/logger.js';
import { checkDatabaseHealth } from './services/dbCheck.js';
import { initializePool, closePool, getPoolStats } from './services/dbPool.js';
import { RustSidecarBridge } from './services/rustBridge.js';
import { checkRedisHealth } from './services/redisCheck.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { secretManager } from './services/secretManager.js';
import { startOAuthTokenRefreshCron } from './cron/oauthTokenRefresh.js';
import { loadAccessTokenFromDatabase } from './services/mercadoPago.js';
import { startBackupCron } from './scripts/backupCronJob.js';
import { startRetentionCron } from './scripts/retentionCronJob.js';
import { startDunningCron } from './scripts/dunningCronJob.js';
import { startNFTYieldDistributionCron } from './cron/nftYieldDistributionCron.js';
import { startChallengeProgressJob } from './services/challengeProgressService.js';
import { graphqlHandler } from './graphql/handler.js';
import { openApiSpec } from './openapi.js';
import { healthCheck } from './routes/health.js';
// @ts-ignore — swagger-ui-express has no default export type in ESM
import swaggerUi from 'swagger-ui-express';
import { generalRateLimiter, closeRedisConnection } from './middleware/rateLimiter.js';
import { initializeWebSocketServer } from './services/websocketServer.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorTracker } from './middleware/errorTracker.js';
import { metricsCollector } from './middleware/metrics.js';
import { checkR2Health, r2Config } from './services/storageR2.js';
import { loadRoutes } from './routes/loader.js';

dotenv.config();

// Initialize secret manager and validate all secrets
if (!secretManager.initialize()) {
  logger.error('Failed to initialize Secret Manager. Server cannot start safely.');
  logger.error('Validation errors:', secretManager.getValidationErrors());
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3002;

// ─── Trust Proxy (Railway/reverse proxy compatibility) ───────────────────────
// Railway and other cloud providers use reverse proxies, so we need to trust
// the X-Forwarded-* headers for proper IP detection and rate limiting
app.set('trust proxy', 1);

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 
  (process.env.NODE_ENV === 'production' ? 'http://rust-sidecar:8080' : 'http://localhost:8080');

// ─── Seguridad: Helmet (headers HTTP seguros) ─────────────────────────────
app.use(helmet({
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
}));

// ─── CORS restrictivo por origen ──────────────────────────────────────────
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:3000'
).split(',').map(o => o.trim());

if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('https://www.byebut.com');
  allowedOrigins.push('https://byebut.com');
}

const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (isDevelopment && (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) return callback(null, true);
    console.warn('[CORS] Blocked origin:', origin);
    return callback(new Error(`CORS: Origin '${origin}' not allowed`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'X-Tenant-ID', 'sentry-trace', 'baggage'],
  credentials: true,
}));

// ─── Compression (gzip/deflate for responses) ─────────────────────────────
app.use(compression({
  filter: (req, res) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    return compression.filter(req, res);
  },
  level: 6, // Balance between speed and compression ratio
}));

// ─── Body parsers ──────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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

// Initialize Rust bridge
export const rustBridge = new RustSidecarBridge(RUST_SIDECAR_URL, {
  timeout: 5000,
  metricsEnabled: true,
});

app.get('/api/ping', (_req: Request, res: Response) => {
  res.status(200).json({ ok: true });
});

app.get('/api/health', async (_req: Request, res: Response) => {
  const [rustHealthResult, dbHealth, redisHealth] = await Promise.allSettled([
    rustBridge.healthCheck(),
    checkDatabaseHealth(),
    checkRedisHealth(),
  ]);

  const rustHealth = rustHealthResult.status === 'fulfilled'
    ? rustHealthResult.value
    : { status: 'down', error: rustHealthResult.reason instanceof Error ? rustHealthResult.reason.message : 'Rust sidecar unavailable' };

  const dbResult = dbHealth.status === 'fulfilled'
    ? dbHealth.value
    : { status: 'unhealthy' as const, message: 'DB check threw unexpectedly' };

  const redisResult = redisHealth.status === 'fulfilled'
    ? redisHealth.value
    : { status: 'degraded' as const, message: 'Redis check threw unexpectedly', configured: false };

  const sidecarUp = rustHealth.status === 'ok' || rustHealth.status === 'healthy';
  const dbUp = dbResult.status === 'healthy';
  const redisUp = redisResult.status === 'healthy';
  
  // Redis failure is not critical - system can work without caching
  // Only mark as degraded if DB or sidecar are down
  const isDegraded = !sidecarUp || !dbUp;

  if (!sidecarUp) {
    logger.warn('sidecar_unreachable', {
      reason: 'Rust sidecar health check returned non-ok status',
      details: rustHealth,
    });
  }

  if (!redisUp && redisResult.configured) {
    logger.warn('redis_degraded', {
      reason: 'Redis health check returned non-healthy status',
      details: { status: redisResult.status, message: redisResult.message },
    });
  }

  res.status(isDegraded ? 503 : 200).json({
    status: isDegraded ? 'degraded' : 'healthy',
    timestamp: new Date().toISOString(),
    sidecar: sidecarUp ? 'up' : 'down',
    services: {
      node: { status: 'up', version: process.version },
      database: { status: dbResult.status, latencyMs: dbResult.latencyMs },
      redis: { 
        status: redisResult.status, 
        configured: redisResult.configured,
        latencyMs: redisResult.latencyMs,
        message: redisResult.message 
      },
      rust: { status: sidecarUp ? 'up' : 'down', error: sidecarUp ? undefined : (rustHealth as any).error },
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
      rustBridge.healthCheck(),
      checkDatabaseHealth(),
      checkRedisHealth(),
    ]);

    const sidecarUp = rustHealth.status === 'ok' || rustHealth.status === 'healthy';
    const isDegraded = !sidecarUp || dbHealth.status === 'unhealthy';
    const poolStats = getPoolStats();
    
    return res.status(isDegraded ? 503 : 200).json({
      status: isDegraded ? 'degraded' : 'healthy',
      timestamp: new Date().toISOString(),
      sidecar: sidecarUp ? 'up' : 'down',
      services: {
        node: { status: 'up', version: process.version, uptime: process.uptime(), memory: process.memoryUsage(), cpuUsage: process.cpuUsage() },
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
  const statusCode = health.status === 'ok' ? 200 : 503;
  res.status(statusCode).json({ service: 'r2-storage', ...health });
});

// Redis health check endpoint (using static import)
app.get('/api/health/redis', async (_req: Request, res: Response) => {
  try {
    const result = await checkRedisHealth();
    // Redis is optional - always return 200 for graceful degradation
    res.status(200).json({ service: 'redis', ...result });
  } catch (error) {
    // If checkRedisHealth fails, return degraded status
    logger.warn('[RedisHealth] Check failed, returning degraded status', { error: error instanceof Error ? error.message : String(error) });
    res.status(200).json({ 
      service: 'redis', 
      status: 'degraded', 
      configured: true,
      message: 'Redis health check failed. System will work without caching.' 
    });
  }
});

app.get('/api/r2/config', (_req: Request, res: Response) => {
  res.json({
    bucket: r2Config.bucket,
    accountId: r2Config.accountId,
    endpoint: r2Config.endpoint,
    isConfigured: r2Config.isConfigured,
  });
});

app.get('/api/metrics', (_req: Request, res: Response) => {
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
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Admin token required for detailed metrics' });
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

// Bridge routes – proxy to Rust sidecar
app.get('/api/bridge/swarm/status', async (req: Request, res: Response) => {
  const tenantId = req.headers['x-tenant-id'] as string || 'default_family';
  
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

// ─── GraphQL endpoint (SECURED: AFTER rate limiting) ──────────────────────
app.post('/graphql', generalRateLimiter, graphqlHandler);

// ─── Ruta raíz ─────────────────────────────────────────────────────────────
app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'ByeBut API Server',
    version: '1.0.0',
    status: 'running',
    endpoints: { docs: '/api/docs', health: '/health', api: '/api', graphql: '/graphql', openapi: '/api/openapi.json' },
    environment: process.env.NODE_ENV || 'development'
  });
});

// ─── OpenAPI / Swagger documentation ──────────────────────────────────────
app.get('/api/openapi.json', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.json(openApiSpec);
});

app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'ByeBut API Docs',
    customCss: '.swagger-ui .topbar { background-color: #0f172a; }',
    swaggerOptions: { persistAuthorization: true, displayRequestDuration: true, filter: true, tryItOutEnabled: true },
  })
);

// ─── Mount all business routes ─────────────────────────────────────────────
loadRoutes(app);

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
    const { shutdownAnalytics } = await import('./services/analytics.js');
    await shutdownAnalytics();
  } catch { /* analytics shutdown is best-effort */ }
  try {
    const { stopChallengeProgressJob } = await import('./services/challengeProgressService.js');
    stopChallengeProgressJob();
  } catch { /* job may not have started */ }
  try {
    await closePool();
  } catch { /* pool already closed */ }
  try {
    await closeRedisConnection();
  } catch { /* redis already closed */ }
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
        logger.error('❌ Redis is REQUIRED for this environment. Cannot proceed without a healthy Redis connection.');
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
      logger.warn('⚠️  Database pool initialization failed - continuing without direct PostgreSQL connection');
    }

    try {
      await loadAccessTokenFromDatabase();
      startOAuthTokenRefreshCron();
      logger.info('🔐 OAuth token refresh cron job initialized');
    } catch (oauthError) {
      logger.warn('⚠️  OAuth token refresh initialization failed - continuing without automatic refresh');
    }
    
    // Initialize backup cron job
    try {
      startBackupCron();
      logger.info('💾 Backup cron job initialized');
    } catch (backupError) {
      logger.warn('⚠️  Backup cron job initialization failed - continuing without automated backups');
    }
    
    // Initialize retention cron job
    try {
      startRetentionCron();
      logger.info('📊 Retention cron job initialized');
    } catch (retentionError) {
      logger.warn('⚠️  Retention cron job initialization failed - continuing without automated retention');
    }
    
    // Initialize dunning cron job
    try {
      startDunningCron();
      logger.info('💳 Dunning cron job initialized');
    } catch (dunningError) {
      logger.warn('⚠️  Dunning cron job initialization failed - continuing without automated payment retries');
    }
    
    // Initialize Carbon NFT yield distribution cron job
    try {
      startNFTYieldDistributionCron();
      logger.info('🌿 Carbon NFT yield distribution cron job initialized');
    } catch (nftError) {
      logger.warn('⚠️  Carbon NFT yield cron initialization failed');
    }

    // Initialize challenge progress background job
    try {
      startChallengeProgressJob(60_000);
      logger.info('🏆 Challenge progress background job initialized (interval=60s)');
    } catch (challengeError) {
      logger.warn('⚠️  Challenge progress job initialization failed - continuing without automated progress updates');
    }
    
    const server = app.listen(Number(PORT), '0.0.0.0', () => {
      logger.info(`🚀 ByeBut Backend running on http://0.0.0.0:${PORT}`);
      logger.info(`📡 Rust sidecar expected at ${RUST_SIDECAR_URL}`);
      logger.info(`📖 API Docs: http://localhost:${PORT}/api/docs`);
    });

    initializeWebSocketServer();
    logger.info(`🔌 WebSocket server initialized on port 8082`);
    logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);

    server.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(`❌ Port ${PORT} is already in use. Please run 'npm run clean:ports' to clean up.`);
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


// ==============================================
// TIMELINE HEALTH ENDPOINTS
// ==============================================
import { timelineHealthCheck, livenessProbe, readinessProbe, metricsEndpoint } from './routes/timeline-health.js';

// Public health endpoints (no authentication required)
app.get('/health', healthCheck); // Existing simple health check
app.get('/health/timeline', timelineHealthCheck); // Extended timeline health check
app.get('/health/liveness', livenessProbe); // Liveness probe for Kubernetes/Railway
app.get('/health/readiness', readinessProbe); // Readiness probe for load balancers
app.get('/metrics', metricsEndpoint); // Prometheus metrics endpoint

// Health endpoints with version prefix
app.get('/api/v1/health', healthCheck);
app.get('/api/v1/health/timeline', timelineHealthCheck);