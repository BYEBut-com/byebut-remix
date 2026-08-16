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
 * Port: 3001 (frontend on 3000, Rust on 8080)
 */

import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import helmet from 'helmet';
import cors from 'cors';
import { logger } from './services/logger.js';
import { checkDatabaseHealth } from './services/dbCheck.js';
import { initializePool, closePool, getPoolStats } from './services/dbPool.js';
import { RustSidecarBridge } from './services/rustBridge.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { secretManager } from './services/secretManager.js';
import { startOAuthTokenRefreshCron } from './cron/oauthTokenRefresh.js';
import { loadAccessTokenFromDatabase } from './services/mercadoPago.js';
import { graphqlHandler } from './graphql/handler.js';
import authRoutes from './routes/auth.js';
import relayRoutes from './routes/relay.js';
import co2Routes from './routes/co2.js';
import carbonRoutes from './routes/carbon.js';
import agentRoutes from './routes/agent.js';
import organizationRoutes from './routes/organizations.js';
import deviceRoutes from './routes/devices.js';
import challengeRoutes from './routes/challenges.js';
import habitRoutes from './routes/habits.js';
import rewardRoutes from './routes/rewards.js';
import messageRoutes from './routes/messages.js';
import questRoutes from './routes/quests.js';
import medalRoutes from './routes/medals.js';
import stateRoutes from './routes/state.js';
import paymentRoutes from './routes/payments.js';
import swarmRoutes from './routes/swarm.js';
import curfewRoutes from './routes/curfew.js';
import consentRoutes from './routes/consent.js';
import meRoutes from './routes/me.js';
import leaderboardRoutes from './routes/leaderboard.js';
import webhookRoutes from './routes/webhooks.js';
import monitoringRoutes from './routes/monitoring.js';
import childDevicesRoutes from './routes/childDevices.js';
import performanceRoutes from './routes/performance.js';
import schedulesRoutes from './routes/schedules.js';
import oauthRoutes from './routes/oauth.js';
import validationRoutes from './routes/validation.js';
import reportsRoutes from './routes/reports.js';

import ssoRoutes from './routes/sso.js';
import enterpriseSSORoutes from './routes/enterpriseSSO.js';
import notificationRoutes from './routes/notifications.js';
import carbonCreditsRoutes from './routes/carbonCredits.js';
import downloadRoutes from './routes/downloads.js';
import tamperingRoutes from './routes/tampering.js';
import schoolsRoutes from './routes/schools.js';
import stripeRoutes from './routes/stripe.js';
import whiteLabelRoutes from './routes/whiteLabel.js';
import analyticsRoutes from './routes/analytics.js';
import screenTimeRoutes from './routes/screenTime.js';
import enterpriseMetricsRoutes from './routes/enterpriseMetrics.js';
import dashboardAnalyticsRoutes from './routes/dashboardAnalytics.js';
import verificationRoutes from './routes/verification.js';
import dataOperationsRoutes from './routes/dataOperations.js';
import dpaManagementRoutes from './routes/dpaManagement.js';
import deviceUpdatesRoutes from './routes/deviceUpdates.js';
import gamificationEventsRoutes from './routes/gamificationEvents.js';
import contentRoutes from './routes/content.js';
import communityRoutes from './routes/community.js';
import childProfilesRoutes from './routes/childProfiles.js';
import deviceRulesRoutes from './routes/deviceRules.js';
import permissionRequestsRoutes from './routes/permissionRequests.js';
import specialModesRoutes from './routes/specialModes.js';
import familyCalendarRoutes from './routes/familyCalendar.js';
import familyAgreementsRoutes from './routes/familyAgreements.js';
import storageRoutes from './routes/storage.js';
import qualityMetricsRoutes from './routes/qualityMetrics.js';
import deviceEnrollmentRoutes from './routes/deviceEnrollment.js';
import publicApiRoutes from './routes/publicApi.js';
import adminSubscriptionsRoutes from './routes/admin/subscriptions.js';
import userProfileRoutes from './routes/userProfile.js';
import upsellRoutes from './routes/upsell.js';
import adminRetentionRoutes from './routes/admin/retention.js';
import abTestingRoutes from './routes/abTesting.js';
import adminAbTestingRoutes from './routes/admin/abTesting.js';
import metaverseRoutes from './routes/metaverse.js';
import { openApiSpec } from './openapi.js';
import { healthCheck } from './routes/health.js';
// @ts-ignore — swagger-ui-express has no default export type in ESM
import swaggerUi from 'swagger-ui-express';
import { authRateLimiter, generalRateLimiter, deviceEnforcementRateLimiter, webhookRateLimiter, closeRedisConnection, userRateLimiter, organizationRateLimiter } from './middleware/rateLimiter.js';
import { initializeWebSocketServer } from './services/websocketServer.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorTracker } from './middleware/errorTracker.js';
import { metricsCollector } from './middleware/metrics.js';
import { checkR2Health, r2Config } from './services/storageR2.js';

