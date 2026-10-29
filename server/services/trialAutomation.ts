/**
 * Trial Automation Service
 *
 * Maneja:
 * - Detección de trials por expirar (3 días antes)
 * - Envío de emails de recordatorio
 * - Procesamiento de trial expiration
 * - Auto-charge con payment method guardado
 * - Fallback a payment page si no hay método
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { FAMILY_PRICING } from '../config/pricing.js';
import {
  getTrialExpiringEmailTemplate,
  getTrialExpiredEmailTemplate,
  sendEmail,
} from './emailService.js';

const TRIAL_DAYS = FAMILY_PRICING.premium.trialDays;
const TRIAL_WARNING_DAYS = 3; // Enviar email 3 días antes

interface TrialSubscription {
  id: string;
  user_id: string;
  plan_type: string;
  status: string;
  trial_ends_at: string;
  user_email?: string;
  user_name?: string;
  external_reference?: string;
  payment_provider?: string;
}

/**
 * Obtiene todas las suscripciones en trial que expiran en los próximos X días
 */
export async function getTrialsExpiringSoon(
  days: number = TRIAL_WARNING_DAYS
): Promise<TrialSubscription[]> {
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + days);

  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select(
      `
      id,
      user_id,
      plan_type,
      status,
      trial_ends_at,
      external_reference,
      payment_provider,
      profiles(email, full_name)
    `
    )
    .eq('status', 'trial')
    .lte('trial_ends_at', expiryDate.toISOString())
    .gt('trial_ends_at', new Date().toISOString());

  if (error) {
    logger.error('[TrialAutomation] Error fetching expiring trials:', error);
    throw error;
  }

  return (data || []).map((sub: any) => ({
    id: sub.id,
    user_id: sub.user_id,
    plan_type: sub.plan_type,
    status: sub.status,
    trial_ends_at: sub.trial_ends_at,
    user_email: sub.profiles?.email,
    user_name: sub.profiles?.full_name || sub.profiles?.email?.split('@')[0],
    external_reference: sub.external_reference,
    payment_provider: sub.payment_provider,
  }));
}

/**
 * Obtiene todas las suscripciones en trial que ya expiraron
 */
export async function getExpiredTrials(): Promise<TrialSubscription[]> {
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select(
      `
      id,
      user_id,
      plan_type,
      status,
      trial_ends_at,
      external_reference,
      payment_provider,
      profiles(email, full_name)
    `
    )
    .eq('status', 'trial')
    .lt('trial_ends_at', new Date().toISOString());

  if (error) {
    logger.error('[TrialAutomation] Error fetching expired trials:', error);
    throw error;
  }

  return (data || []).map((sub: any) => ({
    id: sub.id,
    user_id: sub.user_id,
    plan_type: sub.plan_type,
    status: sub.status,
    trial_ends_at: sub.trial_ends_at,
    user_email: sub.profiles?.email,
    user_name: sub.profiles?.full_name || sub.profiles?.email?.split('@')[0],
    external_reference: sub.external_reference,
    payment_provider: sub.payment_provider,
  }));
}

/**
 * Envía email de advertencia de trial por expirar
 */
