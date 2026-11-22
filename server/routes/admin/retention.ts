/**
 * Admin Routes - Retention Management
 *
 * Purpose:
 * - Manage retention campaigns and sequences
 * - View churn risk profiles and segmentation
 * - Trigger manual retention actions
 * - View retention metrics and analytics
 *
 * Requirements: FASE 4 - Admin tools for retention campaign management
 */

import express, { Request, Response } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import {
  calculateChurnRisk,
  segmentUsersByRisk,
  processRetentionCampaigns,
} from '../../services/retentionService.js';
import retentionService from '../../services/retentionService.js';
import { supabaseAdmin } from '../../services/supabaseClient.js';

const router = express.Router();

const CHURN_RECALCULATION_BATCH_SIZE = 10;

export async function processUserRiskRecalculation(targetUserIds: string[]): Promise<{
  processed: number;
  errors: number;
  total: number;
}> {
  let processed = 0;
  let errors = 0;

  for (let index = 0; index < targetUserIds.length; index += CHURN_RECALCULATION_BATCH_SIZE) {
    const batch = targetUserIds.slice(index, index + CHURN_RECALCULATION_BATCH_SIZE);

    const batchResults = await Promise.allSettled(
      batch.map(async (userId) => {
        await calculateChurnRisk(userId);
        return userId;
      })
    );

    for (const result of batchResults) {
      if (result.status === 'fulfilled') {
        processed += 1;
        continue;
      }

      errors += 1;
      console.error('[Retention] Error recalculating churn risk:', result.reason);
    }
  }

  return {
    processed,
    errors,
    total: targetUserIds.length,
  };
}

// ─── Churn Risk Management ───────────────────────────────────────────────────

/**
 * GET /api/admin/retention/churn-risk/:userId
 * Get churn risk profile for a specific user
 */
router.get(
  '/churn-risk/:userId',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params;
    const userIdStr = Array.isArray(userId) ? userId[0] : userId;
    if (!userIdStr) {
      res.status(400).json({ success: false, error: 'userId is required' });
      return;
    }

    const riskProfile = await calculateChurnRisk(userIdStr);

    res.json({
      success: true,
      data: riskProfile,
    });
  })
);

/**
 * GET /api/admin/retention/churn-segments
 * Get user segmentation by churn risk
 */
router.get(
  '/churn-segments',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const segments = await segmentUsersByRisk();

    // Enrich with user data
    const enrichedSegments = await Promise.all(
      Object.entries(segments).map(async ([segment, userIds]) => {
        const { data: users } = await supabaseAdmin
          .from('profiles')
          .select('id, email, display_name')
          .in('id', userIds);

        return [segment, users || []];
      })
    );

    const segmentsData = Object.fromEntries(enrichedSegments);

    res.json({
      success: true,
      data: segmentsData,
    });
  })
);

/**
 * POST /api/admin/retention/recalculate-churn
 * Recalculate churn risk for all users (admin action)
 */
router.post(
  '/recalculate-churn',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userIds } = req.body; // Optional: specific user IDs to recalculate

    try {
      let targetUserIds: string[] = [];

      if (userIds && Array.isArray(userIds)) {
        targetUserIds = userIds;
      } else {
        // Get all active users
        const { data: users } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .in('subscriptions.status', ['active', 'trial']);

        targetUserIds = users?.map((u) => u.id) || [];
      }

      const result = await processUserRiskRecalculation(targetUserIds);

      res.json({
        success: true,
        data: {
          processed: result.processed,
          errors: result.errors,
          total: result.total,
        },
      });
    } catch (error: any) {
      console.error('[Retention] Error recalculating churn risk:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  })
);

// ─── Campaign Management ─────────────────────────────────────────────────────

/**
 * GET /api/admin/retention/sequences
 * Get all retention sequences
 */
router.get(
  '/sequences',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    res.json({
      success: true,
      data: retentionService.RETENTION_SEQUENCES,
      count: retentionService.RETENTION_SEQUENCES.length,
    });
  })
);

/**
 * POST /api/admin/retention/process-campaigns
 * Manually trigger retention campaign processing
 */
router.post(
  '/process-campaigns',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await processRetentionCampaigns();

    res.json({
      success: true,
      data: result,
      message: `Processed ${result.processed} retention emails: ${result.successful} successful, ${result.failed} failed`,
    });
  })
);

/**
 * POST /api/admin/retention/send-email
 * Manually send a retention email to a user
 */
