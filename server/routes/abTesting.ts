/**
 * A/B Testing Routes - User-facing endpoints
 *
 * Purpose:
 * - Provide endpoints for users to get their experiment assignments
 * - Track user interactions with experiments
 * - Get variant configurations
 *
 * Requirements: FASE 5 - User endpoints for A/B testing integration
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  getActiveExperiments,
  assignUserToExperiment,
  trackExperimentEvent,
  getUserAssignments,
  getVariantConfig,
} from '../services/abTestingService.js';

const router = express.Router();

/**
 * GET /api/ab-testing/assignments
 * Get current user's experiment assignments
 */
router.get(
  '/assignments',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    try {
      // First, ensure user is assigned to all active experiments
      const activeExperiments = getActiveExperiments();

      for (const experiment of activeExperiments) {
        await assignUserToExperiment(userId, experiment.id);
      }

      // Get all assignments
      const assignments = await getUserAssignments(userId);

      // Enrich with experiment details
      const enrichedAssignments = await Promise.all(
        assignments.map(async (assignment) => {
          const abTestingService = await import('../services/abTestingService.js');
          const experiment = abTestingService.default.DEFAULT_EXPERIMENTS.find(
            (e: any) => e.id === assignment.experimentId
          );
          const variant = experiment?.variants.find((v: any) => v.id === assignment.variantId);

          return {
            experimentId: assignment.experimentId,
            variantId: assignment.variantId,
            assignedAt: assignment.assignedAt,
            convertedAt: assignment.convertedAt,
            experimentType: experiment?.type,
            variantName: variant?.name,
            variantConfig: variant?.config,
            isControl: variant?.isControl || false,
          };
        })
      );

      res.json({
        success: true,
        data: enrichedAssignments,
        count: enrichedAssignments.length,
      });
    } catch (error: any) {
      console.error('[ABTesting] Error fetching assignments:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

/**
 * GET /api/ab-testing/variant/:experimentId
 * Get variant configuration for a specific experiment
 */
router.get(
  '/variant/:experimentId',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId, experimentId } = req.params;
    const userIdStr = Array.isArray(userId) ? userId[0] : userId;
    const experimentIdStr = Array.isArray(experimentId) ? experimentId[0] : experimentId;
    if (!experimentIdStr) {
      return res.status(400).json({ success: false, error: 'experimentId is required' });
    }

    if (!userIdStr) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    try {
      const config = await getVariantConfig(userIdStr, experimentIdStr);

      if (!config) {
        return res.status(404).json({
          success: false,
          error: 'Variant configuration not found',
        });
      }

      res.json({
        success: true,
        data: config,
      });
    } catch (error: any) {
      console.error('[ABTesting] Error getting variant config:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

/**
 * POST /api/ab-testing/track-event
 * Track experiment event
 */
router.post(
  '/track-event',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    const { experimentId, eventType, eventName, metadata } = req.body;

    if (!experimentId || !eventType) {
      return res.status(400).json({
        success: false,
        error: 'experimentId and eventType are required',
      });
    }

    try {
      await trackExperimentEvent(userId, experimentId, eventType, eventName, metadata);

      res.json({
        success: true,
        message: 'Event tracked successfully',
      });
    } catch (error: any) {
      console.error('[ABTesting] Error tracking event:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

/**
 * GET /api/ab-testing/active-experiments
 * Get list of active experiments (public info only)
 */
router.get(
  '/active-experiments',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const activeExperiments = getActiveExperiments();

      // Return only public information (no sensitive config)
      const publicExperiments = activeExperiments.map((exp) => ({
        id: exp.id,
        name: exp.name,
        description: exp.description,
        type: exp.type,
        targetMetric: exp.targetMetric,
        variants: exp.variants.map((v) => ({
          id: v.id,
          name: v.name,
          description: v.description,
          allocation: v.allocation,
        })),
      }));

      res.json({
        success: true,
        data: publicExperiments,
        count: publicExperiments.length,
      });
    } catch (error: any) {
      console.error('[ABTesting] Error fetching active experiments:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  })
);

export default router;
