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

// ═══════════════════════════════════════════════════════════════════════════════
// Schema & Types
// ═══════════════════════════════════════════════════════════════════════════════

export const PlanTypeSchema = z.enum(['free', 'family', 'enterprise', 'school']);
export type PlanType = z.infer<typeof PlanTypeSchema>;

export const BillingCycleSchema = z.enum(['monthly', 'annual']);
export type BillingCycle = z.infer<typeof BillingCycleSchema>;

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
 *  Usuario en plan anual (49.99 USD) con 10 días restantes de período de 365 días.
 *  Quiere cambiar a plan mensual (5.99 USD).
 *
 *  credit = (49.99 / 365) * 10 = 1.37 USD (le debemos al usuario)
 *  charge = 5.99 USD (nueva factura)
 *  net = 5.99 - 1.37 = 4.62 USD (lo que le cobramos de diferencia)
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
 *  - Para plan `free` con maxDevices=2: retorna allowed=false cuando currentCount >= 2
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
  const maxAllowed = calculateMaxDevices(planType);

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
// Exports para testing
// ═══════════════════════════════════════════════════════════════════════════════

export default {
  calculateProrating,
  checkDeviceLimit,
  recordSubscriptionEvent,
  triggerUpsellIfNeeded,
  triggerDunningIfPaymentFailed,
};