dotenv.config();

// Initialize secret manager and validate all secrets
if (!secretManager.initialize()) {
  logger.error('Failed to initialize Secret Manager. Server cannot start safely.');
  logger.error('Validation errors:', secretManager.getValidationErrors());
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3002; // Backend runs on port 3002 (frontend on 3000, Rust on 8080, Go on 8081)

// Railway: Use internal service name for Rust Sidecar communication
// Local development: Use localhost
// Production (Railway): Use service name 'rust-sidecar'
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
    maxAge: 31536000,         // 1 año
    includeSubDomains: true,
    preload: true,
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// ─── CORS restrictivo por origen ──────────────────────────────────────────
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:3000'
).split(',').map(o => o.trim());

// Add production domains to allowed origins
if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('https://www.byebut.com');
  allowedOrigins.push('https://byebut.com');
}

// Allow any localhost port in development
const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(cors({
  origin: (origin, callback) => {
    // Permitir requests sin origin (curl, Postman en dev, webhooks)
    if (!origin) return callback(null, true);
    
    // Allow any localhost port in development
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

// ─── Body parsers ──────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Monitoring middlewares ───────────────────────────────────────────────
app.use(requestLogger);
app.use(metricsCollector);
app.use(errorTracker);

// ─── GraphQL endpoint (before rate limiting) ───────────────────────────────
app.post('/graphql', graphqlHandler);

// ─── Health check endpoint (for Railway) ───────────────────────────────────
app.get('/health', healthCheck);

// ─── Rate limiting general ─────────────────────────────────────────────────
app.use('/api', generalRateLimiter);

// ─── API Versioning ─────────────────────────────────────────────────────────
// API v1 routes (current stable version)
const apiV1Router = express.Router();
apiV1Router.use('/auth', authRoutes);
apiV1Router.use('/organizations', organizationRoutes);
apiV1Router.use('/enterprise-sso', enterpriseSSORoutes);
apiV1Router.use('/devices', deviceRoutes);
apiV1Router.use('/payments', paymentRoutes);
apiV1Router.use('/stripe', stripeRoutes);
apiV1Router.use('/me', meRoutes);
apiV1Router.use('/webhooks', webhookRoutes);
apiV1Router.use('/monitoring', monitoringRoutes);
apiV1Router.use('/analytics', analyticsRoutes);
apiV1Router.use('/screen-time', screenTimeRoutes);
apiV1Router.use('/enterprise-metrics', enterpriseMetricsRoutes);
apiV1Router.use('/dashboard-analytics', dashboardAnalyticsRoutes);
apiV1Router.use('/verification', verificationRoutes);
apiV1Router.use('/data', dataOperationsRoutes);
apiV1Router.use('/dpa', dpaManagementRoutes);
apiV1Router.use('/device-updates', deviceUpdatesRoutes);
apiV1Router.use('/content', contentRoutes);
apiV1Router.use('/community', communityRoutes);
apiV1Router.use('/storage', storageRoutes);
apiV1Router.use('/quality-metrics', qualityMetricsRoutes);
apiV1Router.use('/devices/enrollment', deviceEnrollmentRoutes);
apiV1Router.use('/reports', reportsRoutes);
apiV1Router.use('/metaverse', metaverseRoutes);
apiV1Router.use('/validation', validationRoutes);

// Apply user/organization rate limiters to v1 routes
apiV1Router.use('/organizations', organizationRateLimiter);
apiV1Router.use('/me', userRateLimiter);

app.use('/api/v1', apiV1Router);

// API v2 routes (beta features - opt-in)
const apiV2Router = express.Router();
// Future v2 routes will be added here
// apiV2Router.use('/advanced-features', advancedFeaturesRoutes);

app.use('/api/v2', apiV2Router);

// Add deprecation headers for legacy routes before registering them.
// This ensures the headers are applied even when the route is handled below.
app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/v1') && !req.path.startsWith('/v2')) {
    res.setHeader('X-API-Deprecation', 'true');
    res.setHeader('X-API-Deprecation-Date', '2026-12-31');
    res.setHeader('X-API-Migrate-To', '/api/v1' + req.path);
  }
  next();
});

// Legacy routes (for backward compatibility - will be deprecated)
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/stripe', stripeRoutes);
app.use('/api/me', meRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/screen-time', screenTimeRoutes);
app.use('/api/enterprise-metrics', enterpriseMetricsRoutes);
app.use('/api/dashboard-analytics', dashboardAnalyticsRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/data', dataOperationsRoutes);
app.use('/api/dpa', dpaManagementRoutes);
app.use('/api/device-updates', deviceUpdatesRoutes);
app.use('/api/child-profiles', childProfilesRoutes);
app.use('/api/device-rules', deviceRulesRoutes);
app.use('/api/permission-requests', permissionRequestsRoutes);
app.use('/api/special-modes', specialModesRoutes);
app.use('/api/family-calendar', familyCalendarRoutes);
app.use('/api/family-agreements', familyAgreementsRoutes);
app.use('/api/quality-metrics', qualityMetricsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/metaverse', metaverseRoutes);
app.use('/api/validation', validationRoutes);

// Initialize Rust bridge
export const rustBridge = new RustSidecarBridge(RUST_SIDECAR_URL, {
  timeout: 5000,
  metricsEnabled: true,
});

// Ping endpoint (instantáneo, sin dependencias externas — solo para healthcheck de Playwright)
app.get('/api/ping', (_req: Request, res: Response) => {
  res.status(200).json({ ok: true });
});

// Health check (public - basic info only)
app.get('/api/health', async (req: Request, res: Response) => {
  // Ejecutar checks en paralelo; el sidecar puede fallar sin bloquear la BD
  const [rustHealthResult, dbHealth] = await Promise.allSettled([
    rustBridge.healthCheck(),
    checkDatabaseHealth(),
  ]);

  const rustHealth = rustHealthResult.status === 'fulfilled'
    ? rustHealthResult.value
    : { status: 'down', error: rustHealthResult.reason instanceof Error ? rustHealthResult.reason.message : 'Rust sidecar unavailable' };

  const dbResult = dbHealth.status === 'fulfilled'
    ? dbHealth.value
    : { status: 'unhealthy' as const, message: 'DB check threw unexpectedly' };

  const sidecarUp = rustHealth.status === 'ok' || rustHealth.status === 'healthy';
  const dbUp = dbResult.status === 'healthy';
  const isDegraded = !sidecarUp || !dbUp;

  if (!sidecarUp) {
    logger.warn('sidecar_unreachable', {
      reason: 'Rust sidecar health check returned non-ok status',
      details: rustHealth,
    });
  }

  res.status(isDegraded ? 503 : 200).json({
    status: isDegraded ? 'degraded' : 'healthy',
    timestamp: new Date().toISOString(),
    sidecar: sidecarUp ? 'up' : 'down',
    services: {
      node: {
        status: 'up',
        version: process.version,
      },
      database: {
        status: dbResult.status,
        latencyMs: dbResult.latencyMs,
      },
      rust: {
        status: sidecarUp ? 'up' : 'down',
        error: sidecarUp ? undefined : (rustHealth as any).error,
      },
    },
  });
});


// Health check (authenticated - includes internal metrics)
app.get('/api/health/admin', async (req: Request, res: Response) => {
  try {
    // Verify authentication
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token || token !== process.env.ADMIN_HEALTH_TOKEN) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Admin token required for detailed health check',
      });
    }

    // Check Rust sidecar & Database
    const [rustHealth, dbHealth] = await Promise.all([
      rustBridge.healthCheck(),
      checkDatabaseHealth(),
    ]);

    const sidecarUp = rustHealth.status === 'ok' || rustHealth.status === 'healthy';
    const isDegraded = !sidecarUp || dbHealth.status === 'unhealthy';

    // Include detailed internal metrics
    const poolStats = getPoolStats();
    
    res.status(isDegraded ? 503 : 200).json({
      status: isDegraded ? 'degraded' : 'healthy',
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
        database: {
          ...dbHealth,
          pool: poolStats,
        },
        rust: rustHealth,
      },
    });
  } catch (error) {
    logger.warn('sidecar_unreachable', {
      reason: 'Admin health check threw',
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    res.status(503).json({
      status: 'degraded',
      timestamp: new Date().toISOString(),
      sidecar: 'down',
      services: {
        node: {
          status: 'up',
          version: process.version,
        },
        rust: {
          status: 'down',
          error: error instanceof Error ? error.message : 'Unknown error',
        },
      },
    });
  }
});

// R2 Storage health check
app.get('/api/health/r2', async (req: Request, res: Response) => {
  const health = await checkR2Health();
  const statusCode = health.status === 'ok' ? 200 : health.status === 'unconfigured' ? 503 : 503;
  res.status(statusCode).json({
    service: 'r2-storage',
    ...health,
  });
});

// R2 Storage config info (sin secretos)
app.get('/api/r2/config', (req: Request, res: Response) => {
  res.json({
    bucket: r2Config.bucket,
    accountId: r2Config.accountId,
    endpoint: r2Config.endpoint,
    isConfigured: r2Config.isConfigured,
  });
});

// Metrics endpoint (public - aggregated metrics only)
app.get('/api/metrics', (req: Request, res: Response) => {
  const metrics = rustBridge.getMetrics();
  
  res.json({
    timestamp: new Date().toISOString(),
    rust_sidecar: {
      sidecar_unreachable: metrics.sidecarUnreachableCount,
      status: 'operational',
    },
    node: {
      uptime: process.uptime(),
    },
  });
});

// Metrics endpoint (authenticated - detailed metrics)
app.get('/api/metrics/admin', (req: Request, res: Response) => {
  // Verify authentication
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token || token !== process.env.ADMIN_HEALTH_TOKEN) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Admin token required for detailed metrics',
    });
  }

  const metrics = rustBridge.getMetrics();
  const poolStats = getPoolStats();
  
  res.json({
    timestamp: new Date().toISOString(),
    rust_sidecar: {
      ...metrics,
      sidecar_unreachable: metrics.sidecarUnreachableCount,
    },
    node: {
      memory: process.memoryUsage(),
      uptime: process.uptime(),
      cpuUsage: process.cpuUsage(),
    },
    database: {
      pool: poolStats,
    },
  });
});

