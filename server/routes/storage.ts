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
        // Default to cloud mode
        return res.json({ mode: 'cloud' });
      }
      
      return res.json({ mode: data?.storage_mode || 'cloud' });
    } catch (err) {
      logger.error('[Storage] Error getting mode:', err);
      return res.json({ mode: 'cloud' });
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
    
    try {
      // Initiate migration process
      // In production, this would:
      // 1. Fetch all user data from cloud
      // 2. Package it for local storage
      // 3. Send to device via WebSocket
      // 4. Wait for confirmation
      // 5. Update storage mode
      
      logger.info(`[Storage] Migration initiated: ${from} → ${to} for user ${user_id}`);
      
      // For now, return success (migration would happen in background)
      return res.json({
        success: true,
        message: 'Migration initiated',
        from,
        to,
        progress: 0,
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