/**
 * ByeBut Backend - Subscription Routes
 *
 * Endpoint de gestión de suscripciones familiares:
 *  - GET  /api/v1/subscriptions/status        → estado actual, dispositivos, trial
 *  - POST /api/v1/subscriptions/change-cycle  → cambio mensual ↔ anual con prorrateo
 *  - POST /api/v1/subscriptions/cancel        → registra cancelación (mantiene acceso hasta fin de período)
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §3.1
 */

import express, { Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import {
  asyncHandler,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import subscriptionService, {
  calculateProrating,
  recordSubscriptionEvent,
  BillingCycleSchema,
} from '../services/subscriptionService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN (Zod)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Respuesta de estado de suscripción
 */
const SubscriptionStatusResponseSchema = z.object({
  plan: z.string(),
  deviceCount: z.number().nonnegative(),
  trialStatus: z.object({
    isActive: z.boolean(),
    daysRemaining: z.number().optional(),
  }),
  subscriptionId: z.string(),
});

type SubscriptionStatusResponse = z.infer<typeof SubscriptionStatusResponseSchema>;

/**
 * Solicitud para cambiar ciclo de facturación
 */
const ChangeCycleRequestSchema = z.object({
  newCycle: BillingCycleSchema,
});

type ChangeCycleRequest = z.infer<typeof ChangeCycleRequestSchema>;

/**
 * Respuesta para cambio de ciclo con prorrateo
 */
const ChangeCycleResponseSchema = z.object({
  newPlan: z.string(),
  credit: z.number().nonnegative(),
  charge: z.number().nonnegative(),
  net: z.number().nonnegative(),
  effectiveDate: z.string().datetime(),
});

type ChangeCycleResponse = z.infer<typeof ChangeCycleResponseSchema>;

/**
 * Solicitud de cancelación (razón opcional)
 */
const CancelSubscriptionRequestSchema = z.object({
  reason: z.string().optional(),
});

type CancelSubscriptionRequest = z.infer<typeof CancelSubscriptionRequestSchema>;

/**
 * Respuesta de cancelación
 */
const CancelSubscriptionResponseSchema = z.object({
  status: z.literal('pending_cancellation'),
  effectiveDate: z.string().datetime(),
});

type CancelSubscriptionResponse = z.infer<typeof CancelSubscriptionResponseSchema>;

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Requiere autenticación (JWT de usuario)
// ═══════════════════════════════════════════════════════════════════════════════

// Aplicar middleware de auth a todas las rutas
router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: GET /api/v1/subscriptions/status
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna el estado actual de la suscripción del usuario:
 * - plan vigente
 * - cantidad de dispositivos registrados
 * - estado del trial (activo/inactivo y días restantes)
 * - ID de suscripción
 *
 * Respuesta (200):
 * {
 *   "plan": "family",
 *   "deviceCount": 3,
 *   "trialStatus": { "isActive": false },
 *   "subscriptionId": "sub_123abc"
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 404: Usuario no tiene suscripción
 */
router.get(
  '/status',
  asyncHandler(async (req: any, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Consultar suscripción del usuario en Supabase
    const { data: subscription, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, plan_type, trial_ends_at, current_period_end')
      .eq('user_id', userId)
      .single();

    if (subError || !subscription) {
      logger.warn('[SubscriptionsRouter] Subscription not found', {
        userId,
        error: subError?.message,
      });
      throw new NotFoundError('User has no active subscription', 'SUBSCRIPTION_NOT_FOUND');
    }

    // Contar dispositivos del usuario
    const { count: deviceCount, error: devError } = await supabaseAdmin
      .from('devices_unified')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (devError) {
      logger.error('[SubscriptionsRouter] Failed to count devices', {
        userId,
        error: devError.message,
      });
      throw new Error('Device count query failed');
    }

    // Calcular estado del trial
    const now = new Date();
    const trialEndsAt = subscription.trial_ends_at ? new Date(subscription.trial_ends_at) : null;
    const isTrialActive = trialEndsAt ? trialEndsAt > now : false;
    const daysRemaining =
      isTrialActive && trialEndsAt
        ? Math.ceil((trialEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        : undefined;

    const response: SubscriptionStatusResponse = {
      plan: subscription.plan_type || 'free',
      deviceCount: deviceCount ?? 0,
      trialStatus: {
        isActive: isTrialActive,
        daysRemaining,
      },
      subscriptionId: subscription.id,
    };

    logger.info('[SubscriptionsRouter] Subscription status retrieved', {
      userId,
      plan: response.plan,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: POST /api/v1/subscriptions/change-cycle
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Cambia el ciclo de facturación entre mensual y anual.
 * Calcula el prorrateo (crédito de días no utilizados vs. cargo de nuevo ciclo).
 * Registra el evento en subscription_events.
 *
 * Body requerido:
 * {
 *   "newCycle": "monthly" | "annual"
 * }
 *
 * Respuesta (200):
 * {
 *   "newPlan": "family_annual",
 *   "credit": 15.50,
 *   "charge": 119.99,
 *   "net": 104.49,
 *   "effectiveDate": "2026-09-01T12:00:00Z"
 * }
 *
 * Errores:
 * - 400: Body inválido (newCycle no presente o valor incorrecto)
 * - 401: Sin JWT válido
 * - 404: Usuario no tiene suscripción
 */
router.post(
  '/change-cycle',
  asyncHandler(async (req: any, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body con Zod
    let body: ChangeCycleRequest;
    try {
      body = ChangeCycleRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Consultar suscripción actual del usuario
    const { data: subscription, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, plan_type, current_period_start, current_period_end, billing_cycle')
      .eq('user_id', userId)
      .single();

    if (subError || !subscription) {
      logger.warn('[SubscriptionsRouter] Subscription not found for cycle change', {
        userId,
        error: subError?.message,
      });
      throw new NotFoundError('User has no active subscription', 'SUBSCRIPTION_NOT_FOUND');
    }

    // Validar que el nuevo ciclo es diferente al actual
    if (subscription.billing_cycle === body.newCycle) {
      throw new BadRequestError(
        `User is already on ${body.newCycle} billing cycle`,
        'CYCLE_NO_CHANGE'
      );
    }

    // Calcular prorrateo
    const now = new Date();
    const periodEnd = new Date(subscription.current_period_end);
    const daysRemaining = Math.max(
      0,
      Math.ceil((periodEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    );
    const totalDaysInPeriod = subscription.billing_cycle === 'annual' ? 365 : 30;

    // Precios: asumir que están en `server/config/pricing.ts`
    // Para esta implementación usamos valores de demo
    const currentPrice = subscription.billing_cycle === 'annual' ? 119.99 : 9.99;
    const newPrice = body.newCycle === 'annual' ? 119.99 : 9.99;

    const proratingResult = calculateProrating(
      daysRemaining,
      currentPrice,
      newPrice,
      totalDaysInPeriod
    );

    // Registrar evento de cambio de ciclo
    const effectiveDate = new Date().toISOString();
    await recordSubscriptionEvent({
      subscription_id: subscription.id,
      user_id: userId,
      event_type: 'renewed',
      reason: `billing_cycle_change_to_${body.newCycle}`,
      metadata: {
        oldCycle: subscription.billing_cycle,
        newCycle: body.newCycle,
        ...proratingResult,
      },
    });

    // Actualizar la suscripción en DB (solo ejemplo; en producción usar transacción)
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        billing_cycle: body.newCycle,
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscription.id);

    if (updateError) {
      logger.error('[SubscriptionsRouter] Failed to update subscription cycle', {
        subscriptionId: subscription.id,
        error: updateError.message,
      });
      throw new Error('Failed to update subscription');
    }

    const response: ChangeCycleResponse = {
      newPlan: `${subscription.plan_type}_${body.newCycle}`,
      credit: proratingResult.credit,
      charge: proratingResult.charge,
      net: proratingResult.net,
      effectiveDate,
    };

    logger.info('[SubscriptionsRouter] Subscription cycle changed', {
      userId,
      oldCycle: subscription.billing_cycle,
      newCycle: body.newCycle,
      net: response.net,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: POST /api/v1/subscriptions/cancel
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Cancela la suscripción del usuario.
 * La cancelación es "pending" hasta el fin del período de facturación actual,
 * durante el cual el usuario mantiene acceso.
 *
 * Body opcional:
 * {
 *   "reason": "string (optional)"
 * }
 *
 * Respuesta (200):
 * {
 *   "status": "pending_cancellation",
 *   "effectiveDate": "2026-10-01T00:00:00Z"
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 404: Usuario no tiene suscripción
 */
router.post(
  '/cancel',
  asyncHandler(async (req: any, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body con Zod (opcional)
    let body: CancelSubscriptionRequest = {};
    if (req.body) {
      try {
        body = CancelSubscriptionRequestSchema.parse(req.body);
      } catch (err) {
        if (err instanceof ZodError) {
          throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
            issues: err.issues,
          });
        }
        throw err;
      }
    }

    // Consultar suscripción del usuario
    const { data: subscription, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, plan_type, current_period_end, status')
      .eq('user_id', userId)
      .single();

    if (subError || !subscription) {
      logger.warn('[SubscriptionsRouter] Subscription not found for cancellation', {
        userId,
        error: subError?.message,
      });
      throw new NotFoundError('User has no active subscription', 'SUBSCRIPTION_NOT_FOUND');
    }

    // Registrar evento de cancelación
    const effectiveDate = new Date(subscription.current_period_end).toISOString();
    await recordSubscriptionEvent({
      subscription_id: subscription.id,
      user_id: userId,
      event_type: 'cancelled',
      reason: body.reason || 'user_requested',
      metadata: {
        cancellationTime: new Date().toISOString(),
        reason: body.reason,
      },
    });

    // Actualizar estado de suscripción a "pending_cancellation"
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'pending_cancellation',
        cancelled_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscription.id);

    if (updateError) {
      logger.error('[SubscriptionsRouter] Failed to cancel subscription', {
        subscriptionId: subscription.id,
        error: updateError.message,
      });
      throw new Error('Failed to cancel subscription');
    }

    const response: CancelSubscriptionResponse = {
      status: 'pending_cancellation',
      effectiveDate,
    };

    logger.info('[SubscriptionsRouter] Subscription cancelled', {
      userId,
      subscriptionId: subscription.id,
      effectiveDate,
    });

    res.status(200).json(response);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;
