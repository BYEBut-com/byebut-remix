/**
 * Email Service - Supabase Auth Email + Custom Templates
 *
 * Maneja:
 * - Welcome email (after signup)
 * - Trial expiring soon (día 25)
 * - Trial expired (día 30)
 * - Payment confirmation
 */

import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { FAMILY_PRICING } from '../config/pricing.js';

const FAMILY_TRIAL_DAYS = FAMILY_PRICING.premium.trialDays;

const ALERT_EMAIL_TO = process.env.ALERT_EMAIL_TO?.split(',') || [];

interface EmailData {
  to: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
}

/**
 * Enviar email usando Supabase Auth
 * Nota: Requiere SMTP configurado en Supabase Dashboard
 */
export async function sendEmail(data: EmailData): Promise<boolean> {
  try {
    // Supabase Auth maneja SMTP automáticamente si está configurado
    // Usamos edge function para custom emails o integramos directamente con provider

    logger.info('[EmailService] Sending email', {
      to: data.to,
      subject: data.subject,
    });

    // TODO: Integrar con Supabase Auth email o provider externo (SendGrid, etc)
    // Por ahora, log solamente

    return true;
  } catch (error) {
    logger.error('[EmailService] Error sending email', {
      error: error instanceof Error ? error.message : String(error),
      to: data.to,
    });
    return false;
  }
}

/**
 * Template: Welcome email
 */
export function getWelcomeEmailTemplate(userName: string, trialEndDate: Date): EmailData {
  const formattedDate = trialEndDate.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    to: '', // Set by caller
    subject: `¡Bienvenido a ByeBut! Tu trial de ${FAMILY_TRIAL_DAYS} días comienza ahora`,
    htmlContent: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #059669; font-size: 24px; margin-bottom: 20px;">
          ¡Hola ${userName}! 👋
        </h1>
        
        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Tu trial premium de <strong>${FAMILY_TRIAL_DAYS} días</strong> está activo. Acceso completo a todas las funciones.
        </p>

        <div style="background: #f0fdf4; border-left: 4px solid #059669; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="color: #047857; font-weight: bold; margin: 0;">
            ⏰ Tu trial expira el: <strong>${formattedDate}</strong>
          </p>
        </div>

        <h2 style="color: #333; font-size: 18px; margin: 30px 0 15px;">
          Acceso al dashboard
        </h2>
        <p style="margin: 10px 0;">
          <a href="https://www.byebut.com/dashboard" style="background: #059669; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Ir al Dashboard →
          </a>
        </p>

        <h2 style="color: #333; font-size: 18px; margin: 30px 0 15px;">
          ¿Necesitas ayuda?
        </h2>
        <p style="color: #666; font-size: 14px; line-height: 1.6;">
          • Email: support@byebut.com<br/>
          • Chat: disponible en el dashboard<br/>
          • Documentos: https://help.byebut.com
        </p>

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">
          © 2026 ByeBut. Todos los derechos reservados.<br/>
          <a href="https://byebut.com/privacy" style="color: #059669; text-decoration: none;">Privacidad</a> • 
          <a href="https://byebut.com/terms" style="color: #059669; text-decoration: none;">Términos</a>
        </p>
      </div>
    `,
    textContent: `
¡Hola ${userName}!

Tu trial premium de ${FAMILY_TRIAL_DAYS} días está activo.

Tu trial expira el: ${formattedDate}

Accede a tu dashboard: https://www.byebut.com/dashboard

¿Necesitas ayuda?
Email: support@byebut.com

© 2026 ByeBut
    `,
  };
}

/**
 * Template: Trial expiring soon
 */
export function getTrialExpiringEmailTemplate(userName: string, daysLeft: number): EmailData {
  return {
    to: '', // Set by caller
    subject: `⏰ Tu trial vence en ${daysLeft} días - Elige tu plan antes de que expire`,
    htmlContent: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #d97706; font-size: 24px; margin-bottom: 20px;">
          ⏰ Tu trial vence pronto
        </h1>
        
        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Hola ${userName},
        </p>

        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Tu trial premium vence en <strong>${daysLeft} días</strong>. 
          Si quieres seguir disfrutando de ByeBut sin interrupciones, elige tu plan ahora.
        </p>

        <div style="background: #fffbeb; border-left: 4px solid #d97706; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="color: #92400e; margin: 0;">
            <strong>Upgrade a Premium</strong><br/>
            Plans desde $9.99/mes. Todos incluyen garantía de devolución en 30 días.
          </p>
        </div>

        <p style="margin: 20px 0;">
          <a href="https://www.byebut.com/dashboard" style="background: #d97706; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Ver mis opciones de pago →
          </a>
        </p>

        <p style="color: #666; font-size: 14px; line-height: 1.6; margin-top: 30px;">
          Si no haces nada, tu cuenta se convertirá a Plan Gratis (1 dispositivo, funciones básicas).
        </p>

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">
          © 2026 ByeBut
        </p>
      </div>
    `,
    textContent: `
Tu trial vence en ${daysLeft} días

Hola ${userName},

Tu trial premium vence en ${daysLeft} días. Si quieres seguir usando ByeBut, elige tu plan ahora.

Plans desde $9.99/mes: https://www.byebut.com/dashboard

Si no haces nada, tu cuenta pasará a Plan Gratis (1 dispositivo).
    `,
  };
}

