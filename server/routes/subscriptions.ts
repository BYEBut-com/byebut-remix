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
  ServiceUnavailableError,
  UnauthorizedError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import subscriptionService, {
  recordSubscriptionEvent,
  BillingCycleSchema,
  calculateUnifiedBill,
  getUnifiedSubscriptionByUser,
  hookPerformanceContractCreated,
  hookESGCertificationCreated,
  hookDataSubscriptionCreated,
  hookConsultingProjectCreated,
} from '../services/subscriptionService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  createPerformanceContract,
  activatePerformanceContract,
} from '../services/performanceBillingService.js';
import {
  createESGCertification,
  issueESGCertification,
} from '../services/esgCertificationService.js';
import {
  createDataAnalyticsSubscription,
  activateDataAnalyticsSubscription,
} from '../services/dataAnalyticsService.js';
import {
  createConsultingProject,
  startConsultingProject,
} from '../services/consultingService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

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
// SCHEMAS DE VALIDACIÓN PARA MULTI-MODEL BILLING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Solicitud para crear contrato performance
 */
const CreatePerformanceContractRequestSchema = z.object({
  segment: z.enum(['casino', 'government', 'retail']),
  baseline_value: z.number().nonnegative(),
  contract_start: z.string().datetime(),
  contract_end: z.string().datetime().optional(),
  organization_id: z.string().uuid().optional(),
});

type CreatePerformanceContractRequest = z.infer<typeof CreatePerformanceContractRequestSchema>;

/**
 * Solicitud para crear certificación ESG
 */
const CreateESGCertificationRequestSchema = z.object({
  certification_type: z.enum(['basic', 'premium', 'enterprise']),
  annual_savings_usd: z.number().nonnegative(),
  issue_date: z.string().date().optional(),
  organization_id: z.string().uuid().optional(),
});

type CreateESGCertificationRequest = z.infer<typeof CreateESGCertificationRequestSchema>;

/**
 * Solicitud para crear suscripción de datos
 */
const CreateDataSubscriptionRequestSchema = z.object({
  service_type: z.enum(['analytics', 'benchmarking', 'insights', 'api']),
  subscription_start: z.string().datetime().optional(),
  subscription_end: z.string().datetime().optional(),
  organization_id: z.string().uuid().optional(),
});

type CreateDataSubscriptionRequest = z.infer<typeof CreateDataSubscriptionRequestSchema>;

/**
 * Solicitud para crear proyecto consulting
 */
const CreateConsultingProjectRequestSchema = z.object({
  project_type: z.enum(['implementation', 'optimization', 'esg', 'training']),
  agreed_fee_usd: z.number().nonnegative().optional(),
  estimated_hours: z.number().nonnegative().optional(),
  start_date: z.string().date().optional(),
  end_date: z.string().date().optional(),
  notes: z.string().optional(),
  organization_id: z.string().uuid().optional(),
});

type CreateConsultingProjectRequest = z.infer<typeof CreateConsultingProjectRequestSchema>;

/**
 * Solicitud para calcular factura unificada
 */
const CalculateBillRequestSchema = z.object({
  period_start: z.string().date(),
  period_end: z.string().date(),
});