// Routes – auth con rate limiting estricto (5 intentos / 15 min por IP)
app.use('/api/auth', authRateLimiter, authRoutes);
app.use('/api/relay', relayRoutes);
app.use('/api/co2', co2Routes);
app.use('/api/carbon', carbonRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/swarm', swarmRoutes);
app.use('/api/curfew', curfewRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/child-devices', childDevicesRoutes);
app.use('/api/schedules', schedulesRoutes);

// Simulator endpoints - PROTECTED: All environments with authentication
// Gamification endpoints for family challenges, habits, rewards, messages, quests, medals, and state
// All routes require authentication via individual middleware in each route file
app.use('/api/simulator/challenges', challengeRoutes);
app.use('/api/simulator/habits', habitRoutes);
app.use('/api/simulator/rewards', rewardRoutes);
app.use('/api/simulator/messages', messageRoutes);
app.use('/api/simulator/quests', questRoutes);
app.use('/api/simulator/medals', medalRoutes);
app.use('/api/simulator', stateRoutes);

// Gamification events endpoints - Device agent integration
// Receives gamification events from device agents and processes rewards
app.use('/api/gamification', gamificationEventsRoutes);

// Webhook con su propio limiter (MP puede enviar burst de webhooks)
app.use('/api/payments/webhook', webhookRateLimiter);
app.use('/api/payments', paymentRoutes);
app.use('/api/performance', performanceRoutes);

// OAuth routes for Mercado Pago client credentials (admin only)
app.use('/api/oauth', oauthRoutes);

// Validation routes for document validation
app.use('/api/validation', validationRoutes);

// Financial reports routes (admin and authenticated users)
app.use('/api/reports', reportsRoutes);

// Consent & Me routes (GDPR compliance - require auth)
app.use('/api/consent', consentRoutes);
app.use('/api/me', meRoutes);

// Leaderboard routes (public, read-only)
app.use('/api/leaderboard', leaderboardRoutes);

// Webhook tracking routes (require auth)
app.use('/api/webhooks', webhookRoutes);

// Monitoring routes (require admin role)
app.use('/api/monitoring', monitoringRoutes);

// SSO provider routes (OAuth/SAML integration)
app.use('/api/sso', ssoRoutes);

// Notification routes (email, slack, sms, in-app)
app.use('/api/notifications', notificationRoutes);

// Native agent download routes (Windows .exe/.msi, macOS .dmg, Linux .AppImage/.deb)
app.use('/api/downloads', downloadRoutes);

// Agent tampering report routes
app.use('/api/agent', tamperingRoutes);

// Schools routes (educational institutions, classrooms, sessions)
app.use('/api/schools', schoolsRoutes);

// ─── New production features ──────────────────────────────────────────────
// Stripe international payments (USD)
app.use('/api/stripe/webhook', webhookRateLimiter);
app.use('/api/stripe', stripeRoutes);

// White-label / ISP / Telco tenant branding config
app.use('/api/white-label', whiteLabelRoutes);

// Public API for B2B partners (SDK integration)
app.use('/api/public/v1', publicApiRoutes);

// Admin routes for subscription management (dunning, at-risk subscriptions)
app.use('/api/admin/subscriptions', adminSubscriptionsRoutes);

// User profile routes (onboarding, profile updates)
app.use('/api/user', userProfileRoutes);

// Upsell routes (contextual upsell system)
app.use('/api/upsell', upsellRoutes);

// Admin retention routes (churn management, retention campaigns)
app.use('/api/admin/retention', adminRetentionRoutes);

// A/B testing routes (user-facing)
app.use('/api/ab-testing', abTestingRoutes);

// Admin A/B testing routes (experiment management)
app.use('/api/admin/ab-testing', adminAbTestingRoutes);

// Conversion analytics (PostHog server-side events)
app.use('/api/analytics', analyticsRoutes);

// ─── OpenAPI / Swagger documentation ──────────────────────────────────────
// Raw spec — machine-readable JSON
app.get('/api/openapi.json', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.json(openApiSpec);
});

// Swagger UI — human-readable interactive docs
app.use(
  '/api/docs',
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

// Bridge routes – proxy to Rust sidecar (frontend doesn't need to know port 8080)
app.get('/api/bridge/swarm/status', async (req: Request, res: Response) => {
  const tenantId = req.headers['x-tenant-id'] as string || 'default_family';
  const correlationId = req.headers['x-correlation-id'] as string || `corr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  try {
    logger.info('Bridge: Swarm status request', { tenantId, correlationId });
    
    const result = await rustBridge.getSwarmStatus(tenantId);
    
    logger.info('Bridge: Swarm status response', { tenantId, correlationId, status: 'success' });
    
    return res.json(result);
  } catch (error) {
    logger.warn('sidecar_unreachable', {
      reason: 'Swarm status endpoint failed',
      tenantId,
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    logger.error('Bridge: Swarm status failed', error);
    return res.status(503).json({
      error: 'Service Unavailable',
      message: 'Rust sidecar is not responding',
      timestamp: new Date().toISOString(),
    });
  }
});

// Ruta raíz - información básica de la API
app.get('/', (_req: Request, res: Response) => {
  res.json({
    name: 'ByeBut API Server',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      docs: '/api/docs',
      health: '/health',
      api: '/api',
      graphql: '/graphql',
      openapi: '/api/openapi.json'
    },
    environment: process.env.NODE_ENV || 'development'
  });
});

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
    // Initialize database connection pool (optional for Supabase Auth)
    try {
      await initializePool();
    } catch (dbError) {
      logger.warn('⚠️  Database pool initialization failed - continuing without direct PostgreSQL connection');
      logger.warn('   Supabase Auth will still work via API');
    }

    // Initialize OAuth token refresh cron job
    try {
      // Load token from database on startup
      await loadAccessTokenFromDatabase();
      
      // Start automatic token refresh cron job
      startOAuthTokenRefreshCron();
      logger.info('🔐 OAuth token refresh cron job initialized');
    } catch (oauthError) {
      logger.warn('⚠️  OAuth token refresh initialization failed - continuing without automatic refresh');
      logger.warn('   Manual refresh may be required via /api/oauth/refresh-token');
    }
    
    const server = app.listen(Number(PORT), '0.0.0.0', () => {
      logger.info(`🚀 ByeBut Backend running on http://0.0.0.0:${PORT}`);
      logger.info(`📡 Rust sidecar expected at ${RUST_SIDECAR_URL}`);
      logger.info(`💳 MercadoPago production mode: ${!!(process.env.MERCADOPAGO_ACCESS_TOKEN && process.env.FORCE_SIMULATION_MODE !== 'true')}`);
      logger.info(`💳 Stripe configured: ${!!process.env.STRIPE_SECRET_KEY}`);
      logger.info(`📊 Analytics (PostHog): ${!!process.env.POSTHOG_API_KEY}`);
      logger.info(`📖 API Docs: http://localhost:${PORT}/api/docs`);
    });

    // Initialize WebSocket server for real-time family chat
    const wsServer = initializeWebSocketServer();
    logger.info(`🔌 WebSocket server initialized on port 8082`);
    logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    logger.info(`🗄️  Database pool initialized`);

    // Handle port conflict explicitly
    server.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(`❌ Port ${PORT} is already in use. Please run 'npm run clean:ports' to clean up.`);
        logger.error(`   Or manually kill the process using port ${PORT}`);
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