router.post(
  '/send-email',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId, sequenceId, dayOffset } = req.body;

    if (!userId || !sequenceId || dayOffset === undefined) {
      return res.status(400).json({
        success: false,
        error: 'userId, sequenceId, and dayOffset are required',
      });
    }

    try {
      const { sendRetentionEmail } = await import('../../services/retentionService.js');
      const sequence = retentionService.RETENTION_SEQUENCES.find((s) => s.id === sequenceId);

      if (!sequence) {
        return res.status(404).json({
          success: false,
          error: 'Sequence not found',
        });
      }

      const email = sequence.schedule.find((e) => e.dayOffset === dayOffset);

      if (!email) {
        return res.status(404).json({
          success: false,
          error: 'Email not found in sequence',
        });
      }

      const result = await sendRetentionEmail(userId, email, sequenceId);

      if (result.success) {
        res.json({
          success: true,
          message: 'Email sent successfully',
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error,
        });
      }
    } catch (error: any) {
      console.error('[Retention] Error sending email:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

// ─── Analytics and Metrics ───────────────────────────────────────────────────

/**
 * GET /api/admin/retention/metrics
 * Get retention campaign metrics
 */
router.get(
  '/metrics',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Get overall churn risk distribution
      const { data: riskProfiles } = await supabaseAdmin
        .from('churn_risk_profiles')
        .select('risk_level');

      const riskDistribution =
        riskProfiles?.reduce(
          (acc, profile) => {
            acc[profile.risk_level] = (acc[profile.risk_level] || 0) + 1;
            return acc;
          },
          {} as Record<string, number>
        ) || {};

      // Get retention campaign stats
      const { data: campaignEvents } = await supabaseAdmin
        .from('retention_campaign_events')
        .select('*');

      const totalSent = campaignEvents?.length || 0;
      const totalOpened = campaignEvents?.filter((e) => e.opened_at).length || 0;
      const totalClicked = campaignEvents?.filter((e) => e.clicked_at).length || 0;
      const totalConverted = campaignEvents?.filter((e) => e.converted_at).length || 0;

      // Get sequence performance
      const { data: sequenceStats } = await supabaseAdmin
        .from('retention_campaign_events')
        .select('sequence_id, sent_at, opened_at, clicked_at, converted_at');

      const sequencePerformance =
        sequenceStats?.reduce(
          (acc, event) => {
            if (!acc[event.sequence_id]) {
              acc[event.sequence_id] = {
                sent: 0,
                opened: 0,
                clicked: 0,
                converted: 0,
              };
            }
            const stats = acc[event.sequence_id];
            if (!stats) return acc;
            stats.sent++;
            if (event.opened_at) stats.opened++;
            if (event.clicked_at) stats.clicked++;
            if (event.converted_at) stats.converted++;
            return acc;
          },
          {} as Record<string, { sent: number; opened: number; clicked: number; converted: number }>
        ) || {};

      res.json({
        success: true,
        data: {
          riskDistribution,
          campaignStats: {
            totalSent,
            totalOpened,
            totalClicked,
            totalConverted,
            openRate: totalSent > 0 ? (totalOpened / totalSent) * 100 : 0,
            clickRate: totalSent > 0 ? (totalClicked / totalSent) * 100 : 0,
            conversionRate: totalSent > 0 ? (totalConverted / totalSent) * 100 : 0,
          },
          sequencePerformance,
        },
      });
    } catch (error: any) {
      console.error('[Retention] Error fetching metrics:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  })
);

/**
 * GET /api/admin/retention/campaign-events
 * Get retention campaign events with filtering
 */
router.get(
  '/campaign-events',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId, sequenceId, limit = 50 } = req.query;

    try {
      let query = supabaseAdmin
        .from('retention_campaign_events')
        .select('*')
        .order('sent_at', { ascending: false })
        .limit(parseInt(limit as string));

      if (userId) {
        query = query.eq('user_id', userId);
      }

      if (sequenceId) {
        query = query.eq('sequence_id', sequenceId);
      }

      const { data, error } = await query;

      if (error) {
        console.error('[Retention] Error fetching campaign events:', error);
        return res.status(500).json({
          success: false,
          error: error.message,
        });
      }

      res.json({
        success: true,
        data: data || [],
        count: data?.length || 0,
      });
    } catch (error: any) {
      console.error('[Retention] Error fetching campaign events:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

export default router;