/**
 * Template: Trial expired
 */
export function getTrialExpiredEmailTemplate(userName: string, checkoutLink?: string): EmailData {
  const ctaLink = checkoutLink || 'https://www.byebut.com/dashboard';

  return {
    to: '', // Set by caller
    subject: 'Tu trial ByeBut ha expirado - Cambia a Premium ahora',
    htmlContent: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #dc2626; font-size: 24px; margin-bottom: 20px;">
          Tu trial ha expirado
        </h1>
        
        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Hola ${userName},
        </p>

        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Tu trial premium de ${FAMILY_TRIAL_DAYS} días ya expiró. Tu cuenta está ahora en <strong>Plan Gratis</strong> 
          (1 dispositivo, funciones básicas).
        </p>

        <div style="background: #fee2e2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="color: #7f1d1d; margin: 0;">
            <strong>¿Te gustaría volver a Premium?</strong><br/>
            Acceso completo a todas las funciones. Cancela cuando quieras.
          </p>
        </div>

        <p style="margin: 20px 0;">
          <a href="${ctaLink}" style="background: #059669; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Suscribirse a Premium →
          </a>
        </p>

        <p style="color: #666; font-size: 14px; line-height: 1.6; margin-top: 30px;">
          Tu acceso a Premium está suspendido. Puedes seguir usando el plan gratis con funciones limitadas.
        </p>

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">
          © 2026 ByeBut | <a href="https://byebut.com" style="color: #059669;">byebut.com</a>
        </p>
      </div>
    `,
    textContent: `
Tu trial ha expirado

Hola ${userName},

Tu trial de ${FAMILY_TRIAL_DAYS} días expiró. Tu cuenta está en Plan Gratis (1 dispositivo).

Volver a Premium: ${ctaLink}

Planes desde $9.99/mes, cancela cuando quieras.
    `,
  };
}

/**
 * Template: Payment confirmation
 */
export function getPaymentConfirmationEmailTemplate(
  userName: string,
  planName: string,
  amount: number,
  renewalDate: Date
): EmailData {
  const formattedDate = renewalDate.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    to: '', // Set by caller
    subject: '✅ Tu pago ha sido confirmado - Bienvenido a Premium',
    htmlContent: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #059669; font-size: 24px; margin-bottom: 20px;">
          ✅ ¡Pago confirmado!
        </h1>
        
        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Hola ${userName},
        </p>

        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Tu pago ha sido procesado exitosamente. Tu suscripción a <strong>${planName}</strong> ya está activa.
        </p>

        <div style="background: #f0fdf4; border-left: 4px solid #059669; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="color: #047857; margin: 5px 0;">
            <strong>Monto:</strong> $${amount.toFixed(2)} USD
          </p>
          <p style="color: #047857; margin: 5px 0;">
            <strong>Próxima renovación:</strong> ${formattedDate}
          </p>
          <p style="color: #047857; margin: 5px 0;">
            <strong>Cancelación:</strong> En cualquier momento desde el dashboard
          </p>
        </div>

        <p style="margin: 20px 0;">
          <a href="https://www.byebut.com/dashboard" style="background: #059669; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Ir al Dashboard →
          </a>
        </p>

        <h2 style="color: #333; font-size: 18px; margin: 30px 0 15px;">
          ¿Preguntas sobre tu suscripción?
        </h2>
        <p style="color: #666; font-size: 14px; line-height: 1.6;">
          • Cancela en cualquier momento: Dashboard → Configuración → Suscripción<br/>
          • Problema de pago: support@byebut.com<br/>
          • Garantía: 30 días de devolución de dinero
        </p>

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">
          © 2026 ByeBut. Gracias por tu confianza.
        </p>
      </div>
    `,
    textContent: `
✅ Pago confirmado

Hola ${userName},

Tu pago ha sido procesado. Tu suscripción ${planName} está activa.

Monto: $${amount.toFixed(2)} USD
Próxima renovación: ${formattedDate}

Gestiona tu suscripción: https://www.byebut.com/dashboard

© 2026 ByeBut
    `,
  };
}

