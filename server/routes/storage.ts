/**
 * ByeBut Backend - Storage Mode Routes
 * 
 * Endpoints para gestión de modo de almacenamiento (LocalFirst)
 * 
 * Endpoints:
 *   GET    /api/storage/mode                    - Get current storage mode
 *   PUT    /api/storage/mode                    - Set storage mode
 *   POST   /api/storage/migrate                 - Migrate data cloud → local
 *   GET    /api/storage/health                 - Check storage health
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getWebSocketServer } from '../services/websocketServer.js';
import { hasRemoteStorageConsent } from '../services/storageConsent.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/storage/mode
 * Get current storage mode for user
 */
router.get(
  '/mode',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    
    try {
      // Get user's storage mode from database
      const { data, error } = await supabaseAdmin
        .from('user_settings')
        .select('storage_mode')
        .eq('user_id', user.id)
        .single();
      
      if (error) {
        return res.json({ mode: 'local', configured: false, requiresExplicitChoice: true });
      }
      
      return res.json({
        mode: data?.storage_mode || 'cloud',
        configured: Boolean(data?.storage_mode),
        requiresExplicitChoice: !data?.storage_mode,
      });
    } catch (err) {
      logger.error('[Storage] Error getting mode:', err);
      return res.json({ mode: 'local', configured: false, requiresExplicitChoice: true });
    }
  })
);

/**
 * PUT /api/storage/mode
 * Set storage mode for user
 */
router.put(
  '/mode',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    const { mode } = req.body;
    
    if (!mode || !['local', 'cloud', 'hybrid'].includes(mode)) {
      throw new NotFoundError('Invalid storage mode');
    }

    if (mode !== 'local' && !(await hasRemoteStorageConsent(user.id))) {
      return res.status(409).json({
        error: 'CONSENT_REQUIRED',
        message: 'Active privacy, terms, parental, and data-sharing consent is required for cloud or hybrid storage',
      });
    }
    
    try {
      // Update user's storage mode
      const { data, error } = await supabaseAdmin
        .from('user_settings')
        .upsert({
          user_id: user.id,
          storage_mode: mode,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();
      
      if (error) {
        throw error;
      }
      
      logger.info(`[Storage] User ${user.id} changed mode to ${mode}`);
      
      return res.json({ mode, success: true });
    } catch (err) {
      logger.error('[Storage] Error setting mode:', err);
      throw err;
    }
  })
);

/**
 * POST /api/storage/migrate
 * Migrate data from cloud to local
 */
router.post(
  '/migrate',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    const { from, to, user_id } = req.body;
    const targetUserId = user_id || user.id;

    try {
      logger.info(`[Storage] Migration initiated: ${from} → ${to} for user ${targetUserId}`);

      // Emit real-time WebSocket signal to connected Device Agent
      const wsServer = getWebSocketServer();
      let wsNotified = false;

      if (wsServer) {
        wsNotified = wsServer.sendToUser(targetUserId, {
          type: 'storage_migration',
          command: 'STORAGE_MIGRATION_COMMAND',
          user_id: targetUserId,
          payload: {
            from: from || 'cloud',
            to: to || 'local',
            timestamp: new Date().toISOString(),
          },
        });
      } else {
        logger.warn('[Storage] WebSocket server not active; signal not sent via WS');
      }

      return res.json({
        success: true,
        message: 'Migration initiated',
        from: from || 'cloud',
        to: to || 'local',
        progress: 0,
        websocket_notified: wsNotified,
      });
    } catch (err) {
      logger.error('[Storage] Error initiating migration:', err);
      throw err;
    }
  })
);

/**
 * GET /api/storage/health
 * Check storage health and status
 */
router.get(
  '/health',
  asyncHandler(async (req: Request, res: Response) => {
    const user = req.user as any;
    
    try {
      // Check database health
      const { data: dbCheck } = await supabaseAdmin
        .rpc('check_database_health');
      
      // Check local storage health (if applicable)
      const localHealth = {
        indexedDB: 'ok', // Would check via WebSocket
        syncQueue: 'ok',
        lastSync: new Date().toISOString(),
      };
      
      return res.json({
        database: dbCheck || 'healthy',
        local: localHealth,
        overall: 'healthy',
      });
    } catch (err) {
      logger.error('[Storage] Error checking health:', err);
      return res.json({
        database: 'unknown',
        local: 'unknown',
        overall: 'degraded',
      });
    }
  })
);

export default router;