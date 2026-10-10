/**
 * Landing Intelligence Routes - Endpoints para aprendizaje de navegación
 *
 * Universo 1: Conversión en Tiempo Real
 */

import { Router } from 'express';
import { landingIntelligenceService } from '../services/landingIntelligenceService.js';
import { z } from 'zod';
import { ALL_SEGMENTS, isValidSegment, type Segment } from '../config/segments.js';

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
  try {
    const validated = NavigationEventSchema.parse(req.body);
    
    const event = {
      id: crypto.randomUUID(),
      sessionId: validated.sessionId,
      userId: validated.userId,
      timestamp: new Date(),
      section: validated.section,
      action: validated.action,
      durationMs: validated.durationMs,
      metadata: validated.metadata,
    };

    await landingIntelligenceService.trackNavigationEvent(event);

    res.json({
      success: true,
      message: 'Navigation event tracked',
    });
  } catch (error) {
    console.error('[Landing Intelligence] Track error:', error);
    res.status(400).json({
      success: false,
      error: 'Invalid request data',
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

    res.json({
      success: true,
      profile,
    });
  } catch (error) {
    console.error('[Landing Intelligence] Segment prediction error:', error);
    res.status(500).json({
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

    res.json({
      success: true,
      prediction,
    });
  } catch (error) {
    console.error('[Landing Intelligence] Conversion prediction error:', error);
    res.status(500).json({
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
router.get('/insights/:segment', async (req, res) => {
  try {
    const { segment } = req.params;

    if (!isValidSegment(segment)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid segment',
        validSegments: ALL_SEGMENTS,
      });
    }

    const insights = await landingIntelligenceService.getSegmentInsights(segment as Segment);

    res.json({
      success: true,
      insights,
    });
  } catch (error) {
    console.error('[Landing Intelligence] Insights error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get insights',
    });
  }
});

export default router;
