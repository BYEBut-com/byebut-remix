/**
 * ByeBut Backend - Marketing Routes
 *
 * Purpose:
 * - Manage marketing campaigns
 * - Validate content briefs
 * - Queue social media posts
 * - Track campaign metrics
 *
 * Endpoints:
 *   POST /api/v1/marketing/brief/validate     - Validate ContentBrief schema
 *   POST /api/v1/marketing/campaigns           - Create campaign
 *   GET  /api/v1/marketing/campaigns/:id       - Get campaign by ID
 *   GET  /api/v1/marketing/campaigns?segment   - List campaigns for user
 *   POST /api/v1/marketing/campaigns/:id/publish - Enqueue posts to platform queues
 *   GET  /api/v1/marketing/queue               - List pending posts for user
 *   GET  /api/v1/marketing/metrics?campaign_id - Fetch campaign metrics
 *
 * Security:
 * - All endpoints require authentication (JWT token)
 * - RLS enforces user ownership of campaigns
 * - Uses Supabase admin client for backend operations
 */

import express, { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// ─── Type Definitions ───────────────────────────────────────────────────

/**
 * ContentBrief Schema - Defines marketing campaign content structure
 */
export const ContentBriefSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(2000),
  target_audience: z.string().min(1).max(500),
  tone: z
    .enum(['professional', 'casual', 'friendly', 'formal', 'humorous'])
    .default('professional'),
  call_to_action: z.string().min(1).max(500),
  keywords: z.array(z.string()).optional(),
  visual_guidelines: z.string().optional(),
  brand_guidelines: z.string().optional(),
});

export type ContentBrief = z.infer<typeof ContentBriefSchema>;

/**
 * Campaign Creation Request Schema
 */
export const CreateCampaignSchema = z.object({
  segment: z.enum(['families', 'businesses', 'enterprises', 'educational']),
  brief_json: ContentBriefSchema,
  platforms: z.array(z.enum(['facebook', 'instagram', 'twitter', 'linkedin', 'tiktok'])).min(1),
});

export type CreateCampaignRequest = z.infer<typeof CreateCampaignSchema>;

// ─── Error Handler Utility ───────────────────────────────────────────────

function generateCorrelationId(): string {
  return uuidv4();
}

function handleSupabaseError(error: any, correlationId: string) {
  logger.error('[Marketing] Supabase error', {
    correlation_id: correlationId,
    error: error.message,
  });

  return {
    status: 500,
    body: {
      success: false,
      error: 'Database operation failed',
      correlation_id: correlationId,
    },
  };
}

// ─── Endpoints ──────────────────────────────────────────────────────────

/**
 * POST /api/v1/marketing/brief/validate
 * Validate ContentBrief against schema
 */
router.post(
  '/brief/validate',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();

    try {
      const validation = ContentBriefSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'ContentBrief validation failed',
          details: validation.error.issues,
          correlation_id: correlationId,
        });
      }

      return res.status(200).json({
        success: true,
        data: validation.data,
        correlation_id: correlationId,
      });
    } catch (error: any) {
      logger.error('[Marketing] Brief validation error', {
        correlation_id: correlationId,
        error: error.message,
      });

      return res.status(500).json({
        success: false,
        error: 'Validation processing failed',
        correlation_id: correlationId,
      });
    }
  })
);

/**
 * POST /api/v1/marketing/campaigns
 * Create a new marketing campaign
 *
 * Input: { segment, brief_json, platforms[] }
 * Returns: campaign object with ID
 */
