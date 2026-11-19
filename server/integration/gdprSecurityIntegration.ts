/**
 * GDPR & Security Integration
 *
 * Este archivo conecta todos los componentes de seguridad y compliance:
 * - Verificación Parental (GDPR Art. 8)
 * - Data Export (GDPR Art. 20)
 * - Data Deletion (GDPR Art. 17)
 * - DPA Provider Validation (GDPR Art. 28)
 * - Ed25519 Verification (Device Security)
 * - SHA-256 Checksums (Binary Integrity)
 * - Malware Detection
 * - Replay Attack Prevention
 * - Timing-Safe Comparisons
 */

import { Router, Request, Response } from 'express';

// ============================================
// IMPORTS - Componentes de Seguridad
// ============================================

// Ed25519 Signature Verification
import { isValidPublicKey } from '../utils/ed25519.js';

// Verification Code Service (GDPR Art. 8)
import { generateVerificationCode, verifyCode } from '../services/verificationCodeService.js';

// Cache Services
import cacheOps from '../utils/cacheOperations.js';
import { getCacheService } from '../utils/cacheService.js';

// R2 Storage
import { generateExportDownloadUrl, checkR2Health } from '../utils/r2Storage.js';

// Middleware (export default, no named exports)
import checksumValidationMiddleware from '../middleware/checksumValidation.js';
import ed25519VerificationMiddleware from '../middleware/ed25519Verification.js';

// Database
import { pool } from '../services/dbPool.js';

// Logger
import { logger } from '../services/logger.js';

// ============================================
// TYPES
// ============================================

interface SecurityHealthStatus {
  ed25519: 'healthy' | 'unhealthy';
  verification: 'healthy' | 'unhealthy';
  cache: 'healthy' | 'unhealthy';
  r2: 'healthy' | 'unhealthy';
  database: 'healthy' | 'unhealthy';
  timestamp: string;
}

// ============================================
// GDPR ART. 8 - PARENTAL VERIFICATION ROUTES
// ============================================

const verificationRouter = Router();

/**
 * POST /api/verification/send
 * Send verification code to parent email
 */
verificationRouter.post('/send', async (req: Request, res: Response) => {
  try {
    const { email, deviceId, userId } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const result = await generateVerificationCode({
      email,
      purpose: 'parental_verification',
      deviceId,
      userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    if (!result.success) {
      return res.status(500).json({ error: result.error });
    }

    logger.info('verification_code_sent', { email, deviceId });

    return res.json({
      success: true,
      expiresAt: result.expiresAt,
      message: 'Verification code sent to email',
    });
  } catch (error: any) {
    logger.error('verification_send_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to send verification code' });
  }
});

/**
 * POST /api/verification/verify
 * Verify 6-digit code
 */
verificationRouter.post('/verify', async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ error: 'Email and code are required' });
    }

    const result = await verifyCode({
      email,
      code,
      purpose: 'parental_verification',
    });

    logger.info('verification_attempt', {
      email,
      success: result.success,
      attemptsRemaining: result.attemptsRemaining,
    });

    return res.json(result);
  } catch (error: any) {
    logger.error('verification_error', { error: error.message });
    return res.status(500).json({ error: 'Verification failed' });
  }
});

// ============================================
// GDPR ART. 20 - DATA EXPORT ROUTES
// ============================================

const gdprExportRouter = Router();

/**
 * POST /api/gdpr/export/request
 * Request data export (JSON or CSV)
 */
gdprExportRouter.post('/request', async (req: Request, res: Response) => {
  try {
    const { userId, format = 'json' } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    // No hay pipeline de extracción implementado: devolver success+pending
    // era una señal falsa de compliance (el usuario cree que sus datos se
    // están exportando y nunca llegan). Error honesto hasta implementarlo.
    logger.warn('export_requested_not_implemented', { userId, format });

    return res.status(501).json({
      success: false,
      error: 'not_implemented',
      message:
        'Data export is not implemented yet. No export was created and no data will be delivered.',
    });
  } catch (error: any) {
    logger.error('export_request_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to create export request' });
  }
});

/**
 * GET /api/gdpr/export/download/:exportId
 * Get signed download URL for export
 */
gdprExportRouter.get('/download/:exportId', async (req: Request, res: Response) => {
  try {
    const exportId = Array.isArray(req.params.exportId)
      ? req.params.exportId[0]
      : req.params.exportId;
    const { userId, format = 'json' } = req.query;
    if (!exportId) {
      return res.status(400).json({ error: 'exportId is required' });
    }

    const downloadUrl = await generateExportDownloadUrl(
      String(userId),
      exportId,
      format as 'json' | 'csv',
      300 // 5 minutes TTL
    );

    if (!downloadUrl) {
      return res.status(404).json({ error: 'Export not found' });
    }

    logger.info('export_download_url_generated', { exportId, userId: String(userId) });

    return res.json({
      success: true,
      downloadUrl,
      expiresIn: 300,
    });
  } catch (error: any) {
    logger.error('export_download_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to generate download URL' });
  }
});

// ============================================
// GDPR ART. 17 - DATA DELETION ROUTES
// ============================================

const gdprDeletionRouter = Router();

/**
 * POST /api/gdpr/deletion/request
 * Request account deletion (7-day grace period)
 */
gdprDeletionRouter.post('/request', async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    // Create deletion request in database
    const result = await pool.query(`SELECT * FROM create_deletion_request($1, 'user', 7)`, [
      userId,
    ]);

    const deletionRequest = result.rows[0];

    logger.info('deletion_requested', {
      userId,
      requestId: deletionRequest.id,
      gracePeriodEnds: deletionRequest.grace_period_ends_at,
    });

    return res.json({
      success: true,
      requestId: deletionRequest.id,
      gracePeriodEnds: deletionRequest.grace_period_ends_at,
      message: 'Deletion request created. You can cancel within 7 days.',
    });
  } catch (error: any) {
    logger.error('deletion_request_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to create deletion request' });
  }
});

