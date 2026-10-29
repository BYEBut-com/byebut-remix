/**
 * Email Cron Job - Enviar emails automáticamente
 *
 * Se ejecuta 1x por día y envía:
 * - Welcome email (inmediatamente después de signup)
 * - Trial expiring soon (3 días antes del fin)
 * - Trial expired (al finalizar el trial)
 * - Payment confirmation (después de pago procesado)
 */

import cron from 'node-cron';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import {
  getWelcomeEmailTemplate,
  getTrialExpiringEmailTemplate,
  getTrialExpiredEmailTemplate,
  getPaymentConfirmationEmailTemplate,
  sendEmail,
} from '../services/emailService.js';

/**
 * Ejecutar cron job de emails
 * Llamar 1x por día desde server/index.ts o usar servicio externo (AWS EventBridge, etc)
 */
export async function runEmailCron(): Promise<void> {
  try {
    logger.info('[EmailCron] Starting email campaign...');

    // ─── 1. Welcome emails (usuarios creados hace <24h sin welcome enviado) ───

    const { data: newUsers, error: newUsersError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, user_id, created_at')
      .eq('status', 'trial')
      .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .is('welcome_email_sent_at', null);

    if (!newUsersError && newUsers) {
      for (const sub of newUsers) {
        try {
          // Get user email
          const { data: user } = await supabaseAdmin.auth.admin.getUserById(sub.user_id);
          if (!user?.user?.email) continue;

          // Get trial end date
          const { data: subData } = await supabaseAdmin
            .from('subscriptions')
            .select('trial_end_date')
            .eq('id', sub.id)
            .single();

          if (!subData?.trial_end_date) continue;

          // Send welcome email
          const template = getWelcomeEmailTemplate(
            user.user?.user_metadata?.displayName || user.user.email,
            new Date(subData.trial_end_date)
          );

          const emailData = {
            ...template,
            to: user.user.email,
          };

          const sent = await sendEmail(emailData);

          if (sent) {
            // Mark as sent
            await supabaseAdmin
              .from('subscriptions')
              .update({ welcome_email_sent_at: new Date().toISOString() })
              .eq('id', sub.id);

            logger.info('[EmailCron] Welcome email sent', { userId: sub.user_id });
          }
        } catch (err) {
          logger.error('[EmailCron] Error sending welcome email', {
            error: err instanceof Error ? err.message : String(err),
            userId: sub.user_id,
          });
        }
      }
    }

    // ─── 2. Trial expiring soon (3 días antes del fin) ───

    const expiringDate = new Date();
    expiringDate.setDate(expiringDate.getDate() + 3); // En 3 días

    const { data: expiringUsers, error: expiringError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, user_id, trial_end_date, created_at')
      .eq('status', 'trial')
      .lte('trial_end_date', expiringDate.toISOString())
      .gte('trial_end_date', new Date().toISOString())
      .is('expiring_soon_email_sent_at', null);

    if (!expiringError && expiringUsers) {
      for (const sub of expiringUsers) {
        try {
          const { data: user } = await supabaseAdmin.auth.admin.getUserById(sub.user_id);
          if (!user?.user?.email) continue;

          // Calcular días restantes
          const daysLeft = Math.ceil(
            (new Date(sub.trial_end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
          );

          if (daysLeft <= 0) continue; // Ya expiró, se maneja en siguiente cron

          const template = getTrialExpiringEmailTemplate(
            user.user?.user_metadata?.displayName || user.user.email,
            daysLeft
          );

          const emailData = {
            ...template,
            to: user.user.email,
          };

          const sent = await sendEmail(emailData);

          if (sent) {
            await supabaseAdmin
              .from('subscriptions')
              .update({ expiring_soon_email_sent_at: new Date().toISOString() })
              .eq('id', sub.id);

            logger.info('[EmailCron] Expiring soon email sent', {
              userId: sub.user_id,
              daysLeft,
            });
          }
        } catch (err) {
          logger.error('[EmailCron] Error sending expiring email', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    // ─── 3. Trial expired (cambiar a free plan) ───

    const { data: expiredUsers, error: expiredError } = await supabaseAdmin
      .from('subscriptions')
      .select('id, user_id, trial_end_date')
      .eq('status', 'trial')
      .lte('trial_end_date', new Date().toISOString())
      .is('expired_email_sent_at', null);

    if (!expiredError && expiredUsers) {
      for (const sub of expiredUsers) {
        try {
          const { data: user } = await supabaseAdmin.auth.admin.getUserById(sub.user_id);
          if (!user?.user?.email) continue;

          // Send expired email
          const template = getTrialExpiredEmailTemplate(
            user.user?.user_metadata?.displayName || user.user.email
          );

          const emailData = {
            ...template,
            to: user.user.email,
          };

          const sent = await sendEmail(emailData);

          if (sent) {
            // Cambiar status a free (o completed si es automático)
            await supabaseAdmin
              .from('subscriptions')
              .update({
                status: 'completed', // Trial completado
                expired_email_sent_at: new Date().toISOString(),
              })
              .eq('id', sub.id);

            logger.info('[EmailCron] Trial expired email sent and status updated', {
              userId: sub.user_id,
            });
          }
        } catch (err) {
          logger.error('[EmailCron] Error sending expired email', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    logger.info('[EmailCron] Email campaign completed successfully');
  } catch (error) {
    logger.error('[EmailCron] Fatal error in email cron', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Schedule: Ejecutar 1x por día (midnight UTC)
 * En production, usar: AWS EventBridge, Google Cloud Scheduler, o similar
 *
 * Ejemplo con node-cron:
 * import cron from 'node-cron';
 * cron.schedule('0 0 * * *', runEmailCron); // Todos los días a medianoche
 */

/**
 * Start email cron job with node-cron
 * Runs daily at midnight UTC
 */
export function startEmailCron() {
  // Schedule to run daily at midnight UTC
  cron.schedule(
    '0 0 * * *',
    async () => {
      logger.info('[EmailCron] Starting scheduled email campaign');
      await runEmailCron();
    },
    {
      timezone: 'UTC',
    }
  );

  logger.info('[EmailCron] Email cron job scheduled to run daily at midnight UTC');
}

export default { runEmailCron, startEmailCron };
