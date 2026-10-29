/**
 * ByeBut Subscription Service — Monetización de suscripciones familiares y corporativas
 *
 * Responsabilidades:
 *  - Cálculo determinista de prorrateo en cambios de ciclo de facturación
 *  - Verificación de límites de dispositivos por plan
 *  - Registro de eventos de ciclo de vida en `subscription_events` table
 *
 * Invariantes:
 *  - Prorrateo nunca negativo; net <= newCyclePrice (no doble cobro)
 *  - Límite de dispositivos consulta fuente canónica `devices_unified`
 *  - Todos los montos son números decimales >= 0 con máx. 2 decimales
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { FAMILY_PRICING, CORPORATE_TIERS, calculateMaxDevices } from '../config/pricing.js';
import { detectUpsellOpportunities } from './upsellService.js';
import { initializeDunningState, PaymentFailureEvent } from './dunningService.js';
import {
  calculatePerformanceBill,
  type BillResult as PerformanceBillResult,
} from './performanceBillingService.js';
import {
  calculateRevenueShare,
  calculateESGROI,
  type ESGCertification,
} from './esgCertificationService.js';
import { calculateAnalyticsBillTotal, type AnalyticsBillResult } from './dataAnalyticsService.js';
import { calculateCostByHours, type ConsultingProject } from './consultingService.js';
import { type RevenueStream, consolidateRevenueByStream } from './multiModelRevenueService.js';
import {
  PERFORMANCE_PRICING,
  ESG_PRICING,
  DATA_PRICING,
  CONSULTING_PRICING,
  type PricingModel,
} from '../config/pricingMultiModel.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const PlanTypeSchema = z.enum([
  'free',
  'family',
  'enterprise',
  'school',
  'performance',
  'esg',
  'data_analytics',
  'consulting',
]);
export type PlanType = z.infer<typeof PlanTypeSchema>;

export const PersistedPlanTypeSchema = z.enum([
  ...PlanTypeSchema.options,
  'family-9.99',
  'family-14.99',
]);

export const BillingCycleSchema = z.enum(['monthly', 'annual']);
export type BillingCycle = z.infer<typeof BillingCycleSchema>;

export const PersistedBillingCycleSchema = z.enum(['monthly', 'annual', 'one_time']);
export const PersistedSubscriptionStatusSchema = z.enum([
  'active',
  'pending',
  'pending_cancellation',
  'cancelled',
  'expired',
  'trial',
  'rejected',
  'past_due',
  'failed',
]);

// ═══════════════════════════════════════════════════════════════════════════════
// Multi-Model Billing Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const BillingModelSchema = z.enum([
  'freemium',
  'performance',
  'hybrid',
  'revenue_share',
  'data_analytics',
  'consulting',
]);
export type BillingModel = z.infer<typeof BillingModelSchema>;

export const UnifiedSubscriptionSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid().nullable(),
  organization_id: z.string().uuid().nullable(),
  billing_model: BillingModelSchema,
  plan_type: PersistedPlanTypeSchema,
  billing_cycle: PersistedBillingCycleSchema,
  status: PersistedSubscriptionStatusSchema,
  current_period_ends_at: z.string().datetime().nullable(),
  trial_ends_at: z.string().datetime().nullable(),
  performance_contract_id: z.string().uuid().nullable(),
  esg_certification_id: z.string().uuid().nullable(),
  data_subscription_id: z.string().uuid().nullable(),
  consulting_project_id: z.string().uuid().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type UnifiedSubscription = z.infer<typeof UnifiedSubscriptionSchema>;

export const SubscriptionBillResultSchema = z.object({
  subscription_id: z.string().uuid(),
  billing_model: BillingModelSchema,
  period_start: z.string().date(),
  period_end: z.string().date(),
  base_amount_usd: z.number().nonnegative(),
  performance_amount_usd: z.number().nonnegative(),
  total_amount_usd: z.number().nonnegative(),
  client_savings_usd: z.number().nonnegative(),
  roi_pct: z.number(),
  calculated_at: z.string().datetime(),
});

export type SubscriptionBillResult = z.infer<typeof SubscriptionBillResultSchema>;

export interface SubscriptionEvent {
  subscription_id: string;
  user_id: string;
  event_type:
    | 'created'
    | 'upgraded'
    | 'downgraded'
    | 'cancelled'
    | 'renewed'
    | 'trial_started'
    | 'trial_expiring'
    | 'reactivation';
  plan_from?: PlanType;
  plan_to?: PlanType;
  reason?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export const ProratingResultSchema = z.object({
  credit: z.number().nonnegative().finite(),
  charge: z.number().nonnegative().finite(),
  net: z.number().nonnegative().finite(),
});

export type ProratingResult = z.infer<typeof ProratingResultSchema>;

export interface DeviceLimitCheckResult {
  allowed: boolean;
  currentCount: number;
  maxAllowed: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Pure Functions — Prorrateo
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula el prorrateo al cambiar ciclo de facturación (mensual ↔ anual).
 *
 * Función pura — no tiene side effects.
 *
 * Invariantes (Property 1):
 *  - credit >= 0: nunca se debe al usuario un monto negativo
 *  - charge >= 0: nunca se cobra negativo
 *  - net >= 0: diferencia neta never negativa
 *  - net <= newCyclePrice: no hay doble cobro (net nunca supera la nueva factura)
 *
 * Ejemplo:
 *  Usuario en plan anual (99.99 USD) con 10 días restantes de período de 365 días.
 *  Quiere cambiar a plan mensual (9.99 USD).
 *
 *  credit = (99.99 / 365) * 10 = 2.74 USD (le debemos al usuario)
 *  charge = 9.99 USD (nueva factura)
 *  net = 9.99 - 2.74 = 7.25 USD (lo que le cobramos de diferencia)
 *
 * @param daysRemainingInPeriod Días que faltan en el período actual (>= 0)
 * @param currentCyclePrice Precio pagado del período actual en USD (>= 0)
 * @param newCyclePrice Precio del nuevo ciclo en USD (>= 0)
 * @param totalDaysInPeriod Días totales del período actual (> 0, normalmente 365 o 30)
 * @returns ProratingResult con credit, charge, net — todos números decimales >= 0
 * @throws Error si totalDaysInPeriod <= 0
 */
