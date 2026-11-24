/**
 * Admin Routes - A/B Testing Management
 *
 * Purpose:
 * - Manage A/B experiments and variants
 * - View experiment results and analytics
 * - Control experiment lifecycle (start, pause, stop)
 * - Manual user assignment for testing
 *
 * Requirements: FASE 5 - Admin tools for A/B testing management
 */

import express, { Request, Response } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';
import {
  getActiveExperiments,
  getExperimentById,
  assignUserToExperiment,
  trackExperimentEvent,
  calculateExperimentResults,
  getUserAssignments,
  getVariantConfig,
} from '../../services/abTestingService.js';
import abTestingService from '../../services/abTestingService.js';
import { supabaseAdmin } from '../../services/supabaseClient.js';

const router = express.Router();

// ─── Experiment Management ───────────────────────────────────────────────────

/**
 * GET /api/admin/ab-testing/experiments
 * Get all experiments
 */
router.get(
  '/experiments',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { status } = req.query;

    let experiments = abTestingService.DEFAULT_EXPERIMENTS;

    if (status) {
      experiments = experiments.filter((exp) => exp.status === status);
    }

    res.json({
      success: true,
      data: experiments,
      count: experiments.length,
    });
  })
);

/**
 * GET /api/admin/ab-testing/experiments/:experimentId
 * Get specific experiment details
 */
router.get(
  '/experiments/:experimentId',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { experimentId } = req.params;
    const experimentIdStr = Array.isArray(experimentId) ? experimentId[0] : experimentId;
    if (!experimentIdStr)
      return res.status(400).json({ success: false, error: 'experimentId is required' });

    const experiment = getExperimentById(experimentIdStr);

    if (!experiment) {
      return res.status(404).json({
        success: false,
        error: 'Experiment not found',
      });
    }

    // Get experiment results
    const results = await calculateExperimentResults(experimentIdStr);

    res.json({
      success: true,
      data: {
        experiment,
        results,
      },
    });

    return;
  })
);

/**
 * POST /api/admin/ab-testing/experiments
 * Create new experiment (admin only)
 */
router.post(
  '/experiments',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const newExperiment = req.body;

    // Validate experiment structure
    if (!newExperiment.name || !newExperiment.variants || !newExperiment.variants.length) {
      return res.status(400).json({
        success: false,
        error: 'Invalid experiment structure',
      });
    }

    // Los experimentos viven en código (abTestingService.DEFAULT_EXPERIMENTS) y no
    // hay tabla `experiments` para persistirlos — responder 501 honesto en vez de
    // fingir que se creó algo.
    res.status(501).json({
      success: false,
      error: 'experiment_persistence_not_implemented',
      message:
        'Experiment creation requires an experiments table; current experiments are code-defined and read-only.',
    });

    return;
  })
);

/**
 * PUT /api/admin/ab-testing/experiments/:experimentId/status
 * Update experiment status
 */
router.put(
  '/experiments/:experimentId/status',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { experimentId } = req.params;
    const { status } = req.body;

    if (!['draft', 'running', 'paused', 'completed'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status',
      });
    }

    // Los estados de experimentos son estáticos en código — no hay persistencia.
    res.status(501).json({
      success: false,
      error: 'experiment_status_update_not_implemented',
      message:
        'Experiment status updates require an experiments table; statuses are currently code-defined.',
    });

    return;
  })
);

// ─── User Assignment Management ──────────────────────────────────────────────

/**
 * POST /api/admin/ab-testing/assign-user
 * Manually assign user to experiment variant
 */
router.post(
  '/assign-user',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId, experimentId, variantId } = req.body;

    if (!userId || !experimentId) {
      return res.status(400).json({
        success: false,
        error: 'userId and experimentId are required',
      });
    }

    try {
      // If variantId is specified, force that assignment
      if (variantId) {
        const { error } = await supabaseAdmin.from('experiment_assignments').insert({
          user_id: userId,
          experiment_id: experimentId,
          variant_id: variantId,
          assigned_at: new Date().toISOString(),
        });

        if (error) {
          throw new Error(error.message);
        }
      } else {
        // Use automatic assignment
        const result = await assignUserToExperiment(userId, experimentId);

        if (!result) {
          throw new Error('Failed to assign user to experiment');
        }
      }

      res.json({
        success: true,
        message: 'User assigned to experiment',
      });
    } catch (error: any) {
      console.error('[ABTesting] Error assigning user:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

/**
 * GET /api/admin/ab-testing/assignments/:userId
 * Get user's experiment assignments
 */
router.get(
  '/assignments/:userId',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params;
    const userIdStr = Array.isArray(userId) ? userId[0] : userId;
    if (!userIdStr) return res.status(400).json({ success: false, error: 'userId is required' });

    const assignments = await getUserAssignments(userIdStr);

    // Enrich with experiment and variant details
    const enrichedAssignments = await Promise.all(
      assignments.map(async (assignment) => {
        const experiment = getExperimentById(assignment.experimentId);
        const variant = experiment?.variants.find((v) => v.id === assignment.variantId);

        return {
          ...assignment,
          experimentName: experiment?.name,
          variantName: variant?.name,
          variantConfig: variant?.config,
        };
      })
    );

    res.json({
      success: true,
      data: enrichedAssignments,
      count: enrichedAssignments.length,
    });

    return;
  })
);

