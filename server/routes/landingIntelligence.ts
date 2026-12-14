/**
 * Landing Intelligence Routes - Endpoints para aprendizaje de navegación
 *
 * Universo 1: Conversión en Tiempo Real
 */

import { Router, Request, Response } from 'express';
import { landingIntelligenceService } from '../services/landingIntelligenceService.js';
import { pool } from '../services/dbPool.js';
import { z } from 'zod';
import { ALL_SEGMENTS, isValidSegment, type Segment } from '../config/segments.js';
import { requireAdmin } from '../middleware/auth.js';
import { logger } from '../services/logger.js';

const router = Router();

// ═════════════════════════════════════════════════════════════════════════════
// SCHEMAS
// ═════════════════════════════════════════════════════════════════════════════

const NavigationEventSchema = z.object({
  sessionId: z.string().uuid(),
  userId: z.string().uuid().optional(),
  section: z.string(),
  action: z.enum(['view', 'scroll', 'click', 'hover', 'form_submit', 'abandon']),
  durationMs: z.number().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

// ═════════════════════════════════════════════════════════════════════════════
// ROUTES
// ═════════════════════════════════════════════════════════════════════════════

/**
 * POST /api/v1/landing/intelligence/track
 *
 * Registrar evento de navegación para learning
 */
router.post('/track', async (req, res) => {
  const parsed = NavigationEventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: 'Invalid request data',
    });
  }

  try {
    const event = {
      id: crypto.randomUUID(),
      sessionId: parsed.data.sessionId,
      userId: parsed.data.userId,
      timestamp: new Date(),
      section: parsed.data.section,
      action: parsed.data.action,
      durationMs: parsed.data.durationMs,
      metadata: parsed.data.metadata,
    };

    await landingIntelligenceService.trackNavigationEvent(event);

    return res.json({
      success: true,
      message: 'Navigation event tracked',
    });
  } catch (error) {
    logger.error('LANDING_INTELLIGENCE_TRACK_FAILED', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to track navigation event',
    });
  }
});

/**
 * GET /api/v1/landing/intelligence/segment/:sessionId
 *
 * Obtener predicción de segmento para sesión
 */
router.get('/segment/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;

    const profile = await landingIntelligenceService.predictSegment(sessionId);

    if (!profile) {
      return res.status(404).json({
        success: false,
        error: 'Session not found',
      });
    }

    return res.json({
      success: true,
      profile,
    });
  } catch (error) {
    console.error('[Landing Intelligence] Segment prediction error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to predict segment',
    });
  }
});

/**
 * GET /api/v1/landing/intelligence/conversion/:sessionId
 *
 * Obtener predicción de conversión para sesión
 */
router.get('/conversion/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;

    const prediction = await landingIntelligenceService.predictConversion(sessionId);

    if (!prediction) {
      return res.status(404).json({
        success: false,
        error: 'Session not found',
      });
    }

    return res.json({
      success: true,
      prediction,
    });
  } catch (error) {
    console.error('[Landing Intelligence] Conversion prediction error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to predict conversion',
    });
  }
});

/**
 * GET /api/v1/landing/intelligence/insights/:segment
 *
 * Obtener insights de segmentación
 */
// Las métricas agregadas y insights de segmento son analítica interna —
// admin only. Los endpoints por-sesión (track/segment/conversion/next-action/
// intervention) y los beacons A/B quedan públicos: los consume el funnel
// anónimo de la landing.
router.get('/insights/:segment', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { segment } = req.params as { segment: string };

    if (!isValidSegment(segment)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid segment',
        validSegments: ALL_SEGMENTS,
      });
    }

    const insights = await landingIntelligenceService.getSegmentInsights(segment as Segment);

    return res.json({
      success: true,
      insights,
    });
  } catch (error) {
    console.error('[Landing Intelligence] Insights error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to get insights',
    });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// MÉTRICAS AGREGADAS + RECOMENDACIONES DATA-DRIVEN + A/B SERVER-SIDE
// ═════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/v1/landing/intelligence/metrics
 *
 * Métricas reales agregadas desde landing_navigation_events.
 * Reemplaza al endpoint Rust /predictions/landing/metrics (503 + auth).
 */
router.get('/metrics', requireAdmin, async (_req, res) => {
  try {
    const metrics = await landingIntelligenceService.getLandingMetrics();
    return res.json({ success: true, metrics });
  } catch (error) {
    console.error('[Landing Intelligence] Metrics error:', error);
    return res.status(500).json({ success: false, error: 'Failed to get metrics' });
  }
});

/**
 * GET /api/v1/landing/intelligence/recommendations?segment=families
 *
 * Recomendaciones rankeadas por engagement real (views/clicks por sección).
 * Misma shape que LandingRecommendation del predictor Rust.
 */
router.get('/recommendations', async (req, res) => {
  try {
    const segment = typeof req.query.segment === 'string' ? req.query.segment : undefined;
    const { recommendations, ab_summary } =
      await landingIntelligenceService.getSectionRecommendations(segment);
    return res.json({ success: true, recommendations, ab_summary });
  } catch (error) {
    console.error('[Landing Intelligence] Recommendations error:', error);
    return res.status(500).json({ success: false, error: 'Failed to get recommendations' });
  }
});