export function calculateProrating(
  daysRemainingInPeriod: number,
  currentCyclePrice: number,
  newCyclePrice: number,
  totalDaysInPeriod: number
): ProratingResult {
  // Validación de invariantes de entrada
  if (totalDaysInPeriod <= 0) {
    throw new Error('totalDaysInPeriod must be > 0');
  }

  // Normalizar inputs: si son negativos o NaN, default a 0
  const daysRemaining = Math.max(0, daysRemainingInPeriod);
  const currentPrice = Math.max(0, currentCyclePrice);
  const newPrice = Math.max(0, newCyclePrice);

  // Calcular crédito al usuario (tasa diaria × días restantes)
  const dailyRate = currentPrice / totalDaysInPeriod;
  const credit = dailyRate * daysRemaining;

  // Cargo de la nueva factura
  const charge = newPrice;

  // Neto a cobrar: diferencia entre la nueva factura y el crédito
  // Nunca puede ser negativo (si credit > charge, net = 0)
  const net = Math.max(0, charge - credit);

  // Redondear a 2 decimales (centavos)
  const result = ProratingResultSchema.parse({
    credit: parseFloat(credit.toFixed(2)),
    charge: parseFloat(charge.toFixed(2)),
    net: parseFloat(net.toFixed(2)),
  });

  // Verificar invariante: net <= newCyclePrice (no doble cobro)
  if (result.net > result.charge) {
    throw new Error(`net (${result.net}) must not exceed charge (${result.charge})`);
  }

  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Database Functions — Límite de Dispositivos
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Verifica si un usuario puede registrar un nuevo dispositivo según su plan.
 *
 * Consulta la fuente canónica `devices_unified` y compara contra los límites
 * configurados en `server/config/pricing.ts`.
 *
 * Invariantes (Property 2):
 *  - Para plan `free` con maxDevices=1: retorna allowed=false cuando currentCount >= 1
 *  - Para plan `premium` con maxDevices=20: retorna allowed=true cuando currentCount < 20
 *  - currentCount nunca negativo
 *  - maxAllowed nunca negativo
 *
 * Errores: Si la consulta falla, lanza excepción descriptiva (no silencia error).
 *
 * @param userId UUID del usuario (parent, vinculado en auth.users)
 * @param planType Tipo de plan ('free' | 'premium' | 'family' | 'enterprise' | 'school')
 * @returns {allowed, currentCount, maxAllowed} o error si consulta falla
 * @throws Error si la consulta a devices_unified falla o userId es inválido
 */
export async function checkDeviceLimit(
  userId: string,
  planType: PlanType
): Promise<DeviceLimitCheckResult> {
  // Validar input
  if (!userId || userId.trim() === '') {
    throw new Error('userId must be a non-empty string');
  }

  // Consultar cantidad de dispositivos activos para el usuario
  let count: number | null = null;
  try {
    const { count: queryCount, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (error) {
      logger.error('[SubscriptionService] Device count query failed', error, { userId });
      throw new Error(`Device count query failed: ${error.message}`);
    }

    count = queryCount ?? 0;
  } catch (err) {
    logger.error('[SubscriptionService] checkDeviceLimit exception', err, { userId });
    throw err;
  }

  // Obtener máximo permitido para el plan
  // Para nuevos billing models, usamos un valor alto por defecto
  const maxAllowed = ['performance', 'esg', 'data_analytics', 'consulting'].includes(planType)
    ? 1000
    : calculateMaxDevices(planType as 'free' | 'family' | 'enterprise' | 'school');

  const result: DeviceLimitCheckResult = {
    allowed: count < maxAllowed,
    currentCount: count,
    maxAllowed,
  };

  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Subscription Event Recording (DB operations) + Triggers
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Registra un evento de ciclo de vida de suscripción en la tabla `subscription_events`.
 *
 * Responsabilidades:
 *  1. Inserta el evento en `subscription_events` con validación RLS
 *  2. Dispara triggers de upsell cuando event_type = 'upgraded' o 'reactivation' Y llama a detectUpsellOpportunities
 *  3. Dispara dunning cuando event_type = 'cancelled' CON reason = 'payment_failed'
 *  4. Propaga errores explícitos si falla el INSERT
 *
 * Invariantes (Requirements 1.2, 1.4, 1.6):
 *  - El evento se guarda en DB antes de cualquier trigger (transaccionalidad manual)
 *  - Si un trigger falla, se loggea pero NO falla la inserción (best-effort)
 *  - El reason 'payment_failed' activa dunning, nunca upsell
 *
 * @param event Evento de suscripción (sin created_at, que se agrega aquí)
 * @throws Error si el INSERT en subscription_events falla
 * @see triggerUpsellIfNeeded
 * @see triggerDunningIfPaymentFailed
 */
export async function recordSubscriptionEvent(
  event: Omit<SubscriptionEvent, 'created_at'>
): Promise<void> {
  const payload = {
    ...event,
    created_at: new Date().toISOString(),
  };

  // Paso 1: Insertar el evento en subscription_events
  const { error } = await supabaseAdmin.from('subscription_events').insert(payload);

  if (error) {
    logger.error('[SubscriptionService] Failed to record subscription event', error, {
      userId: event.user_id,
      eventType: event.event_type,
    });
    throw new Error(`subscription_events insert failed: ${error.message}`);
  }

  logger.info('[SubscriptionService] Subscription event recorded', {
    userId: event.user_id,
    eventType: event.event_type,
  });

  // Paso 2: Disparar triggers según tipo de evento
  // TODO: Estos triggers se ejecutan en paralelo (no-blocking)
  // En caso de fallo, solo se loggea; no rompe la inserción

  if (event.event_type === 'upgraded' || event.event_type === 'reactivation') {
    triggerUpsellIfNeeded(event.user_id, event.subscription_id, event.event_type).catch((err) => {
      logger.warn('[SubscriptionService] Upsell trigger failed (non-blocking)', {
        userId: event.user_id,
        triggerId: 'device_limit_reached',
        error: String(err),
      });
    });
  }

  if (event.event_type === 'cancelled' && event.reason === 'payment_failed') {
    triggerDunningIfPaymentFailed(event.user_id, event.subscription_id, event.metadata).catch(
      (err) => {
        logger.warn('[SubscriptionService] Dunning trigger failed (non-blocking)', {
          userId: event.user_id,
          error: String(err),
        });
      }
    );
  }
}

/**
 * Dispara upsell opportunities cuando se detecta que el usuario puede beneficiarse de upgrades.
 *
 * Lógica (Requirements 1.4):
 *  - Cuando event_type = 'upgraded' o 'reactivation': evaluar si el usuario ha alcanzado límite de dispositivos
 *  - Si device_limit_reached: invocar detectUpsellOpportunities con trigger específico
 *  - El resultado se persiste en tabla de campaña (via upsellService)
 *
 * @param userId UUID del usuario
 * @param subscriptionId ID de la suscripción
 * @param eventType Tipo de evento que gatilló ('upgraded' | 'reactivation')
 * @throws Error si detectUpsellOpportunities falla (será atrapado en recordSubscriptionEvent)
 */
async function triggerUpsellIfNeeded(
  userId: string,
  subscriptionId: string,
  eventType: 'upgraded' | 'reactivation'
): Promise<void> {
  try {
    logger.debug('[SubscriptionService] Evaluating upsell opportunities', {
      userId,
      subscriptionId,
      eventType,
    });

    // Detectar oportunidades de upsell basadas en triggers
    // El servicio devolverá oportunidades relevantes según el perfil del usuario
    const opportunities = await detectUpsellOpportunities(userId);

    if (opportunities && opportunities.length > 0) {
      logger.info('[SubscriptionService] Upsell opportunities detected', {
        userId,
        opportunityCount: opportunities.length,
        firstCampaignId: opportunities[0]?.campaignId,
      });
    }
  } catch (err) {
    // No re-throw; este error se maneja en recordSubscriptionEvent
    throw err;
  }
}

/**
 * Dispara el proceso de dunning cuando un pago falla.
 *
 * Lógica (Requirements 1.6):
 *  - Cuando event_type = 'cancelled' Y reason = 'payment_failed': iniciar dunning state
 *  - Extraer información de pago de metadata para crear PaymentFailureEvent
 *  - Inicializar el proceso de reintentos automáticos
 *
 * @param userId UUID del usuario
 * @param subscriptionId ID de la suscripción
 * @param metadata Metadata del evento (contiene detalles del pago fallido)
 * @throws Error si initializeDunningState falla (será atrapado en recordSubscriptionEvent)
 */
async function triggerDunningIfPaymentFailed(
  userId: string,
  subscriptionId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    logger.warn('[SubscriptionService] Payment failure detected, initializing dunning', {
      userId,
      subscriptionId,
    });

    // Construir evento de pago fallido desde metadata
    // La metadata esperada contiene: paymentId, failureReason, paymentMethod, amount, currency, externalReference
    const paymentFailureEvent: PaymentFailureEvent = {
      subscriptionId,
      userId,
      paymentId: (metadata?.paymentId as string) || `payment_${subscriptionId}`,
      failureReason: (metadata?.failureReason as string) || 'Unknown',
      paymentMethod: (metadata?.paymentMethod as string) || 'unknown',
      amount: (metadata?.amount as number) || 0,
      currency: (metadata?.currency as string) || 'USD',
      externalReference: (metadata?.externalReference as string) || `ref_${subscriptionId}`,
    };

    // Inicializar el proceso de dunning (reintentos automáticos)
    const dunningState = await initializeDunningState(paymentFailureEvent);

    if (dunningState) {
      logger.info('[SubscriptionService] Dunning process initialized', {
        userId,
        subscriptionId,
        dunningStatus: dunningState.status,
        nextRetryDate: dunningState.nextRetryDate,
      });
    }
  } catch (err) {
    // No re-throw; este error se maneja en recordSubscriptionEvent
    throw err;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Multi-Model Billing Functions
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calcula factura unificada para cualquier billing model
 *
 * Responsabilidades:
 *  - Dispatch al service correspondiente según billing_model
 *  - Retorna resultado unificado con ROI del cliente
 *  - Mantiene backward compatibility con legacy subscriptions
 *
 * Invariantes:
 *  - Para legacy (freemium): usa lógica existente de prorrateo
 *  - Para performance: delega a performanceBillingService
 *  - Para ESG: delega a esgCertificationService
 *  - Para data: delega a dataAnalyticsService
 *  - Para consulting: delega a consultingService
 */
export async function calculateUnifiedBill(
  subscriptionId: string,
  periodStart: string,
  periodEnd: string
): Promise<SubscriptionBillResult> {
  // Obtener suscripción unificada
  const { data: subscription, error } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('id', subscriptionId)
    .single();

  if (error || !subscription) {
    logger.error('[SubscriptionService] Failed to get subscription for billing', error, {
      subscriptionId,
    });
    throw new Error(`Failed to get subscription: ${error?.message || 'Not found'}`);
  }

  const billingModel = subscription.billing_model || 'freemium';

  // Dispatch según billing model
  switch (billingModel) {
    case 'performance': {
      if (!subscription.performance_contract_id) {
        throw new Error('Performance contract ID required for performance billing');
      }

      const performanceBill = await calculatePerformanceBill({
        contract_id: subscription.performance_contract_id,
        period_start: periodStart,
        period_end: periodEnd,
        setup_fee_applied: false,
      });

      return SubscriptionBillResultSchema.parse({
        subscription_id: subscriptionId,
        billing_model: 'performance',
        period_start: periodStart,
        period_end: periodEnd,
        base_amount_usd: performanceBill.monthly_base,
        performance_amount_usd: performanceBill.performance_fee,
        total_amount_usd: performanceBill.total_bill,
        client_savings_usd: performanceBill.total_savings,
        roi_pct: performanceBill.client_roi_pct,
        calculated_at: performanceBill.calculated_at,
      });
    }

    case 'revenue_share': {
      if (!subscription.esg_certification_id) {
        throw new Error('ESG certification ID required for revenue share billing');
      }

      const certification = await supabaseAdmin
        .from('esg_certifications')
        .select('*')
        .eq('id', subscription.esg_certification_id)
        .single();

      if (!certification.data) {
        throw new Error('ESG certification not found');
      }

      const roi = calculateESGROI(
        certification.data.annual_savings_usd,
        certification.data.certification_fee_usd,
        certification.data.revenue_share_usd
      );

      return SubscriptionBillResultSchema.parse({
        subscription_id: subscriptionId,
        billing_model: 'revenue_share',
        period_start: periodStart,
        period_end: periodEnd,
        base_amount_usd: certification.data.certification_fee_usd,
        performance_amount_usd: certification.data.revenue_share_usd,
        total_amount_usd:
          certification.data.certification_fee_usd + certification.data.revenue_share_usd,
        client_savings_usd: certification.data.annual_savings_usd,
        roi_pct: roi,
        calculated_at: new Date().toISOString(),
      });
    }

    case 'data_analytics': {
      if (!subscription.data_subscription_id) {
        throw new Error('Data subscription ID required for data analytics billing');
      }

      const dataBill = await supabaseAdmin
        .from('data_analytics_subscriptions')
        .select('*')
        .eq('id', subscription.data_subscription_id)
        .single();

      if (!dataBill.data) {
        throw new Error('Data subscription not found');
      }

      const overageCalls = Math.max(
        0,
        dataBill.data.api_calls_used - dataBill.data.api_calls_included
      );
      const overageFee = overageCalls * dataBill.data.overage_per_call_usd;
      const totalBill = dataBill.data.monthly_fee_usd + overageFee;

      return SubscriptionBillResultSchema.parse({
        subscription_id: subscriptionId,
        billing_model: 'data_analytics',
        period_start: periodStart,
        period_end: periodEnd,
        base_amount_usd: dataBill.data.monthly_fee_usd,
        performance_amount_usd: overageFee,
        total_amount_usd: totalBill,
        client_savings_usd: 0, // Data analytics no tiene savings directos
        roi_pct: 0,
        calculated_at: new Date().toISOString(),
      });
    }

    case 'consulting': {
      if (!subscription.consulting_project_id) {
        throw new Error('Consulting project ID required for consulting billing');
      }

      const project = await supabaseAdmin
        .from('consulting_projects')
        .select('*')
        .eq('id', subscription.consulting_project_id)
        .single();

      if (!project.data) {
        throw new Error('Consulting project not found');
      }

      const cost = calculateCostByHours(project.data.hours_delivered, project.data.hourly_rate_usd);

      return SubscriptionBillResultSchema.parse({
        subscription_id: subscriptionId,
        billing_model: 'consulting',
        period_start: periodStart,
        period_end: periodEnd,
        base_amount_usd: cost,
        performance_amount_usd: 0,
        total_amount_usd: cost,
        client_savings_usd: 0, // Consulting no tiene savings directos
        roi_pct: 0,
        calculated_at: new Date().toISOString(),
      });
    }

    case 'freemium':
    default: {
      // Legacy: usar lógica existente de subscription
      // Placeholder - en implementación real integraría con billing ledger
      return SubscriptionBillResultSchema.parse({
        subscription_id: subscriptionId,
        billing_model: 'freemium',
        period_start: periodStart,
        period_end: periodEnd,
        base_amount_usd: 0,
        performance_amount_usd: 0,
        total_amount_usd: 0,
        client_savings_usd: 0,
        roi_pct: 0,
        calculated_at: new Date().toISOString(),
      });
    }
  }
}

/**
 * Hook para performance billing: dispara cuando se crea un performance contract
 *
 * Lógica:
 *  - Crea o actualiza suscripción unificada con billing_model = 'performance'
 *  - Vincula performance_contract_id
 *  - Registra evento de 'created' o 'upgraded'
 */
export async function hookPerformanceContractCreated(
  userId: string,
  contractId: string,
  segment: string
): Promise<void> {
  // Verificar si ya existe suscripción unificada
  const { data: existingSub } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (existingSub) {
    // Actualizar existente
    const { error } = await supabaseAdmin
      .from('subscriptions')
      .update({
        billing_model: 'performance',
        performance_contract_id: contractId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingSub.id);

    if (error) {
      logger.error('[SubscriptionService] Failed to update subscription for performance', error, {
        userId,
        contractId,
      });
      throw new Error(`Failed to update subscription: ${error.message}`);
    }

    // Registrar evento de upgrade
    await recordSubscriptionEvent({
      subscription_id: existingSub.id,
      user_id: userId,
      event_type: 'upgraded',
      plan_from: existingSub.plan_type,
      plan_to: 'performance',
      reason: 'performance_contract_created',
      metadata: { contractId, segment },
    });
  } else {
    // Crear nueva suscripción
    const { data: newSub, error } = await supabaseAdmin
      .from('subscriptions')
      .insert({
        user_id: userId,
        billing_model: 'performance',
        plan_type: 'enterprise', // Performance billing requiere enterprise
        billing_cycle: 'monthly',
        status: 'active',
        performance_contract_id: contractId,
        current_period_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !newSub) {
      logger.error('[SubscriptionService] Failed to create subscription for performance', error, {
        userId,
        contractId,
      });
      throw new Error(`Failed to create subscription: ${error?.message || 'Unknown error'}`);
    }

    // Registrar evento de creación
    await recordSubscriptionEvent({
      subscription_id: newSub.id,
      user_id: userId,
      event_type: 'created',
      plan_to: 'performance',
      reason: 'performance_contract_created',
      metadata: { contractId, segment },
    });
  }

  logger.info('[SubscriptionService] Performance contract hook executed', {
    userId,
    contractId,
    segment,
  });
}

/**
 * Hook para ESG certification: dispara cuando se crea una certificación
 *
 * Lógica:
 *  - Crea o actualiza suscripción unificada con billing_model = 'revenue_share'
 *  - Vincula esg_certification_id
 *  - Registra evento de 'created' o 'upgraded'
 */
export async function hookESGCertificationCreated(
  userId: string,
  certificationId: string,
  certificationType: string
): Promise<void> {
  const { data: existingSub } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (existingSub) {
    const { error } = await supabaseAdmin
      .from('subscriptions')
      .update({
        billing_model: 'revenue_share',
        esg_certification_id: certificationId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingSub.id);

    if (error) {
      logger.error('[SubscriptionService] Failed to update subscription for ESG', error, {
        userId,
        certificationId,
      });
      throw new Error(`Failed to update subscription: ${error.message}`);
    }

    await recordSubscriptionEvent({
      subscription_id: existingSub.id,
      user_id: userId,
      event_type: 'upgraded',
      plan_from: existingSub.plan_type,
      plan_to: 'esg',
      reason: 'esg_certification_created',
      metadata: { certificationId, certificationType },
    });
  } else {
    const { data: newSub, error } = await supabaseAdmin
      .from('subscriptions')
      .insert({
        user_id: userId,
        billing_model: 'revenue_share',
        plan_type: 'enterprise',
        billing_cycle: 'annual',
        status: 'active',
        esg_certification_id: certificationId,
        current_period_ends_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !newSub) {
      logger.error('[SubscriptionService] Failed to create subscription for ESG', error, {
        userId,
        certificationId,
      });
      throw new Error(`Failed to create subscription: ${error?.message || 'Unknown error'}`);
    }

    await recordSubscriptionEvent({
      subscription_id: newSub.id,
      user_id: userId,
      event_type: 'created',
      plan_to: 'esg',
      reason: 'esg_certification_created',
      metadata: { certificationId, certificationType },
    });
  }

  logger.info('[SubscriptionService] ESG certification hook executed', {
    userId,
    certificationId,
    certificationType,
  });
}

/**
 * Hook para data analytics subscription: dispara cuando se crea una suscripción de datos
 *
 * Lógica:
 *  - Crea o actualiza suscripción unificada con billing_model = 'data_analytics'
 *  - Vincula data_subscription_id
 *  - Registra evento de 'created' o 'upgraded'
 */
export async function hookDataSubscriptionCreated(
  userId: string,
  subscriptionId: string,
  serviceType: string
): Promise<void> {
  const { data: existingSub } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (existingSub) {
    const { error } = await supabaseAdmin
      .from('subscriptions')
      .update({
        billing_model: 'data_analytics',
        data_subscription_id: subscriptionId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingSub.id);

    if (error) {
      logger.error('[SubscriptionService] Failed to update subscription for data', error, {
        userId,
        subscriptionId,
      });
      throw new Error(`Failed to update subscription: ${error.message}`);
    }

    await recordSubscriptionEvent({
      subscription_id: existingSub.id,
      user_id: userId,
      event_type: 'upgraded',
      plan_from: existingSub.plan_type,
      plan_to: 'data_analytics',
      reason: 'data_subscription_created',
      metadata: { subscriptionId, serviceType },
    });
  } else {
    const { data: newSub, error } = await supabaseAdmin
      .from('subscriptions')
      .insert({
        user_id: userId,
        billing_model: 'data_analytics',
        plan_type: 'enterprise',
        billing_cycle: 'monthly',
        status: 'active',
        data_subscription_id: subscriptionId,
        current_period_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !newSub) {
      logger.error('[SubscriptionService] Failed to create subscription for data', error, {
        userId,
        subscriptionId,
      });
      throw new Error(`Failed to create subscription: ${error?.message || 'Unknown error'}`);
    }

    await recordSubscriptionEvent({
      subscription_id: newSub.id,
      user_id: userId,
      event_type: 'created',
      plan_to: 'data_analytics',
      reason: 'data_subscription_created',
      metadata: { subscriptionId, serviceType },
    });
  }

  logger.info('[SubscriptionService] Data subscription hook executed', {
    userId,
    subscriptionId,
    serviceType,
  });
}

/**
 * Hook para consulting project: dispara cuando se crea un proyecto de consulting
 *
 * Lógica:
 *  - Crea o actualiza suscripción unificada con billing_model = 'consulting'
 *  - Vincula consulting_project_id
 *  - Registra evento de 'created' o 'upgraded'
 */
export async function hookConsultingProjectCreated(
  userId: string,
  projectId: string,
  projectType: string
): Promise<void> {
  const { data: existingSub } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (existingSub) {
    const { error } = await supabaseAdmin
      .from('subscriptions')
      .update({
        billing_model: 'consulting',
        consulting_project_id: projectId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingSub.id);

    if (error) {
      logger.error('[SubscriptionService] Failed to update subscription for consulting', error, {
        userId,
        projectId,
      });
      throw new Error(`Failed to update subscription: ${error.message}`);
    }

    await recordSubscriptionEvent({
      subscription_id: existingSub.id,
      user_id: userId,
      event_type: 'upgraded',
      plan_from: existingSub.plan_type,
      plan_to: 'consulting',
      reason: 'consulting_project_created',
      metadata: { projectId, projectType },
    });
  } else {
    const { data: newSub, error } = await supabaseAdmin
      .from('subscriptions')
      .insert({
        user_id: userId,
        billing_model: 'consulting',
        plan_type: 'enterprise',
        billing_cycle: 'one_time',
        status: 'active',
        consulting_project_id: projectId,
        current_period_ends_at: null, // Consulting es one-time
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error || !newSub) {
      logger.error('[SubscriptionService] Failed to create subscription for consulting', error, {
        userId,
        projectId,
      });
      throw new Error(`Failed to create subscription: ${error?.message || 'Unknown error'}`);
    }

    await recordSubscriptionEvent({
      subscription_id: newSub.id,
      user_id: userId,
      event_type: 'created',
      plan_to: 'consulting',
      reason: 'consulting_project_created',
      metadata: { projectId, projectType },
    });
  }

  logger.info('[SubscriptionService] Consulting project hook executed', {
    userId,
    projectId,
    projectType,
  });
}

/**
 * Obtiene suscripción unificada por ID
 */
export async function getUnifiedSubscription(subscriptionId: string): Promise<UnifiedSubscription> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('id', subscriptionId)
    .single();

  if (error || !data) {
    logger.error('[SubscriptionService] Failed to get unified subscription', error, {
      subscriptionId,
    });
    throw new Error(`Failed to get subscription: ${error?.message || 'Not found'}`);
  }

  return UnifiedSubscriptionSchema.parse(data);
}

/**
 * Obtiene suscripción unificada por usuario
 */
export async function getUnifiedSubscriptionByUser(
  userId: string
): Promise<UnifiedSubscription | null> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      // No rows returned
      return null;
    }
    logger.error('[SubscriptionService] Failed to get unified subscription by user', error, {
      userId,
    });
    throw new Error(`Failed to get subscription: ${error.message}`);
  }

  return data ? UnifiedSubscriptionSchema.parse(data) : null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports para testing
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateProrating,
  checkDeviceLimit,
  recordSubscriptionEvent,
  triggerUpsellIfNeeded,
  triggerDunningIfPaymentFailed,
  calculateUnifiedBill,
  hookPerformanceContractCreated,
  hookESGCertificationCreated,
  hookDataSubscriptionCreated,
  hookConsultingProjectCreated,
  getUnifiedSubscription,
  getUnifiedSubscriptionByUser,
};