/**
 * DELETE /api/admin/ab-testing/assignments/:assignmentId
 * Remove user assignment (for testing)
 */
router.delete(
  '/assignments/:assignmentId',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { assignmentId } = req.params;

    try {
      const { error } = await supabaseAdmin
        .from('experiment_assignments')
        .delete()
        .eq('id', assignmentId);

      if (error) {
        throw new Error(error.message);
      }

      res.json({
        success: true,
        message: 'Assignment removed',
      });
    } catch (error: any) {
      console.error('[ABTesting] Error removing assignment:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  })
);

// ─── Results and Analytics ───────────────────────────────────────────────────

/**
 * GET /api/admin/ab-testing/results/:experimentId
 * Get experiment results and analysis
 */
router.get(
  '/results/:experimentId',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { experimentId } = req.params;
    const experimentIdStr = Array.isArray(experimentId) ? experimentId[0] : experimentId;
    if (!experimentIdStr)
      return res.status(400).json({ success: false, error: 'experimentId is required' });

    const results = await calculateExperimentResults(experimentIdStr);

    if (!results) {
      return res.status(404).json({
        success: false,
        error: 'No results available for this experiment',
      });
    }

    res.json({
      success: true,
      data: results,
    });

    return;
  })
);

/**
 * GET /api/admin/ab-testing/events
 * Get experiment events with filtering
 */
router.get(
  '/events',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { experimentId, userId, eventType, limit = 100 } = req.query;

    try {
      let query = supabaseAdmin
        .from('experiment_events')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(parseInt(limit as string));

      if (experimentId) {
        // Need to join with assignments to filter by experimentId
        const { data: assignmentIds } = await supabaseAdmin
          .from('experiment_assignments')
          .select('id')
          .eq('experiment_id', experimentId);

        const ids = assignmentIds?.map((a) => a.id) || [];
        query = query.in('assignment_id', ids);
      }

      if (eventType) {
        query = query.eq('event_type', eventType);
      }

      const { data, error } = await query;

      if (error) {
        console.error('[ABTesting] Error fetching events:', error);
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
      console.error('[ABTesting] Error fetching events:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }

    return;
  })
);

/**
 * GET /api/admin/ab-testing/analytics
 * Get overall A/B testing analytics
 */
router.get(
  '/analytics',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    try {
      // Get overall statistics
      const { data: assignments } = await supabaseAdmin.from('experiment_assignments').select('*');

      const { data: events } = await supabaseAdmin.from('experiment_events').select('*');

      const totalAssignments = assignments?.length || 0;
      const totalConversions = assignments?.filter((a) => a.converted_at).length || 0;
      const totalEvents = events?.length || 0;

      // Get breakdown by experiment
      const experimentBreakdown = await Promise.all(
        abTestingService.DEFAULT_EXPERIMENTS.map(async (experiment) => {
          const expAssignments =
            assignments?.filter((a) => a.experiment_id === experiment.id) || [];
          const expConversions = expAssignments.filter((a) => a.converted_at).length;
          const expEvents =
            events?.filter((e) => {
              const assignment = assignments?.find((a) => a.id === e.assignment_id);
              return assignment?.experiment_id === experiment.id;
            }) || [];

          return {
            experimentId: experiment.id,
            experimentName: experiment.name,
            status: experiment.status,
            assignments: expAssignments.length,
            conversions: expConversions,
            conversionRate:
              expAssignments.length > 0 ? (expConversions / expAssignments.length) * 100 : 0,
            events: expEvents.length,
          };
        })
      );

      res.json({
        success: true,
        data: {
          overview: {
            totalAssignments,
            totalConversions,
            totalEvents,
            overallConversionRate:
              totalAssignments > 0 ? (totalConversions / totalAssignments) * 100 : 0,
          },
          byExperiment: experimentBreakdown,
        },
      });
    } catch (error: any) {
      console.error('[ABTesting] Error fetching analytics:', error);
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  })
);

export default router;