/**
 * Template: Deletion notification
 */
export function getDeletionNotificationEmailTemplate(
  userName: string,
  gracePeriodEndsAt: Date,
  requestedBy: string
): EmailData {
  const formattedDate = gracePeriodEndsAt.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    to: '', // Set by caller
    subject: 'Tu solicitud de eliminación de cuenta ha sido recibida',
    htmlContent: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #dc2626; font-size: 24px; margin-bottom: 20px;">
          Solicitud de eliminación recibida
        </h1>
        
        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Hola ${userName},
        </p>

        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Hemos recibido tu solicitud para eliminar tu cuenta de ByeBut. Por tu seguridad, hemos activado un período de gracia de 7 días.
        </p>

        <div style="background: #fee2e2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="color: #7f1d1d; margin: 0;">
            <strong>Período de gracia termina:</strong> ${formattedDate}
          </p>
          <p style="color: #7f1d1d; margin: 5px 0;">
            <strong>Puedes cancelar esta solicitud</strong> accediendo a tu dashboard antes de esa fecha.
          </p>
        </div>

        <p style="margin: 20px 0;">
          <a href="https://www.byebut.com/dashboard" style="background: #dc2626; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Cancelar solicitud →
          </a>
        </p>

        <p style="color: #666; font-size: 14px; line-height: 1.6; margin-top: 30px;">
          Solicitado por: ${requestedBy}
        </p>

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">
          © 2026 ByeBut | <a href="https://byebut.com" style="color: #059669;">byebut.com</a>
        </p>
      </div>
    `,
    textContent: `
Solicitud de eliminación recibida

Hola ${userName},

Hemos recibido tu solicitud para eliminar tu cuenta. Por seguridad, hemos activado un período de gracia de 7 días.

Período de gracia termina: ${formattedDate}

Puedes cancelar esta solicitud accediendo a tu dashboard antes de esa fecha.

Solicitado por: ${requestedBy}

© 2026 ByeBut
    `,
  };
}

/**
 * Template: Deletion cancellation
 */
export function getDeletionCancellationEmailTemplate(userName: string, reason?: string): EmailData {
  return {
    to: '', // Set by caller
    subject: '✅ Tu solicitud de eliminación ha sido cancelada',
    htmlContent: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #059669; font-size: 24px; margin-bottom: 20px;">
          ✅ Solicitud cancelada
        </h1>
        
        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Hola ${userName},
        </p>

        <p style="color: #333; font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
          Tu solicitud de eliminación de cuenta ha sido cancelada exitosamente. Tu cuenta de ByeBut permanece activa.
        </p>

        <div style="background: #f0fdf4; border-left: 4px solid #059669; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="color: #047857; margin: 0;">
            <strong>Tu cuenta está activa</strong> y todos tus datos permanecen seguros.
          </p>
        </div>

        ${
          reason
            ? `
        <p style="color: #666; font-size: 14px; margin-top: 20px;">
          Motivo de cancelación: ${reason}
        </p>
        `
            : ''
        }

        <p style="margin: 20px 0;">
          <a href="https://www.byebut.com/dashboard" style="background: #059669; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Ir al Dashboard →
          </a>
        </p>

        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">
          © 2026 ByeBut | <a href="https://byebut.com" style="color: #059669;">byebut.com</a>
        </p>
      </div>
    `,
    textContent: `
Solicitud cancelada

Hola ${userName},

Tu solicitud de eliminación de cuenta ha sido cancelada. Tu cuenta de ByeBut permanece activa.

Todos tus datos permanecen seguros.

${reason ? `Motivo de cancelación: ${reason}` : ''}

Accede a tu dashboard: https://www.byebut.com/dashboard

© 2026 ByeBut
    `,
  };
}

/**
 * Send deletion notification email
 */
