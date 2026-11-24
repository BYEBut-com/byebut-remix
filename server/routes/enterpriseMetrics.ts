/**
 * ByeBut Backend - Enterprise Metrics Routes
 *
 * Endpoints for enterprise metrics, wellbeing data, burnout risk, and ESG scores.
 * These metrics complement the organizations API with detailed analytics.
 *
 * Endpoints:
 *   GET /api/enterprise-metrics/:organizationId/wellbeing    - Get wellbeing metrics
 *   GET /api/enterprise-metrics/:organizationId/burnout      - Get burnout risk data
 *   GET /api/enterprise-metrics/:organizationId/esg          - Get ESG scores
 *   GET /api/enterprise-metrics/:organizationId/compliance   - Get compliance metrics
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, NotFoundError, UnauthorizedError } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';
import { redisCache } from '../services/redisCache.js';

const router = express.Router();
const METRICS_CACHE_TTL = 300; // 5 minutos TTL

/**
 * GET /api/enterprise-metrics/:organizationId/wellbeing
 * Get wellbeing metrics for an organization
 */
router.get(
  '/:organizationId/wellbeing',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId } = req.params;
    const user = req.user as any;

    // Verify user has access to this organization
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', organizationId)
      .eq('user_id', user.id)
      .single();

    if (memberError || !member) {
      throw new UnauthorizedError('You do not have access to this organization');
    }

    // Try cache hit
    const cacheKey = `enterprise:${organizationId}:wellbeing`;
    const cachedData = await redisCache.get(cacheKey);
    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    // Get organization metrics
    const { data: metrics, error: metricsError } = await supabaseAdmin
      .from('organization_metrics')
      .select('*')
      .eq('org_id', organizationId)
      .order('date', { ascending: false })
      .limit(30);

    if (metricsError) {
      logger.error('[EnterpriseMetrics] Failed to fetch wellbeing metrics', metricsError);
      throw new Error('Failed to fetch wellbeing metrics');
    }

    // Calculate aggregate metrics
    const wellbeingMetrics = metrics?.reduce((acc: any, m: any) => {
      return {
        totalFocusHours: (acc.totalFocusHours || 0) + (m.focus_hours || 0),
        totalErgonomicPausas: (acc.totalErgonomicPausas || 0) + (m.ergonomic_pauses || 0),
        avgWellbeingScore: metrics
          ? (acc.avgWellbeingScore || 0) + (m.wellbeing_score || 0)
          : m.wellbeing_score || 0,
        totalEmployees: (acc.totalEmployees || 0) + (m.active_employees || 0),
      };
    }, {});

    const avgWellbeingScore =
      metrics?.length > 0
        ? Math.round((wellbeingMetrics.avgWellbeingScore / metrics.length) * 10) / 10
        : 0;

    // Burnout reduction rate: real trend of avg stress_level between the first
    // and second half of the fetched period (metrics come DESC by date).
    // null cuando no hay datos suficientes para comparar.
    let burnoutReductionRate: number | null = null;
    if (metrics && metrics.length >= 2) {
      const chronological = [...metrics].reverse(); // ASC por fecha
      const mid = Math.floor(chronological.length / 2);
      const earlyHalf = chronological.slice(0, mid);
      const lateHalf = chronological.slice(mid);
      const avgStress = (rows: any[]) =>
        rows.reduce((sum: number, m: any) => sum + (m.stress_level || 0), 0) / (rows.length || 1);
      const earlyStress = avgStress(earlyHalf);
      const lateStress = avgStress(lateHalf);
      if (earlyStress > 0) {
        burnoutReductionRate =
          Math.round(((earlyStress - lateStress) / earlyStress) * 1000) / 10;
      }
    }

    const responsePayload = {
      organization_id: organizationId,
      activeFocusHours: wellbeingMetrics.totalFocusHours || 0,
      ergonomicPausasCompleted: wellbeingMetrics.totalErgonomicPausas || 0,
      avgWellbeingScore,
      totalEmployees: wellbeingMetrics.totalEmployees || 0,
      burnoutReductionRate,
      burnoutReductionAssessed: burnoutReductionRate !== null,
      historicalData: metrics || [],
    };

    await redisCache.set(cacheKey, responsePayload, METRICS_CACHE_TTL);
    res.status(200).json(responsePayload);

    return;
  })
);

/**
 * GET /api/enterprise-metrics/:organizationId/burnout
 * Get burnout risk data for an organization
 */