export async function sendTrialExpiringWarning(trial: TrialSubscription): Promise<boolean> {
  if (!trial.user_email) {
    logger.warn('[TrialAutomation] No email for trial', { trial_id: trial.id });
    return false;
  }

  const daysLeft = Math.ceil(
    (new Date(trial.trial_ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );

  const template = getTrialExpiringEmailTemplate(trial.user_name || 'Usuario', daysLeft);
  template.to = trial.user_email;

  const sent = await sendEmail(template);

  if (sent) {
    logger.info('[TrialAutomation] Trial expiring warning sent:', {
      subscriptionId: trial.id,
      email: trial.user_email,
      daysLeft,
    });
  }

  return sent;
}

/**
 * Procesa trial expirado:
 * - Intenta auto-charge si hay payment method guardado
 * - Si no, convierte a free plan y envía email de trial expired con link de checkout
 */
export async function processExpiredTrial(trial: TrialSubscription): Promise<{
  autoCharged: boolean;
  convertedToFree: boolean;
  emailSent: boolean;
  checkoutLink?: string;
}> {
  let autoCharged = false;
  let convertedToFree = false;
  let emailSent = false;
  let checkoutLink: string | undefined;

  try {
    // Intentar auto-charge si hay payment method guardado
    if (trial.payment_provider === 'mercadopago' && trial.external_reference) {
      const chargeResult = await attemptAutoCharge(trial);
      autoCharged = chargeResult.success;

      if (autoCharged) {
        logger.info('[TrialAutomation] Auto-charge successful:', {
          subscriptionId: trial.id,
          externalReference: trial.external_reference,
        });
        return { autoCharged: true, convertedToFree: false, emailSent: false };
      }
    }

    // Si auto-charge falló o no hay payment method, convertir a free plan
    const { error: updateError } = await supabaseAdmin
      .from('subscriptions')
      .update({
        status: 'expired',
        plan_type: 'free',
        max_devices: FAMILY_PRICING.free.maxDevices,
        current_period_ends_at: null,
        cancelled_at: new Date().toISOString(),
      })
      .eq('id', trial.id);

    if (updateError) {
      logger.error('[TrialAutomation] Error converting trial to free:', updateError);
      throw updateError;
    }

    convertedToFree = true;
    logger.info('[TrialAutomation] Trial converted to free:', {
      subscriptionId: trial.id,
      userId: trial.user_id,
    });

    // Generar link de checkout para reactivación
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    checkoutLink = `${frontendUrl}/checkout?trial_expired=true&reason=renew&subscription_id=${trial.id}`;

    // Enviar email de trial expired con link de checkout
    if (trial.user_email) {
      const template = getTrialExpiredEmailTemplate(trial.user_name || 'Usuario', checkoutLink);
      template.to = trial.user_email;
      emailSent = await sendEmail(template);

      if (emailSent) {
        logger.info('[TrialAutomation] Trial expired email sent:', {
          subscriptionId: trial.id,
          email: trial.user_email,
          checkoutLink,
        });
      }
    }

    return { autoCharged, convertedToFree, emailSent, checkoutLink };
  } catch (error) {
    logger.error('[TrialAutomation] Error processing expired trial:', {
      subscriptionId: trial.id,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Intenta auto-charge usando Mercado Pago
 * TODO: Implementar lógica real de auto-charge usando card token guardado
 */
async function attemptAutoCharge(
  trial: TrialSubscription
): Promise<{ success: boolean; error?: string }> {
  // Placeholder: Implementar lógica real cuando tengamos card tokens guardados
  // Por ahora, retorna false para forzar conversión a free plan
  logger.warn('[TrialAutomation] Auto-charge not implemented yet, returning false');
  return { success: false, error: 'Auto-charge not implemented' };
}

/**
 * Job principal: procesa trials por expirar y expirados
 */
export async function runTrialAutomationJob(): Promise<{
  warningsSent: number;
  expiredProcessed: number;
  autoCharges: number;
  conversionsToFree: number;
  errors: number;
}> {
  const startTime = Date.now();
  let warningsSent = 0;
  let expiredProcessed = 0;
  let autoCharges = 0;
  let conversionsToFree = 0;
  let errors = 0;

  try {
    logger.info('[TrialAutomation] Starting trial automation job');

    // Procesar trials por expirar (enviar warnings)
    const expiringTrials = await getTrialsExpiringSoon(TRIAL_WARNING_DAYS);
    logger.info(`[TrialAutomation] Found ${expiringTrials.length} trials expiring soon`);

    for (const trial of expiringTrials) {
      try {
        const sent = await sendTrialExpiringWarning(trial);
        if (sent) warningsSent++;
      } catch (error) {
        logger.error('[TrialAutomation] Error sending warning:', {
          subscriptionId: trial.id,
          error: error instanceof Error ? error.message : String(error),
        });
        errors++;
      }
    }

    // Procesar trials expirados
    const expiredTrials = await getExpiredTrials();
    logger.info(`[TrialAutomation] Found ${expiredTrials.length} expired trials`);

    for (const trial of expiredTrials) {
      try {
        const result = await processExpiredTrial(trial);
        expiredProcessed++;
        if (result.autoCharged) autoCharges++;
        if (result.convertedToFree) conversionsToFree++;
      } catch (error) {
        logger.error('[TrialAutomation] Error processing expired trial:', {
          subscriptionId: trial.id,
          error: error instanceof Error ? error.message : String(error),
        });
        errors++;
      }
    }

    const duration = Date.now() - startTime;
    logger.info('[TrialAutomation] Job completed:', {
      duration,
      warningsSent,
      expiredProcessed,
      autoCharges,
      conversionsToFree,
      errors,
    });

    return {
      warningsSent,
      expiredProcessed,
      autoCharges,
      conversionsToFree,
      errors,
    };
  } catch (error) {
    logger.error('[TrialAutomation] Job failed:', {
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - startTime,
    });
    throw error;
  }
}

export default {
  getTrialsExpiringSoon,
  getExpiredTrials,
  sendTrialExpiringWarning,
  processExpiredTrial,
  runTrialAutomationJob,
};