export async function sendDeletionNotification(
  email: string,
  requestedBy: string,
  gracePeriodEndsAt: Date
): Promise<boolean> {
  const template = getDeletionNotificationEmailTemplate(
    email.split('@')[0] ?? email, // Use email prefix as name
    gracePeriodEndsAt,
    requestedBy
  );
  template.to = email;
  return sendEmail(template);
}

/**
 * Send deletion cancellation email
 */
export async function sendDeletionCancellationEmail(
  email: string,
  reason?: string
): Promise<boolean> {
  const template = getDeletionCancellationEmailTemplate(
    email.split('@')[0] ?? email, // Use email prefix as name
    reason
  );
  template.to = email;
  return sendEmail(template);
}

/**
 * Send alert email for monitoring and uptime alerts
 */
export async function sendAlertEmail(data: {
  severity: string;
  title: string;
  message: string;
  service?: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}): Promise<boolean> {
  const severityColors = {
    critical: '#dc2626',
    error: '#ea580c',
    warning: '#d97706',
    info: '#059669',
  };

  const color = severityColors[data.severity as keyof typeof severityColors] || '#6b7280';

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <div style="background: ${color}; color: white; padding: 15px; border-radius: 6px 6px 0 0;">
        <h1 style="margin: 0; font-size: 20px;">${data.title}</h1>
      </div>
      <div style="border: 1px solid #e5e7eb; padding: 20px; border-radius: 0 0 6px 6px;">
        <p style="margin: 0 0 15px 0; color: #333;">${data.message}</p>
        <div style="background: #f9fafb; padding: 10px; border-radius: 4px; font-size: 14px;">
          <strong>Severity:</strong> ${data.severity.toUpperCase()}<br/>
          <strong>Service:</strong> ${data.service || 'backend'}<br/>
          <strong>Time:</strong> ${data.timestamp.toISOString()}
        </div>
        ${data.metadata ? `<div style="margin-top: 15px; font-size: 14px;"><strong>Metadata:</strong><br/><pre style="background: #f3f4f6; padding: 10px; border-radius: 4px; overflow: auto;">${JSON.stringify(data.metadata, null, 2)}</pre></div>` : ''}
      </div>
    </div>
  `;

  return sendEmail({
    to: ALERT_EMAIL_TO?.[0] || 'alerts@byebut.com',
    subject: `[${data.severity.toUpperCase()}] ${data.title}`,
    htmlContent,
    textContent: `${data.title}\n\n${data.message}\n\nSeverity: ${data.severity.toUpperCase()}\nService: ${data.service || 'backend'}\nTime: ${data.timestamp.toISOString()}`,
  });
}

export default {
  sendEmail,
  getWelcomeEmailTemplate,
  getTrialExpiringEmailTemplate,
  getTrialExpiredEmailTemplate,
  getPaymentConfirmationEmailTemplate,
  getDeletionNotificationEmailTemplate,
  getDeletionCancellationEmailTemplate,
  sendDeletionNotification,
  sendDeletionCancellationEmail,
  sendAlertEmail,
};

/**
 * Send parental consent verification email
 */
export async function sendParentalConsentEmail(
  parentEmail: string,
  parentName: string,
  verificationUrl: string
): Promise<boolean> {
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>ByeBut - Parental Consent Required</h2>
      <p>Hi ${parentName},</p>
      <p>A minor has signed up for ByeBut and listed you as their parent/guardian.</p>
      <p>To complete the registration, please verify your consent by clicking the button below:</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${verificationUrl}" style="background-color: #4F46E5; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; display: inline-block;">
          Verify Consent
        </a>
      </div>
      <p>Or copy and paste this link: ${verificationUrl}</p>
      <p>This link expires in 48 hours.</p>
      <p>If you did not authorize this registration, please ignore this email.</p>
      <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;" />
      <p style="color: #6b7280; font-size: 12px;">
        ByeBut - Digital Wellbeing for Families<br />
        This is an automated message. Please do not reply.
      </p>
    </div>
  `;

  const textContent = `
ByeBut - Parental Consent Required

Hi ${parentName},

A minor has signed up for ByeBut and listed you as their parent/guardian.

To complete the registration, please verify your consent by visiting:
${verificationUrl}

This link expires in 48 hours.

If you did not authorize this registration, please ignore this email.

---
ByeBut - Digital Wellbeing for Families
  `;

  return sendEmail({
    to: parentEmail,
    subject: 'Parental Consent Required - ByeBut',
    htmlContent,
    textContent,
  });
}
