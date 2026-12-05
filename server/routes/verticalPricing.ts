/**
 * Vertical Pricing Intelligence API Routes
 *
 * Pricing dinámico cuántico basado en:
 * - Tasador (:8087) — proyecciones de negocio
 * - Predictores — ensemble multi-backend
 * - Análisis competitivo — datos de mercado por vertical
 * - Disruption score — diferenciadores únicos ByeBut
 *
 * Endpoints:
 * - GET  /api/v1/pricing/verticals — pricing calculado para todas las verticales
 * - GET  /api/v1/pricing/vertical/:vertical — pricing específico por vertical
 * - POST /api/v1/pricing/calculate — calcular pricing con parámetros custom
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import verticalPricingIntelligence from '../services/verticalPricingIntelligence.js';

const router = Router();

// Schema para cálculo custom
const PricingCalculationSchema = z.object({
  vertical: z.string(),
  seats: z.number().optional(),
  targetPosition: z.enum(['disruptor', 'leader', 'follower', 'niche']).optional(),
  customDisruption: z.object({
    aiNative: z.boolean().optional(),
    blockchainVerified: z.boolean().optional(),
    realTimeTelemetry: z.boolean().optional(),
    multiVertical: z.boolean().optional(),
    localFirst: z.boolean().optional(),
    apiFirst: z.boolean().optional(),
    openSource: z.boolean().optional(),
  }).optional(),
});

/**
 * GET /api/v1/pricing/verticals
 * Pricing calculado para todas las verticales
 */
router.get('/verticals', async (req: Request, res: Response) => {
  try {
    const seats = req.query.seats ? parseInt(req.query.seats as string) : undefined;
    const targetPosition = req.query.targetPosition as 'disruptor' | 'leader' | 'follower' | 'niche' | undefined;

    const results = await verticalPricingIntelligence.calculateAllVerticalsPricing({
      seats,
      targetPosition,
    });

    res.json({
      success: true,
      data: results,
      metadata: {
        count: results.length,
        calculatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Pricing verticals error:', error);
    res.status(500).json({ error: 'Failed to calculate pricing for verticals' });
  }
});

/**
 * GET /api/v1/pricing/vertical/:vertical
 * Pricing específico por vertical
 */
router.get('/vertical/:vertical', async (req: Request, res: Response) => {
  try {
    const { vertical } = req.params;
    const seats = req.query.seats ? parseInt(req.query.seats as string) : undefined;
    const targetPosition = req.query.targetPosition as 'disruptor' | 'leader' | 'follower' | 'niche' | undefined;

    const result = await verticalPricingIntelligence.calculatePricing(vertical, {
      seats,
      targetPosition,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Pricing vertical error:', error);
    res.status(500).json({ error: 'Failed to calculate pricing for vertical' });
  }
});

/**
 * POST /api/v1/pricing/calculate
 * Calcular pricing con parámetros custom
 */
router.post('/calculate', async (req: Request, res: Response) => {
  try {
    const body = PricingCalculationSchema.parse(req.body);

    const result = await verticalPricingIntelligence.calculatePricing(body.vertical, {
      seats: body.seats,
      targetPosition: body.targetPosition,
      customDisruption: body.customDisruption,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Pricing calculate error:', error);
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Invalid request body', details: error.errors });
    } else {
      res.status(500).json({ error: 'Failed to calculate pricing' });
    }
  }
});

export default router;