router.post(
  '/campaigns',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        correlation_id: correlationId,
      });
    }

    try {
      const validation = CreateCampaignSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Campaign creation validation failed',
          details: validation.error.issues,
          correlation_id: correlationId,
        });
      }

      const { segment, brief_json, platforms } = validation.data;
      const campaignId = uuidv4();

      // Insert campaign into Supabase
      const { data, error } = await supabaseAdmin
        .from('marketing_campaigns')
        .insert({
          id: campaignId,
          user_id: userId,
          segment,
          brief_json,
          platforms: platforms,
          status: 'draft',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        return res
          .status(...(handleSupabaseError(error, correlationId).status as [number]))
          .json(handleSupabaseError(error, correlationId).body);
      }

      logger.info('[Marketing] Campaign created', {
        correlation_id: correlationId,
        campaign_id: campaignId,
        user_id: userId,
        segment,
      });

      return res.status(201).json({
        success: true,
        data,
        correlation_id: correlationId,
      });
    } catch (error: any) {
      return res
        .status(...(handleSupabaseError(error, correlationId).status as [number]))
        .json(handleSupabaseError(error, correlationId).body);
    }
  })
);

/**
 * GET /api/v1/marketing/campaigns/:id
 * Fetch campaign by ID (verify user ownership via RLS)
 */
router.get(
  '/campaigns/:id',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        correlation_id: correlationId,
      });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from('marketing_campaigns')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single();

      if (error || !data) {
        if (error?.code === 'PGRST116') {
          // Not found
          return res.status(404).json({
            success: false,
            error: 'Campaign not found',
            correlation_id: correlationId,
          });
        }
        return res
          .status(...(handleSupabaseError(error, correlationId).status as [number]))
          .json(handleSupabaseError(error, correlationId).body);
      }

      return res.status(200).json({
        success: true,
        data,
        correlation_id: correlationId,
      });
    } catch (error: any) {
      return res
        .status(...(handleSupabaseError(error, correlationId).status as [number]))
        .json(handleSupabaseError(error, correlationId).body);
    }
  })
);

/**
 * GET /api/v1/marketing/campaigns?segment=families
 * List campaigns for authenticated user, optionally filtered by segment
 */
router.get(
  '/campaigns',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();
    const userId = req.user?.id;
    const { segment } = req.query;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        correlation_id: correlationId,
      });
    }

    try {
      let query = supabaseAdmin
        .from('marketing_campaigns')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (segment && typeof segment === 'string') {
        query = query.eq('segment', segment);
      }

      const { data, error } = await query;

      if (error) {
        return res
          .status(...(handleSupabaseError(error, correlationId).status as [number]))
          .json(handleSupabaseError(error, correlationId).body);
      }

      return res.status(200).json({
        success: true,
        data: data || [],
        correlation_id: correlationId,
      });
    } catch (error: any) {
      return res
        .status(...(handleSupabaseError(error, correlationId).status as [number]))
        .json(handleSupabaseError(error, correlationId).body);
    }
  })
);

/**
 * POST /api/v1/marketing/campaigns/:id/publish
 * Enqueue posts to platform queues (NOT publish yet)
 * Returns: queue status with pending post count
 */
router.post(
  '/campaigns/:id/publish',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        correlation_id: correlationId,
      });
    }

    try {
      // Verify campaign ownership
      const { data: campaign, error: campaignError } = await supabaseAdmin
        .from('marketing_campaigns')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single();

      if (campaignError || !campaign) {
        if (campaignError?.code === 'PGRST116') {
          return res.status(404).json({
            success: false,
            error: 'Campaign not found or unauthorized',
            correlation_id: correlationId,
          });
        }
        return res
          .status(...(handleSupabaseError(campaignError, correlationId).status as [number]))
          .json(handleSupabaseError(campaignError, correlationId).body);
      }

      // Insert posts into marketing_queue for each platform
      const queueItems = campaign.platforms.map((platform: string) => ({
        id: uuidv4(),
        campaign_id: id,
        user_id: userId,
        platform,
        status: 'pending',
        brief_json: campaign.brief_json,
        created_at: new Date().toISOString(),
      }));

      const { data: queueData, error: queueError } = await supabaseAdmin
        .from('marketing_queue')
        .insert(queueItems)
        .select();

      if (queueError) {
        return res
          .status(...(handleSupabaseError(queueError, correlationId).status as [number]))
          .json(handleSupabaseError(queueError, correlationId).body);
      }

      // Update campaign status to "queued"
      await supabaseAdmin
        .from('marketing_campaigns')
        .update({ status: 'queued', updated_at: new Date().toISOString() })
        .eq('id', id);

      logger.info('[Marketing] Campaign published to queue', {
        correlation_id: correlationId,
        campaign_id: id,
        user_id: userId,
        platform_count: campaign.platforms.length,
        queue_items: queueData?.length || 0,
      });

      return res.status(200).json({
        success: true,
        data: {
          campaign_id: id,
          status: 'queued',
          queue_status: {
            total_pending: queueData?.length || 0,
            platforms: campaign.platforms,
            created_at: new Date().toISOString(),
          },
        },
        correlation_id: correlationId,
      });
    } catch (error: any) {
      return res
        .status(...(handleSupabaseError(error, correlationId).status as [number]))
        .json(handleSupabaseError(error, correlationId).body);
    }
  })
);

