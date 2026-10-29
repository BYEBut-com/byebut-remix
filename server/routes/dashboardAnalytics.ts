/**
 * ByeBut Backend - Dashboard Analytics Routes
 *
 * Endpoints para enterprise dashboard analytics:
 *  - Productivity metrics
 *  - Burnout detection
 *  - ESG score tracking
 *  - Real-time metrics
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireOrganizationMembership } from '../services/accessControl.js';
import {
  calculateProductivityMetrics,
  calculateBurnoutMetrics,
  calculateESGMetrics,
  getRealTimeMetrics,
} from '../services/dashboardAnalytics.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/dashboard-analytics/:organizationId/productivity
 * Get productivity metrics for an organization
 */
router.get('/:organizationId/productivity', async (req: Request, res: Response) => {
  try {
    const { organizationId } = req.params;
    const { period } = req.query as { period?: 'day' | 'week' | 'month' };
    const userId = req.user!.id;

    const orgId = Array.isArray(organizationId) ? organizationId[0] : organizationId;
    if (!orgId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'organizationId is required' });
      return;
    }

    const member = await requireOrganizationMembership(userId, orgId);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    const metrics = await calculateProductivityMetrics(orgId, period || 'week');

    res.status(200).json({ metrics });
  } catch (error) {
    console.error('[DashboardAnalytics] Productivity metrics error:', error);
    res
      .status(500)
      .json({ error: 'INTERNAL_ERROR', message: 'Failed to get productivity metrics' });
  }
});

/**
 * GET /api/dashboard-analytics/:organizationId/burnout
 * Get burnout metrics for an organization or user
 */
router.get('/:organizationId/burnout', async (req: Request, res: Response) => {
  try {
    const { organizationId } = req.params;
    const { userId, period } = req.query as { userId?: string; period?: 'day' | 'week' | 'month' };
    const currentUser = req.user!.id;

    const orgId = Array.isArray(organizationId) ? organizationId[0] : organizationId;
    if (!orgId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'organizationId is required' });
      return;
    }

    const member = await requireOrganizationMembership(currentUser, orgId);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    // Only admins can view other users' burnout metrics
    if (userId && member.role !== 'admin' && member.role !== 'owner' && userId !== currentUser) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only admins can view other users burnout metrics' });
      return;
    }

    const metrics = await calculateBurnoutMetrics(orgId, userId, period || 'week');

    res.status(200).json({ metrics });
  } catch (error) {
    console.error('[DashboardAnalytics] Burnout metrics error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get burnout metrics' });
  }
});

/**
 * GET /api/dashboard-analytics/:organizationId/esg
 * Get ESG metrics for an organization
 */
router.get('/:organizationId/esg', async (req: Request, res: Response) => {
  try {
    const { organizationId } = req.params;
    const { period } = req.query as { period?: 'day' | 'week' | 'month' };
    const userId = req.user!.id;

    const orgId = Array.isArray(organizationId) ? organizationId[0] : organizationId;
    if (!orgId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'organizationId is required' });
      return;
    }

    const member = await requireOrganizationMembership(userId, orgId);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    const metrics = await calculateESGMetrics(orgId, period || 'month');

    res.status(200).json({ metrics });
  } catch (error) {
    console.error('[DashboardAnalytics] ESG metrics error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get ESG metrics' });
  }
});

/**
 * GET /api/dashboard-analytics/:organizationId/realtime
 * Get real-time metrics for an organization dashboard
 */
router.get('/:organizationId/realtime', async (req: Request, res: Response) => {
  try {
    const { organizationId } = req.params;
    const userId = req.user!.id;

    const orgId = Array.isArray(organizationId) ? organizationId[0] : organizationId;
    if (!orgId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'organizationId is required' });
      return;
    }

    const member = await requireOrganizationMembership(userId, orgId);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    const metrics = await getRealTimeMetrics(orgId);

    res.status(200).json({ metrics });
  } catch (error) {
    console.error('[DashboardAnalytics] Real-time metrics error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get real-time metrics' });
  }
});

/**
 * GET /api/dashboard-analytics/:organizationId/summary
 * Get summary of all metrics for an organization
 */
router.get('/:organizationId/summary', async (req: Request, res: Response) => {
  try {
    const { organizationId } = req.params;
    const userId = req.user!.id;

    const orgId = Array.isArray(organizationId) ? organizationId[0] : organizationId;
    if (!orgId) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'organizationId is required' });
      return;
    }

    const member = await requireOrganizationMembership(userId, orgId);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    // Get all metrics in parallel
    const [productivity, burnout, esg, realtime] = await Promise.all([
      calculateProductivityMetrics(orgId, 'week'),
      calculateBurnoutMetrics(orgId, undefined, 'week'),
      calculateESGMetrics(orgId, 'month'),
      getRealTimeMetrics(orgId),
    ]);

    res.status(200).json({
      productivity,
      burnout,
      esg,
      realtime,
    });
  } catch (error) {
    console.error('[DashboardAnalytics] Summary error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get metrics summary' });
  }
});

export default router;
