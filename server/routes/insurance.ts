/**
 * ByeBut Backend - Insurance Routes
 *
 * Endpoints de seguros de bienestar:
 *  - POST /api/v1/insurance/wellness-score → registrar wellness score para cálculo de prima
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §21.1
 */

import express, { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { asyncHandler, BadRequestError, UnauthorizedError } from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import {
  calculateWellnessScore,
  recordWellnessScore,
  calculatePremiumDiscount,
} from '../services/insuranceService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN (Zod)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Solicitud de wellness score
 */
const WellnessScoreRequestSchema = z.object({
  screen_time_hours: z.number().nonnegative(),
  carbon_saved_grams: z.number().nonnegative(),
  wellness_metrics: z.object({
    sleep_quality: z.number().min(0).max(1),
    physical_activity: z.number().min(0).max(1),
    digital_wellness: z.number().min(0).max(1),
  }),
});

type WellnessScoreRequest = z.infer<typeof WellnessScoreRequestSchema>;

/**
 * Respuesta de wellness score
 */
const WellnessScoreResponseSchema = z.object({
  wellness_score: z.number().min(0).max(1),
  premium_discount_percentage: z.number().min(0).max(50),
  recorded_at: z.string().datetime(),
});

type WellnessScoreResponse = z.infer<typeof WellnessScoreResponseSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación (JWT de usuario)
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/insurance/wellness-score
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Registra el wellness score de un usuario y calcula el descuento de prima de seguro.
 * El wellness score se calcula basándose en métricas de tiempo de pantalla, carbono ahorrado,
 * y métricas de bienestar (calidad de sueño, actividad física, bienestar digital).
 *
 * Body requerido:
 * {
 *   "screen_time_hours": 4.5,
 *   "carbon_saved_grams": 250,
 *   "wellness_metrics": {
 *     "sleep_quality": 0.8,
 *     "physical_activity": 0.7,
 *     "digital_wellness": 0.9
 *   }
 * }
 *
 * Respuesta (200):
 * {
 *   "wellness_score": 0.85,
 *   "premium_discount_percentage": 25.0,
 *   "recorded_at": "2026-09-04T12:00:00Z"
 * }
 *
 * Errores:
 * - 400: Body inválido
 * - 401: Sin JWT válido
 */
router.post(
  '/wellness-score',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body con Zod
    let body: WellnessScoreRequest;
    try {
      body = WellnessScoreRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Calcular wellness score (0-1)
    const wellnessScore = calculateWellnessScore(
      body.screen_time_hours,
      body.carbon_saved_grams,
      body.wellness_metrics
    );

    // Calcular descuento de prima (0-50%)
    const premiumDiscount = calculatePremiumDiscount(wellnessScore);

    // Registrar wellness score en DB
    await recordWellnessScore(userId, {
      screen_time_hours: body.screen_time_hours,
      carbon_saved_grams: body.carbon_saved_grams,
      wellness_metrics: body.wellness_metrics,
      calculated_score: wellnessScore,
      premium_discount_percentage: premiumDiscount,
    });

    const response: WellnessScoreResponse = {
      wellness_score: wellnessScore,
      premium_discount_percentage: premiumDiscount,
      recorded_at: new Date().toISOString(),
    };

    logger.info('[InsuranceRouter] Wellness score recorded', {
      userId,
      wellnessScore,
      premiumDiscount,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;