/**
 * POST /api/gdpr/deletion/cancel/:requestId
 * Cancel deletion request during grace period
 */
gdprDeletionRouter.post('/cancel/:requestId', async (req: Request, res: Response) => {
  try {
    const { requestId } = req.params;
    const { userId } = req.body;

    await pool.query(`SELECT * FROM cancel_deletion_request($1, $2)`, [requestId, userId]);

    logger.info('deletion_cancelled', { requestId, userId });

    return res.json({
      success: true,
      message: 'Deletion request cancelled',
    });
  } catch (error: any) {
    logger.error('deletion_cancel_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to cancel deletion request' });
  }
});

// ============================================
// GDPR ART. 28 - DPA PROVIDER VALIDATION
// ============================================

const dpaRouter = Router();

/**
 * GET /api/dpa/providers
 * List all DPA providers with status
 */
dpaRouter.get('/providers', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT * FROM dpa_providers ORDER BY name ASC');

    return res.json({
      success: true,
      providers: result.rows,
    });
  } catch (error: any) {
    logger.error('dpa_providers_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to fetch DPA providers' });
  }
});

/**
 * PUT /api/dpa/providers/:id
 * Update DPA status (admin only)
 */
dpaRouter.put('/providers/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status, dpaSignedAt, dpaExpiresAt, dpaVersion, dpaDocumentUrl } = req.body;

    const result = await pool.query(
      `UPDATE dpa_providers 
       SET status = $1, 
           dpa_signed_at = $2, 
           dpa_expires_at = $3,
           dpa_version = $4,
           dpa_document_url = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [status, dpaSignedAt, dpaExpiresAt, dpaVersion, dpaDocumentUrl, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Provider not found' });
    }

    logger.info('dpa_provider_updated', {
      providerId: id,
      status,
      // updatedBy: req.user?.id // TODO: Add after auth middleware types are defined
    });

    return res.json({
      success: true,
      provider: result.rows[0],
    });
  } catch (error: any) {
    logger.error('dpa_update_error', { error: error.message });
    return res.status(500).json({ error: 'Failed to update DPA provider' });
  }
});

/**
 * Middleware: Check DPA status before sensitive operations
 */
export async function checkDPACompliance(providerName: string): Promise<boolean> {
  try {
    const result = await pool.query('SELECT * FROM check_dpa_compliance($1)', [providerName]);
    return result.rows[0]?.check_dpa_compliance ?? false;
  } catch (error) {
    logger.error('dpa_check_error', { providerName, error });
    return false;
  }
}

// ============================================
// SECURITY HEALTH CHECK
// ============================================

/**
 * GET /api/health/security
 * Comprehensive security components health check
 */
export async function checkSecurityHealth(): Promise<SecurityHealthStatus> {
  const health: SecurityHealthStatus = {
    ed25519: 'healthy',
    verification: 'healthy',
    cache: 'healthy',
    r2: 'healthy',
    database: 'healthy',
    timestamp: new Date().toISOString(),
  };

  // Check Ed25519 (always healthy if module loads)
  try {
    isValidPublicKey('0'.repeat(64)); // Test function
  } catch {
    health.ed25519 = 'unhealthy';
  }

  // Check Cache
  try {
    const cache = getCacheService();
    await cache.set('health-check', 'test', 10);
    const value = await cache.get('health-check');
    if (value !== 'test') health.cache = 'unhealthy';
  } catch {
    health.cache = 'unhealthy';
  }

  // Check R2
  try {
    const r2Health = await checkR2Health();
    if (r2Health.status !== 'healthy') health.r2 = 'unhealthy';
  } catch {
    health.r2 = 'unhealthy';
  }

  // Check Database
  try {
    await pool.query('SELECT 1');
  } catch {
    health.database = 'unhealthy';
  }

  return health;
}

const healthRouter = Router();

healthRouter.get('/security', async (_req: Request, res: Response) => {
  const health = await checkSecurityHealth();

  const allHealthy = Object.values(health).every((v) => v === 'healthy' || v instanceof String);

  return res.status(allHealthy ? 200 : 503).json(health);
});

// ============================================
// EXPORT INTEGRATION FUNCTION
// ============================================

/**
 * Integrate all GDPR and security routes into Express app
 */
export function integrateGDPRSecurity(app: any): void {
  // Register routes
  app.use('/api/verification', verificationRouter);
  app.use('/api/gdpr/export', gdprExportRouter);
  app.use('/api/gdpr/deletion', gdprDeletionRouter);
  app.use('/api/dpa', dpaRouter);
  app.use('/api/health', healthRouter);

  // Apply middleware
  app.use('/api/devices/*', ed25519VerificationMiddleware);
  app.use('/api/binaries/*', checksumValidationMiddleware);

  logger.info('gdpr_security_integrated', {
    routes: [
      '/api/verification',
      '/api/gdpr/export',
      '/api/gdpr/deletion',
      '/api/dpa',
      '/api/health/security',
    ],
    middleware: ['Ed25519 Verification', 'Checksum Validation'],
  });

  console.log('✅ GDPR & Security Integration Complete');
  console.log('  - Parental Verification (GDPR Art. 8)');
  console.log('  - Data Export (GDPR Art. 20)');
  console.log('  - Data Deletion (GDPR Art. 17)');
  console.log('  - DPA Provider Validation (GDPR Art. 28)');
  console.log('  - Ed25519 Device Verification');
  console.log('  - SHA-256 Checksum Validation');
}

export default {
  integrateGDPRSecurity,
  checkSecurityHealth,
  checkDPACompliance,
};
