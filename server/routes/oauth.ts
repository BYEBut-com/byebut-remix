/**
 * OAuth Routes for Mercado Pago
 *
 * Endpoints for managing OAuth tokens and client credentials
 *
 * IMPORTANT: ByeBut uses Client Credentials Flow (SaaS model)
 * - We access our own resources, not third-party resources
 * - Token expires every 6 hours and must be renewed automatically
 * - No Authorization Code Flow needed (that's for marketplace/multi-tenant)
 */

import express, { Request, Response } from 'express';
import {
  getClientCredentialsToken,
  refreshAccessToken,
  getAccessTokenStatus,
  loadAccessTokenFromDatabase,
} from '../services/mercadoPago.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// Admin routes require authentication
router.use(requireAuth);

/**
 * POST /api/oauth/refresh-token
 * Manually refresh the client credentials token
 * Requires admin role
 */
router.post(
  '/refresh-token',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Verify admin role
      if (req.user?.role !== 'admin') {
        return res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only admins can refresh tokens',
        });
      }

      await refreshAccessToken();

      res.status(200).json({
        success: true,
        message: 'Token refreshed successfully',
      });
    } catch (error) {
      console.error('[OAuth] Error refreshing token:', error);
      res.status(500).json({
        error: 'TOKEN_REFRESH_FAILED',
        message: error instanceof Error ? error.message : 'Failed to refresh token',
      });
    }

    return;
  })
);

/**
 * GET /api/oauth/token-status
 * Get the current status of the access token
 * Requires admin role
 */
router.get(
  '/token-status',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Verify admin role
      if (req.user?.role !== 'admin') {
        return res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only admins can check token status',
        });
      }

      const status = await getAccessTokenStatus();

      res.status(200).json({
        success: true,
        status,
      });
    } catch (error) {
      console.error('[OAuth] Error getting token status:', error);
      res.status(500).json({
        error: 'TOKEN_STATUS_FAILED',
        message: error instanceof Error ? error.message : 'Failed to get token status',
      });
    }

    return;
  })
);

/**
 * POST /api/oauth/load-token
 * Load the access token from database (usually on startup)
 * Requires admin role
 */
router.post(
  '/load-token',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Verify admin role
      if (req.user?.role !== 'admin') {
        return res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only admins can load tokens',
        });
      }

      await loadAccessTokenFromDatabase();

      res.status(200).json({
        success: true,
        message: 'Token loaded from database',
      });
    } catch (error) {
      console.error('[OAuth] Error loading token:', error);
      res.status(500).json({
        error: 'TOKEN_LOAD_FAILED',
        message: error instanceof Error ? error.message : 'Failed to load token',
      });
    }

    return;
  })
);

/**
 * GET /api/oauth/config-status
 * Check OAuth configuration status
 * Requires admin role
 */
router.get(
  '/config-status',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Verify admin role
      if (req.user?.role !== 'admin') {
        return res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only admins can check configuration',
        });
      }

      const hasAppId = !!process.env.MERCADOPAGO_APP_ID;
      const hasAppSecret = !!process.env.MERCADOPAGO_APP_SECRET;
      const hasAccessToken = !!process.env.MERCADOPAGO_ACCESS_TOKEN;
      const useDynamicToken = process.env.USE_DYNAMIC_MERCADOPAGO_TOKEN === 'true';
      const isSimulation = process.env.FORCE_SIMULATION_MODE === 'true';

      res.status(200).json({
        success: true,
        config: {
          hasAppId,
          hasAppSecret,
          hasAccessToken,
          useDynamicToken,
          isSimulation,
          mode: useDynamicToken ? 'dynamic' : 'static',
        },
      });
    } catch (error) {
      console.error('[OAuth] Error checking config status:', error);
      res.status(500).json({
        error: 'CONFIG_CHECK_FAILED',
        message: error instanceof Error ? error.message : 'Failed to check configuration',
      });
    }

    return;
  })
);

export default router;
