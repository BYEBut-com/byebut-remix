/**
 * Admin Routes - Subscription Management
 *
 * Purpose:
 * - Manage at-risk subscriptions (dunning management)
 * - View subscription details and payment history
 * - Manual retry triggers
 * - Cancel subscriptions
 * - View dunning metrics
 *
 * Requirements: CRITICAL - Admin tools for revenue recovery
 */

import express, { Request, Response } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import {
  getDunningState,
  getAtRiskSubscriptions,
  getSubscriptionsDueForRetry,
  manualRetrySubscription,
  cancelDunningProcess,
  processScheduledRetries,
  getDunningConfig,
} from '../../services/dunningService.js';
import { supabaseAdmin } from '../../services/supabaseClient.js';

const router = express.Router();

// ─── Get All At-Risk Subscriptions ───────────────────────────────────────────

/**
 * GET /api/admin/subscriptions/at-risk
 * Get all subscriptions in dunning process
 */
router.get(
  '/at-risk',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const atRiskSubscriptions = await getAtRiskSubscriptions();
    
    // Enrich with user data
    const enrichedSubscriptions = await Promise.all(
      atRiskSubscriptions.map(async (sub) => {
        const { data: userData, error: userError } = await supabaseAdmin
          .from('users')
          .select('email, display_name')
          .eq('id', sub.userId)
          .single();

        const { data: subscriptionData, error: subError } = await supabaseAdmin
          .from('subscriptions')
          .select('*')
          .eq('id', sub.subscriptionId)
          .single();

        return {
          ...sub,
          user: userData || { email: 'Unknown', display_name: 'Unknown' },
          subscription: subscriptionData || null,
        };
      })
    );

    res.json({
      success: true,
      data: enrichedSubscriptions,
      count: enrichedSubscriptions.length,
    });
  })
);

// ─── Get Subscription Dunning Details ────────────────────────────────────────

/**
 * GET /api/admin/subscriptions/:subscriptionId/dunning
 * Get detailed dunning state for a specific subscription
 */
router.get(
  '/:subscriptionId/dunning',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { subscriptionId } = req.params;
    const subscriptionIdStr = Array.isArray(subscriptionId) ? subscriptionId[0] : subscriptionId;
    if (!subscriptionIdStr) {
      res.status(400).json({ success: false, error: 'subscriptionId is required' });
      return;
    }
    if (!subscriptionIdStr) {
      res.status(400).json({ success: false, error: 'subscriptionId is required' });
      return;
    }
    if (!subscriptionIdStr) {
      res.status(400).json({ success: false, error: 'subscriptionId is required' });
      return;
    }
    if (!subscriptionIdStr) {
      res.status(400).json({ success: false, error: 'subscriptionId is required' });
      return;
    }

    const dunningState = await getDunningState(subscriptionIdStr);
    
    if (!dunningState) {
      res.status(404).json({
        success: false,
        error: 'Dunning state not found for this subscription',
      });
      return;
    }

    // Enrich with user and subscription data
    const { data: userData } = await supabaseAdmin
      .from('users')
      .select('email, display_name')
      .eq('id', dunningState.userId)
      .single();

    const { data: subscriptionData } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('id', dunningState.subscriptionId)
      .single();

    res.json({
      success: true,
      data: {
        ...dunningState,
        user: userData || null,
        subscription: subscriptionData || null,
      },
    });
  })
);

// ─── Manual Retry Trigger ────────────────────────────────────────────────────

/**
 * POST /api/admin/subscriptions/:subscriptionId/retry
 * Manually trigger a payment retry for a subscription
 */
router.post(
  '/:subscriptionId/retry',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { subscriptionId } = req.params;
    const subscriptionIdStr = Array.isArray(subscriptionId) ? subscriptionId[0] : subscriptionId;
    if (!subscriptionIdStr) {
      res.status(400).json({ success: false, error: 'subscriptionId is required' });
      return;
    }
    const adminId = req.user?.id || 'system';

    const result = await manualRetrySubscription(subscriptionIdStr, adminId);
    
    if (result.success) {
      res.json({
        success: true,
        message: 'Manual retry triggered successfully',
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
      });
    }
  })
);

