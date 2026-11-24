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
import { cacheGetOrSet } from '../lib/redis.js';

const router = express.Router();

// TTLs de caché (segundos). Las métricas son por-organización y se comparten
// entre miembros (la membresía ya se verificó antes del cache).
const CACHE_TTL_ANALYTICS_S = 120;
const CACHE_TTL_ANALYTICS_REALTIME_S = 30;
const CACHE_TTL_ANALYTICS_SUMMARY_S = 60;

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

    const effectivePeriod = period || 'week';
    const metrics = await cacheGetOrSet(
      `byebut:dashanalytics:productivity:${orgId}:${effectivePeriod}`,
      () => calculateProductivityMetrics(orgId, effectivePeriod),
      CACHE_TTL_ANALYTICS_S
    );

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

    const effectivePeriod = period || 'week';
    // userId discrimina: un admin puede pedir métricas de otro miembro.
    const metrics = await cacheGetOrSet(
      `byebut:dashanalytics:burnout:${orgId}:${userId || 'all'}:${effectivePeriod}`,
      () => calculateBurnoutMetrics(orgId, userId, effectivePeriod),
      CACHE_TTL_ANALYTICS_S
    );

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

    const effectivePeriod = period || 'month';
    const metrics = await cacheGetOrSet(
      `byebut:dashanalytics:esg:${orgId}:${effectivePeriod}`,
      () => calculateESGMetrics(orgId, effectivePeriod),
      CACHE_TTL_ANALYTICS_S
    );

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

    // TTL más corto: es la vista "en vivo" del dashboard.
    const metrics = await cacheGetOrSet(
      `byebut:dashanalytics:realtime:${orgId}`,
      () => getRealTimeMetrics(orgId),
      CACHE_TTL_ANALYTICS_REALTIME_S
    );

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

    // Get all metrics in parallel (cacheado como agregado por organización)
    const summary = await cacheGetOrSet(
      `byebut:dashanalytics:summary:${orgId}`,
      async () => {
        const [productivity, burnout, esg, realtime] = await Promise.all([
          calculateProductivityMetrics(orgId, 'week'),
          calculateBurnoutMetrics(orgId, undefined, 'week'),
          calculateESGMetrics(orgId, 'month'),
          getRealTimeMetrics(orgId),
        ]);
        return { productivity, burnout, esg, realtime };
      },
      CACHE_TTL_ANALYTICS_SUMMARY_S
    );

    res.status(200).json(summary);
  } catch (error) {
    console.error('[DashboardAnalytics] Summary error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get metrics summary' });
  }
});

export default router;