router.get(
  '/:organizationId/burnout',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId } = req.params;
    const user = req.user as any;

    // Verify user has access to this organization
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', organizationId)
      .eq('user_id', user.id)
      .single();

    if (memberError || !member) {
      throw new UnauthorizedError('You do not have access to this organization');
    }

    // Try cache hit
    const cacheKey = `enterprise:${organizationId}:burnout`;
    const cachedData = await redisCache.get(cacheKey);
    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    // Get organization metrics for burnout risk calculation
    const { data: metrics, error: metricsError } = await supabaseAdmin
      .from('organization_metrics')
      .select('*')
      .eq('org_id', organizationId)
      .order('date', { ascending: false })
      .limit(90); // Last 90 days

    if (metricsError) {
      logger.error('[EnterpriseMetrics] Failed to fetch burnout metrics', metricsError);
      throw new Error('Failed to fetch burnout metrics');
    }

    // Calculate burnout risk based on trends
    const recentMetrics = metrics?.slice(-30) || []; // Last 30 days
    const avgStressLevel =
      recentMetrics.reduce((sum: number, m: any) => sum + (m.stress_level || 0), 0) /
      (recentMetrics.length || 1);
    const avgSleepScore =
      recentMetrics.reduce((sum: number, m: any) => sum + (m.sleep_score || 0), 0) /
      (recentMetrics.length || 1);
    const avgWorkload =
      recentMetrics.reduce((sum: number, m: any) => sum + (m.workload_hours || 0), 0) /
      (recentMetrics.length || 1);

    // Simple burnout risk calculation
    const burnoutRisk = Math.min(
      100,
      Math.max(
        0,
        avgStressLevel * 0.4 +
          (100 - avgSleepScore) * 0.3 +
          (avgWorkload > 50 ? (avgWorkload - 50) * 0.3 : 0)
      )
    );

    const riskLevel = burnoutRisk < 30 ? 'low' : burnoutRisk < 60 ? 'medium' : 'high';

    const responsePayload = {
      organization_id: organizationId,
      burnoutRisk: Math.round(burnoutRisk),
      riskLevel,
      avgStressLevel: Math.round(avgStressLevel),
      avgSleepScore: Math.round(avgSleepScore),
      avgWorkload: Math.round(avgWorkload),
      recommendations:
        riskLevel === 'high'
          ? [
              'Consider reducing workload',
              'Encourage more breaks',
              'Review stress management programs',
            ]
          : [],
      historicalData: metrics || [],
    };

    await redisCache.set(cacheKey, responsePayload, METRICS_CACHE_TTL);
    res.status(200).json(responsePayload);

    return;
  })
);

/**
 * GET /api/enterprise-metrics/:organizationId/esg
 * Get ESG scores for an organization
 */
router.get(
  '/:organizationId/esg',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId } = req.params;
    const user = req.user as any;

    // Verify user has access to this organization
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', organizationId)
      .eq('user_id', user.id)
      .single();

    if (memberError || !member) {
      throw new UnauthorizedError('You do not have access to this organization');
    }

    // Try cache hit
    const cacheKey = `enterprise:${organizationId}:esg`;
    const cachedData = await redisCache.get(cacheKey);
    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    // Get ESG reports
    const { data: reports, error: reportsError } = await supabaseAdmin
      .from('esg_reports')
      .select('*')
      .eq('org_id', organizationId)
      .order('period_end', { ascending: false })
      .limit(12); // Last 12 months

    if (reportsError) {
      logger.error('[EnterpriseMetrics] Failed to fetch ESG reports', reportsError);
      throw new Error('Failed to fetch ESG reports');
    }

    // Get latest ESG scores
    const latestReport = reports?.[reports.length - 1];

    // Calculate carbon credits if available
    const { data: carbonCredits, error: carbonError } = await supabaseAdmin
      .from('carbon_credits')
      .select('amount_kg')
      .eq('organization_id', organizationId);

    const totalCarbonCredits = (carbonCredits ?? []).reduce(
      (s: number, r: any) => s + (r.amount_kg || 0),
      0
    );

    const responsePayload = {
      organization_id: organizationId,
      eScore: latestReport?.e_score ?? null,
      sScore: latestReport?.s_score ?? null,
      gScore: latestReport?.g_score ?? null,
      overallScore: latestReport?.overall_score ?? null,
      carbonCredits: totalCarbonCredits,
      co2Avoided: latestReport?.co2_avoided_tons || 0,
      lastReportDate: latestReport?.report_date || null,
      historicalData: reports || [],
    };

    await redisCache.set(cacheKey, responsePayload, METRICS_CACHE_TTL);
    res.status(200).json(responsePayload);

    return;
  })
);

/**
 * GET /api/enterprise-metrics/:organizationId/compliance
 * Get compliance metrics for an organization
 */
router.get(
  '/:organizationId/compliance',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId } = req.params;
    const user = req.user as any;

    // Verify user has access to this organization
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', organizationId)
      .eq('user_id', user.id)
      .single();

    if (memberError || !member) {
      throw new UnauthorizedError('You do not have access to this organization');
    }

    // Try cache hit
    const cacheKey = `enterprise:${organizationId}:compliance`;
    const cachedData = await redisCache.get(cacheKey);
    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    // Get compliance data from organization metrics
    const { data: metrics, error: metricsError } = await supabaseAdmin
      .from('organization_metrics')
      .select('*')
      .eq('org_id', organizationId)
      .order('date', { ascending: false })
      .limit(1);

    if (metricsError) {
      logger.error('[EnterpriseMetrics] Failed to fetch compliance metrics', metricsError);
      throw new Error('Failed to fetch compliance metrics');
    }

    const latestMetrics = metrics?.[0];

    const responsePayload = {
      organization_id: organizationId,
      has_data: (metrics?.length ?? 0) > 0,
      complianceIndex: latestMetrics?.compliance_score ?? null,
      dataRetentionCompliance: latestMetrics?.data_retention_compliance ?? null,
      securityScore: latestMetrics?.security_score ?? null,
      privacyScore: latestMetrics?.privacy_score ?? null,
      lastAuditDate: latestMetrics?.last_audit_date || null,
      openIssues: latestMetrics?.open_compliance_issues ?? 0,
      resolvedIssues: latestMetrics?.resolved_compliance_issues ?? 0,
    };

    await redisCache.set(cacheKey, responsePayload, METRICS_CACHE_TTL);
    res.status(200).json(responsePayload);

    return;
  })
);

export default router;