// ─── Cancel Dunning Process ──────────────────────────────────────────────────

/**
 * POST /api/admin/subscriptions/:subscriptionId/cancel-dunning
 * Cancel dunning process and mark subscription as cancelled
 */
router.post(
  '/:subscriptionId/cancel-dunning',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { subscriptionId } = req.params;
    const { reason } = req.body;
    const subscriptionIdStr = Array.isArray(subscriptionId) ? subscriptionId[0] : subscriptionId;
    if (!subscriptionIdStr) {
      res.status(400).json({ success: false, error: 'subscriptionId is required' });
      return;
    }
    const adminId = req.user?.id || 'system';

    const result = await cancelDunningProcess(subscriptionIdStr, reason, adminId);
    
    if (result.success) {
      res.json({
        success: true,
        message: 'Dunning process cancelled successfully',
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
      });
    }
  })
);

// ─── Process Scheduled Retries (Cron Job) ─────────────────────────────────────

/**
 * POST /api/admin/subscriptions/process-retries
 * Process all subscriptions due for retry (called by cron job)
 */
router.post(
  '/process-retries',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await processScheduledRetries();
    
    res.json({
      success: true,
      data: result,
      message: `Processed ${result.processed} retries: ${result.successful} successful, ${result.failed} failed`,
    });
  })
);

// ─── Get Dunning Configuration ───────────────────────────────────────────────

/**
 * GET /api/admin/subscriptions/dunning-config
 * Get current dunning configuration
 */
router.get(
  '/dunning-config',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const config = getDunningConfig();
    
    res.json({
      success: true,
      data: config,
    });
  })
);

// ─── Get Dunning Metrics ─────────────────────────────────────────────────────

/**
 * GET /api/admin/subscriptions/dunning-metrics
 * Get dunning metrics and statistics
 */
router.get(
  '/dunning-metrics',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const atRiskSubscriptions = await getAtRiskSubscriptions();
    const dueForRetry = await getSubscriptionsDueForRetry();
    
    // Calculate metrics
    const totalAtRisk = atRiskSubscriptions.length;
    const totalDueForRetry = dueForRetry.length;
    
    // Group by status
    const byStatus = atRiskSubscriptions.reduce((acc, sub) => {
      acc[sub.status] = (acc[sub.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    // Calculate recovery rate (this would need historical data)
    // For now, we'll return current state metrics
    
    res.json({
      success: true,
      data: {
        totalAtRisk,
        totalDueForRetry,
        byStatus,
        retryScheduleDistribution: {
          '1_day': atRiskSubscriptions.filter(s => s.failedPaymentCount === 1).length,
          '3_days': atRiskSubscriptions.filter(s => s.failedPaymentCount === 2).length,
          '7_days': atRiskSubscriptions.filter(s => s.failedPaymentCount === 3).length,
        },
      },
    });
  })
);

// ─── Get Subscription Payment History ────────────────────────────────────────

/**
 * GET /api/admin/subscriptions/:subscriptionId/payment-history
 * Get payment history for a specific subscription
 */
router.get(
  '/:subscriptionId/payment-history',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { subscriptionId } = req.params;
    
    // Get subscription details first
    const { data: subscription, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('external_reference, user_id')
      .eq('id', subscriptionId)
      .single();

    if (subError || !subscription) {
      res.status(404).json({
        success: false,
        error: 'Subscription not found',
      });
      return;
    }

    // Get payment records (you would need to create a payments table)
    // For now, we'll return the subscription info
    // In production, you would query a payments table
    
    res.json({
      success: true,
      data: {
        subscription,
        // paymentHistory: [] // TODO: Implement when payments table exists
      },
    });
  })
);

export default router;