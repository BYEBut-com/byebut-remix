/**
 * Upsell Routes
 *
 * Purpose:
 * - Provide endpoints for upsell opportunities detection
 * - Serve campaign details to frontend
 * - Track user interactions with upsells
 * - Provide analytics on upsell performance
 *
 * Requirements: FASE 3 - Contextual upsell system
 */

import express, { Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  detectUpsellOpportunities,
  getCampaignForTrigger,
  trackUpsellInteraction,
  shouldShowUpsell,
  getCampaignMetrics,
} from '../services/upsellService.js';
import upsellService from '../services/upsellService.js';

const router = express.Router();

/**
 * GET /api/upsell/opportunities
 * Get upsell opportunities for current user
 */
router.get(
  '/opportunities',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    try {
      const opportunities = await detectUpsellOpportunities(userId);

      res.json({
        success: true,
        data: opportunities,
        count: opportunities.length,
      });
    } catch (error: any) {
      console.error('[Upsell] Error fetching opportunities:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to fetch opportunities',
      });
    }

    return;
  })
);

/**
 * GET /api/upsell/campaign/:campaignId
 * Get campaign details
 */
router.get(
  '/campaign/:campaignId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { campaignId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    try {
      // Find campaign in default campaigns
      const campaign = upsellService.DEFAULT_CAMPAIGNS.find((c: any) => c.id === campaignId);

      if (!campaign) {
        return res.status(404).json({
          success: false,
          error: 'Campaign not found',
        });
      }

      // Check if user should see this campaign
      const campaignIdStr = Array.isArray(campaignId) ? campaignId[0] : campaignId;
      if (!campaignIdStr)
        return res.status(400).json({ success: false, error: 'campaignId is required' });
      const shouldShow = await shouldShowUpsell(userId, campaignIdStr);

      if (!shouldShow.show) {
        return res.json({
          success: true,
          data: null,
          reason: shouldShow.reason,
        });
      }

      res.json({
        success: true,
        data: campaign,
      });
    } catch (error: any) {
      console.error('[Upsell] Error fetching campaign:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to fetch campaign',
      });
    }

    return;
  })
);

/**
 * POST /api/upsell/interaction
 * Track user interaction with upsell
 */
router.post(
  '/interaction',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    const { campaignId, action, metadata } = req.body;

    if (!campaignId || !action) {
      return res.status(400).json({
        success: false,
        error: 'campaignId and action are required',
      });
    }

    try {
      const result = await trackUpsellInteraction(userId, campaignId, action, metadata);

      if (result.success) {
        res.json({
          success: true,
          message: 'Interaction tracked successfully',
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error,
        });
      }
    } catch (error: any) {
      console.error('[Upsell] Error tracking interaction:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to track interaction',
      });
    }

    return;
  })
);

/**
 * GET /api/upsell/campaigns
 * Get all active campaigns (admin only)
 */
router.get(
  '/campaigns',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    // Check if user is admin
    const isAdmin = req.user?.metadata?.role === 'admin' || req.user?.role === 'admin';

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Admin access required',
      });
    }

    try {
      const campaigns = upsellService.DEFAULT_CAMPAIGNS.filter((c: any) => c.enabled);

      res.json({
        success: true,
        data: campaigns,
        count: campaigns.length,
      });
    } catch (error: any) {
      console.error('[Upsell] Error fetching campaigns:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to fetch campaigns',
      });
    }

    return;
  })
);

/**
 * GET /api/upsell/metrics/:campaignId
 * Get campaign performance metrics (admin only)
 */
router.get(
  '/metrics/:campaignId',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    // Check if user is admin
    const isAdmin = req.user?.metadata?.role === 'admin' || req.user?.role === 'admin';

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Admin access required',
      });
    }

    const { campaignId } = req.params;

    try {
      const campaignIdStr = Array.isArray(campaignId) ? campaignId[0] : campaignId;
      if (!campaignIdStr)
        return res.status(400).json({ success: false, error: 'campaignId is required' });
      const metrics = await getCampaignMetrics(campaignIdStr);

      res.json({
        success: true,
        data: metrics,
      });
    } catch (error: any) {
      console.error('[Upsell] Error fetching metrics:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to fetch metrics',
      });
    }

    return;
  })
);

export default router;