const AbAssignSchema = z.object({
  test_name: z.string().min(1).max(100),
  subject_id: z.string().min(8).max(100),
  variants: z.array(z.string().min(1).max(50)).min(2).max(10),
});

/**
 * POST /api/v1/landing/intelligence/ab/assign
 *
 * Asignación server-side persistente: mismo subject_id + test_name → misma
 * variante para siempre (upsert en landing_ab_assignments). El hash es
 * determinista sobre el par (test_name, subject_id) — no hay random por
 * request, la variante es estable entre sesiones/dispositivos del sujeto.
 */
router.post('/ab/assign', async (req, res) => {
  try {
    const { test_name, subject_id, variants } = AbAssignSchema.parse(req.body);

    // Hash determinista FNV-1a sobre test_name + subject_id
    const input = `${test_name}:${subject_id}`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    const variant = variants[hash % variants.length];

    await pool.query(
      `INSERT INTO landing_ab_assignments (test_name, subject_id, variant)
       VALUES ($1, $2, $3)
       ON CONFLICT (test_name, subject_id) DO UPDATE SET last_seen_at = NOW()`,
      [test_name, subject_id, variant]
    );

    return res.json({ success: true, test_name, subject_id, variant });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ success: false, error: 'Invalid request data' });
    }
    console.error('[Landing Intelligence] AB assign error:', error);
    return res.status(500).json({ success: false, error: 'Failed to assign variant' });
  }
});

const AbConvertSchema = z.object({
  test_name: z.string().min(1).max(100),
  subject_id: z.string().min(8).max(100),
});

/**
 * POST /api/v1/landing/intelligence/ab/convert
 *
 * Registra una conversión para la variante asignada (CTA click, signup, etc).
 */
router.post('/ab/convert', async (req, res) => {
  try {
    const { test_name, subject_id } = AbConvertSchema.parse(req.body);

    const result = await pool.query(
      `UPDATE landing_ab_assignments
       SET conversions = conversions + 1, last_seen_at = NOW()
       WHERE test_name = $1 AND subject_id = $2
       RETURNING variant, conversions`,
      [test_name, subject_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No assignment found for subject — call /ab/assign first',
      });
    }

    return res.json({ success: true, ...result.rows[0] });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ success: false, error: 'Invalid request data' });
    }
    console.error('[Landing Intelligence] AB convert error:', error);
    return res.status(500).json({ success: false, error: 'Failed to record conversion' });
  }
});

const ConciergeInterventionSchema = z.object({
  sessionId: z.string().uuid(),
  intervention_id: z.string().min(1).max(120),
  outcome: z.enum(['shown', 'dismissed', 'clicked', 'converted']),
});

/**
 * GET /api/v1/landing/intelligence/next-action?sessionId=
 *
 * Landing Concierge ("el mozo"): decide la próxima intervención no
 * intrusiva para la sesión — qué mostrar, cuándo y por qué. Devuelve
 * { type: 'none' } cuando lo correcto es no molestar.
 */
router.get('/next-action', async (req, res) => {
  try {
    const sessionId = req.query.sessionId as string | undefined;
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'sessionId required' });
    }
    const action = await landingIntelligenceService.getNextAction(sessionId);
    return res.json({ success: true, action });
  } catch (error) {
    console.error('[Landing Intelligence] Next-action error:', error);
    return res.status(500).json({ success: false, error: 'Failed to get next action' });
  }
});

/**
 * POST /api/v1/landing/intelligence/intervention
 *
 * Registra el resultado de una intervención del concierge
 * (shown/dismissed/clicked/converted) — alimenta el loop de aprendizaje.
 */
router.post('/intervention', async (req, res) => {
  try {
    const validated = ConciergeInterventionSchema.parse(req.body);
    await landingIntelligenceService.recordInterventionOutcome(
      validated.sessionId,
      validated.intervention_id,
      validated.outcome
    );
    return res.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ success: false, error: 'Invalid request data' });
    }
    console.error('[Landing Intelligence] Intervention error:', error);
    return res.status(500).json({ success: false, error: 'Failed to record intervention' });
  }
});

/**
 * GET /api/v1/landing/intelligence/ab/results?test_name=X
 *
 * Resultados agregados por variante (asignaciones + conversiones).
 */
router.get('/ab/results', requireAdmin, async (req, res) => {
  try {
    const testName = req.query.test_name as string | undefined;
    if (!testName) {
      return res.status(400).json({ success: false, error: 'test_name required' });
    }

    const result = await pool.query(
      `SELECT variant,
              COUNT(*)::int AS assignments,
              SUM(conversions)::int AS conversions,
              ROUND(SUM(conversions)::numeric / NULLIF(COUNT(*), 0), 4) AS conversion_rate
       FROM landing_ab_assignments
       WHERE test_name = $1
       GROUP BY variant`,
      [testName]
    );

    return res.json({ success: true, test_name: testName, results: result.rows });
  } catch (error) {
    console.error('[Landing Intelligence] AB results error:', error);
    return res.status(500).json({ success: false, error: 'Failed to get AB results' });
  }
});

export default router;