type CalculateBillRequest = z.infer<typeof CalculateBillRequestSchema>;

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
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Consultar suscripción del usuario en Supabase
    const { data: subscription, error: subError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, plan_type, trial_ends_at, current_period_ends_at')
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
 * Cambio temporalmente deshabilitado hasta contar con datos de ciclo confiables
 * y un flujo de cobro confirmado por Mercado Pago.
 *
 * Body requerido:
 * {
 *   "newCycle": "monthly" | "annual"
 * }
 *
 * Errores:
 * - 400: Body inválido (newCycle no presente o valor incorrecto)
 * - 401: Sin JWT válido
 * - 503: No se puede garantizar el cobro y la persistencia del cambio
 */
router.post(
  '/change-cycle',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body con Zod
    try {
      ChangeCycleRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    throw new ServiceUnavailableError(
      'El cambio de ciclo está temporalmente deshabilitado hasta verificar el periodo de facturación y confirmar el cobro con Mercado Pago.',
      'BILLING_CHANGE_UNAVAILABLE'
    );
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
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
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
      .select('id, plan_type, current_period_ends_at, status')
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
    const effectiveDate = new Date(subscription.current_period_ends_at).toISOString();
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
// ENDPOINT 4: POST /api/v1/subscriptions/performance-contract
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea un contrato performance-based y lo vincula a la suscripción del usuario.
 *
 * Body requerido:
 * {
 *   "segment": "casino" | "government" | "retail",
 *   "baseline_value": 1000,
 *   "contract_start": "2026-10-01T00:00:00Z",
 *   "contract_end": "2027-10-01T00:00:00Z" (optional),
 *   "organization_id": "uuid" (optional)
 * }
 *
 * Respuesta (201):
 * {
 *   "contract_id": "uuid",
 *   "subscription_id": "uuid",
 *   "segment": "casino",
 *   "status": "pending"
 * }
 *
 * Errores:
 * - 400: Body inválido
 * - 401: Sin JWT válido
 * - 500: Error al crear contrato o suscripción
 */
router.post(
  '/performance-contract',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    try {
      CreatePerformanceContractRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Crear contrato performance
    const contract = await createPerformanceContract({
      customer_id: userId,
      organization_id: req.body.organization_id,
      segment: req.body.segment,
      baseline_value: req.body.baseline_value,
      contract_start: req.body.contract_start,
      contract_end: req.body.contract_end,
    });

    // Vincular a suscripción unificada
    await hookPerformanceContractCreated(userId, contract.id, req.body.segment);

    logger.info('[SubscriptionsRouter] Performance contract created', {
      userId,
      contractId: contract.id,
      segment: req.body.segment,
    });

    res.status(201).json({
      contract_id: contract.id,
      segment: contract.segment,
      status: contract.status,
      created_at: contract.created_at,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: POST /api/v1/subscriptions/esg-certification
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una certificación ESG y la vincula a la suscripción del usuario.
 *
 * Body requerido:
 * {
 *   "certification_type": "basic" | "premium" | "enterprise",
 *   "annual_savings_usd": 50000,
 *   "issue_date": "2026-10-01" (optional),
 *   "organization_id": "uuid" (optional)
 * }
 *
 * Respuesta (201):
 * {
 *   "certification_id": "uuid",
 *   "subscription_id": "uuid",
 *   "certification_type": "premium",
 *   "status": "pending"
 * }
 *
 * Errores:
 * - 400: Body inválido
 * - 401: Sin JWT válido
 * - 500: Error al crear certificación o suscripción
 */
router.post(
  '/esg-certification',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    try {
      CreateESGCertificationRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Crear certificación ESG
    const certification = await createESGCertification({
      customer_id: userId,
      organization_id: req.body.organization_id,
      certification_type: req.body.certification_type,
      annual_savings_usd: req.body.annual_savings_usd,
      issue_date: req.body.issue_date,
    });

    // Vincular a suscripción unificada
    await hookESGCertificationCreated(userId, certification.id, req.body.certification_type);

    logger.info('[SubscriptionsRouter] ESG certification created', {
      userId,
      certificationId: certification.id,
      certificationType: req.body.certification_type,
    });

    res.status(201).json({
      certification_id: certification.id,
      certification_type: certification.certification_type,
      status: certification.status,
      created_at: certification.created_at,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 6: POST /api/v1/subscriptions/data-subscription
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea una suscripción de data analytics y la vincula a la suscripción del usuario.
 *
 * Body requerido:
 * {
 *   "service_type": "analytics" | "benchmarking" | "insights" | "api",
 *   "subscription_start": "2026-10-01T00:00:00Z" (optional),
 *   "subscription_end": "2027-10-01T00:00:00Z" (optional),
 *   "organization_id": "uuid" (optional)
 * }
 *
 * Respuesta (201):
 * {
 *   "subscription_id": "uuid",
 *   "service_type": "analytics",
 *   "status": "pending"
 * }
 *
 * Errores:
 * - 400: Body inválido
 * - 401: Sin JWT válido
 * - 500: Error al crear suscripción
 */
router.post(
  '/data-subscription',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    try {
      CreateDataSubscriptionRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Crear suscripción de datos
    const subscription = await createDataAnalyticsSubscription({
      customer_id: userId,
      organization_id: req.body.organization_id,
      service_type: req.body.service_type,
      subscription_start: req.body.subscription_start,
      subscription_end: req.body.subscription_end,
    });

    // Vincular a suscripción unificada
    await hookDataSubscriptionCreated(userId, subscription.id, req.body.service_type);

    logger.info('[SubscriptionsRouter] Data subscription created', {
      userId,
      subscriptionId: subscription.id,
      serviceType: req.body.service_type,
    });

    res.status(201).json({
      subscription_id: subscription.id,
      service_type: subscription.service_type,
      status: subscription.status,
      created_at: subscription.created_at,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 7: POST /api/v1/subscriptions/consulting-project
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Crea un proyecto de consulting y lo vincula a la suscripción del usuario.
 *
 * Body requerido:
 * {
 *   "project_type": "implementation" | "optimization" | "esg" | "training",
 *   "agreed_fee_usd": 5000 (optional),
 *   "estimated_hours": 40 (optional),
 *   "start_date": "2026-10-01" (optional),
 *   "end_date": "2026-11-01" (optional),
 *   "notes": "string" (optional),
 *   "organization_id": "uuid" (optional)
 * }
 *
 * Respuesta (201):
 * {
 *   "project_id": "uuid",
 *   "project_type": "implementation",
 *   "status": "pending"
 * }
 *
 * Errores:
 * - 400: Body inválido
 * - 401: Sin JWT válido
 * - 500: Error al crear proyecto
 */
router.post(
  '/consulting-project',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    try {
      CreateConsultingProjectRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Crear proyecto consulting
    const project = await createConsultingProject({
      customer_id: userId,
      organization_id: req.body.organization_id,
      project_type: req.body.project_type,
      agreed_fee_usd: req.body.agreed_fee_usd,
      estimated_hours: req.body.estimated_hours,
      start_date: req.body.start_date,
      end_date: req.body.end_date,
      notes: req.body.notes,
    });

    // Vincular a suscripción unificada
    await hookConsultingProjectCreated(userId, project.id, req.body.project_type);

    logger.info('[SubscriptionsRouter] Consulting project created', {
      userId,
      projectId: project.id,
      projectType: req.body.project_type,
    });

    res.status(201).json({
      project_id: project.id,
      project_type: project.project_type,
      status: project.status,
      created_at: project.created_at,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 8: POST /api/v1/subscriptions/calculate-bill
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula la factura unificada para la suscripción del usuario en un periodo.
 *
 * Body requerido:
 * {
 *   "period_start": "2026-10-01",
 *   "period_end": "2026-10-31"
 * }
 *
 * Respuesta (200):
 * {
 *   "subscription_id": "uuid",
 *   "billing_model": "performance",
 *   "period_start": "2026-10-01",
 *   "period_end": "2026-10-31",
 *   "base_amount_usd": 300,
 *   "performance_amount_usd": 150,
 *   "total_amount_usd": 450,
 *   "client_savings_usd": 1000,
 *   "roi_pct": 122.22,
 *   "calculated_at": "2026-10-31T23:59:59Z"
 * }
 *
 * Errores:
 * - 400: Body inválido
 * - 401: Sin JWT válido
 * - 404: Usuario no tiene suscripción
 * - 500: Error al calcular factura
 */
router.post(
  '/calculate-bill',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Validar body
    try {
      CalculateBillRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestError('Invalid request body', 'VALIDATION_ERROR', {
          issues: err.issues,
        });
      }
      throw err;
    }

    // Obtener suscripción unificada del usuario
    const subscription = await getUnifiedSubscriptionByUser(userId);

    if (!subscription) {
      throw new NotFoundError('User has no active subscription', 'SUBSCRIPTION_NOT_FOUND');
    }

    // Calcular factura unificada
    const bill = await calculateUnifiedBill(
      subscription.id,
      req.body.period_start,
      req.body.period_end
    );

    logger.info('[SubscriptionsRouter] Bill calculated', {
      userId,
      subscriptionId: subscription.id,
      billingModel: bill.billing_model,
      totalAmount: bill.total_amount_usd,
    });

    res.status(200).json(bill);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 9: GET /api/v1/subscriptions/unified-status
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retorna el estado unificado de la suscripción del usuario (incluyendo multi-model billing).
 *
 * Respuesta (200):
 * {
 *   "subscription_id": "uuid",
 *   "billing_model": "performance",
 *   "plan_type": "enterprise",
 *   "status": "active",
 *   "performance_contract_id": "uuid" (if applicable),
 *   "esg_certification_id": "uuid" (if applicable),
 *   "data_subscription_id": "uuid" (if applicable),
 *   "consulting_project_id": "uuid" (if applicable),
 *   "current_period_ends_at": "2026-11-01T00:00:00Z"
 * }
 *
 * Errores:
 * - 401: Sin JWT válido
 * - 404: Usuario no tiene suscripción
 */
router.get(
  '/unified-status',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;

    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    // Obtener suscripción unificada
    const subscription = await getUnifiedSubscriptionByUser(userId);

    if (!subscription) {
      throw new NotFoundError('User has no active subscription', 'SUBSCRIPTION_NOT_FOUND');
    }

    logger.info('[SubscriptionsRouter] Unified status retrieved', {
      userId,
      subscriptionId: subscription.id,
      billingModel: subscription.billing_model,
    });

    res.status(200).json(subscription);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export default router;