/**
 * GET /api/v1/marketing/queue
 * List pending posts in queue for authenticated user
 */
router.get(
  '/queue',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        correlation_id: correlationId,
      });
    }

    try {
      const { data, error } = await supabaseAdmin
        .from('marketing_queue')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: true });

      if (error) {
        return res
          .status(...(handleSupabaseError(error, correlationId).status as [number]))
          .json(handleSupabaseError(error, correlationId).body);
      }

      return res.status(200).json({
        success: true,
        data: data || [],
        correlation_id: correlationId,
      });
    } catch (error: any) {
      return res
        .status(...(handleSupabaseError(error, correlationId).status as [number]))
        .json(handleSupabaseError(error, correlationId).body);
    }
  })
);

/**
 * GET /api/v1/marketing/metrics?campaign_id=...
 * Fetch platform metrics for a campaign
 */
router.get(
  '/metrics',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const correlationId = generateCorrelationId();
    const userId = req.user?.id;
    const { campaign_id } = req.query;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        correlation_id: correlationId,
      });
    }

    if (!campaign_id || typeof campaign_id !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'campaign_id parameter is required',
        correlation_id: correlationId,
      });
    }

    try {
      // Verify campaign ownership
      const { data: campaign, error: campaignError } = await supabaseAdmin
        .from('marketing_campaigns')
        .select('*')
        .eq('id', campaign_id)
        .eq('user_id', userId)
        .single();

      if (campaignError || !campaign) {
        if (campaignError?.code === 'PGRST116') {
          return res.status(404).json({
            success: false,
            error: 'Campaign not found or unauthorized',
            correlation_id: correlationId,
          });
        }
        return res
          .status(...(handleSupabaseError(campaignError, correlationId).status as [number]))
          .json(handleSupabaseError(campaignError, correlationId).body);
      }

      // Fetch metrics
      const { data: metrics, error: metricsError } = await supabaseAdmin
        .from('platform_metrics')
        .select('*')
        .eq('campaign_id', campaign_id);

      if (metricsError) {
        return res
          .status(...(handleSupabaseError(metricsError, correlationId).status as [number]))
          .json(handleSupabaseError(metricsError, correlationId).body);
      }

      return res.status(200).json({
        success: true,
        data: {
          campaign_id,
          metrics: metrics || [],
          summary: {
            total_posts: metrics?.length || 0,
            total_impressions: metrics?.reduce((sum, m) => sum + (m.impressions || 0), 0) || 0,
            total_engagements: metrics?.reduce((sum, m) => sum + (m.engagements || 0), 0) || 0,
          },
        },
        correlation_id: correlationId,
      });
    } catch (error: any) {
      return res
        .status(...(handleSupabaseError(error, correlationId).status as [number]))
        .json(handleSupabaseError(error, correlationId).body);
    }
  })
);

export default router;
