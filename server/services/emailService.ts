/**
 * Email Service - SendGrid Integration
 * 
 * Purpose:
 * - Send verification code emails for parental consent (GDPR Art. 8)
 * - Support templated emails with retry logic
 * - Track email delivery status
 * 
 * Requirements: P0 - GDPR Art. 8 compliance
 */

import sgMail from '@sendgrid/mail';
import { supabaseAdmin } from './supabaseClient.js';

// Initialize SendGrid
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
const FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || 'noreply@byebut.com';
const FROM_NAME = process.env.SENDGRID_FROM_NAME || 'ByeBut';

if (SENDGRID_API_KEY) {
  sgMail.setApiKey(SENDGRID_API_KEY);
  console.log('[Email] ✅ SendGrid initialized');
} else {
  console.warn('[Email] ⚠️  SendGrid API key not configured');
}

export interface SendVerificationEmailOptions {
  to: string;
  code: string;
  expiresInMinutes?: number;
  purpose?: 'parental_verification' | 'account_recovery' | 'email_change';
  recipientName?: string;
  childName?: string;
}

export interface DunningNotificationOptions {
  to: string;
  notificationType: 'first_failure' | 'retry_scheduled' | 'final_failure' | 'payment_recovered';
  recipientName?: string;
  subscriptionData: {
    subscriptionId: string;
    amount?: number;
    currency?: string;
    nextRetryDate?: string;
    attemptNumber?: number;
  };
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
  retries?: number;
}

/**
 * Send verification code email with retry logic
 */
export async function sendVerificationEmail(
  options: SendVerificationEmailOptions,
  maxRetries: number = 3
): Promise<EmailResult> {
  const {
    to,
    code,
    expiresInMinutes = 15,
    purpose = 'parental_verification',
    recipientName,
    childName,
  } = options;

  if (!SENDGRID_API_KEY) {
    console.error('[Email] ❌ SendGrid not configured');
    return {
      success: false,
      error: 'Email service not configured',
    };
  }

  // Email subject based on purpose
  const subjects = {
    parental_verification: '🔐 Código de verificación parental - ByeBut',
    account_recovery: '🔑 Código de recuperación de cuenta - ByeBut',
    email_change: '📧 Confirma tu nuevo email - ByeBut',
  };

  const subject = subjects[purpose];

  // Email content (HTML + plain text)
  const htmlContent = generateVerificationEmailHTML(
    code,
    expiresInMinutes,
    purpose,
    recipientName,
    childName
  );
  const textContent = generateVerificationEmailText(
    code,
    expiresInMinutes,
    purpose,
    recipientName,
    childName
  );

  const msg = {
    to,
    from: {
      email: FROM_EMAIL,
      name: FROM_NAME,
    },
    subject,
    text: textContent,
    html: htmlContent,
  };

  // Retry logic with exponential backoff
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const [response] = await sgMail.send(msg);

      console.log(`[Email] ✅ Sent verification email to ${to} (purpose: ${purpose})`);

      return {
        success: true,
        messageId: response.headers['x-message-id'],
        retries: attempt,
      };
    } catch (error: any) {
      console.error(`[Email] ❌ Failed to send email (attempt ${attempt + 1}/${maxRetries}):`, error.message);

      // If last attempt, return error
      if (attempt === maxRetries - 1) {
        return {
          success: false,
          error: error.message,
          retries: attempt + 1,
        };
      }

      // Exponential backoff: 1s, 2s, 4s
      const delay = Math.pow(2, attempt) * 1000;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  return {
    success: false,
    error: 'Max retries exceeded',
    retries: maxRetries,
  };
}

/**
 * Generate HTML email content
 */
function generateVerificationEmailHTML(
  code: string,
  expiresInMinutes: number,
  purpose: string,
  recipientName?: string,
  childName?: string
): string {
  const greeting = recipientName ? `Hola ${recipientName},` : 'Hola,';

  const purposeTexts = {
    parental_verification: `
      <p>Has recibido este código de verificación para confirmar tu consentimiento parental y vincular el dispositivo de <strong>${childName || 'tu hijo/a'}</strong> con ByeBut.</p>
      <p>Este paso es requerido por el GDPR (Artículo 8) para proteger la privacidad de menores.</p>
    `,
    account_recovery: `
      <p>Has solicitado recuperar el acceso a tu cuenta de ByeBut.</p>
    `,
    email_change: `
      <p>Has solicitado cambiar el email asociado a tu cuenta de ByeBut.</p>
    `,
  };

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Código de Verificación - ByeBut</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
        }
        .header {
          text-align: center;
          padding: 20px 0;
          border-bottom: 2px solid #4F46E5;
        }
        .logo {
          font-size: 32px;
          font-weight: bold;
          color: #4F46E5;
        }
        .content {
          padding: 30px 0;
        }
        .code-box {
          background: #F3F4F6;
          border: 2px dashed #4F46E5;
          border-radius: 8px;
          padding: 20px;
          text-align: center;
          margin: 20px 0;
        }
        .code {
          font-size: 48px;
          font-weight: bold;
          letter-spacing: 8px;
          color: #4F46E5;
          font-family: 'Courier New', monospace;
        }
        .expiry {
          color: #EF4444;
          font-weight: 600;
          margin-top: 10px;
        }
        .footer {
          border-top: 1px solid #E5E7EB;
          padding-top: 20px;
          margin-top: 30px;
          font-size: 12px;
          color: #6B7280;
          text-align: center;
        }
        .warning {
          background: #FEF3C7;
          border-left: 4px solid #F59E0B;
          padding: 12px;
          margin: 20px 0;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="logo">🛡️ ByeBut</div>
      </div>
      
      <div class="content">
        <h2>${greeting}</h2>
        
        ${purposeTexts[purpose as keyof typeof purposeTexts] || purposeTexts.parental_verification}
        
        <p>Tu código de verificación es:</p>
        
        <div class="code-box">
          <div class="code">${code.split('').join(' ')}</div>
          <div class="expiry">⏱️ Este código expira en ${expiresInMinutes} minutos</div>
        </div>
        
        <div class="warning">
          <strong>⚠️ Importante:</strong><br>
          • No compartas este código con nadie<br>
          • ByeBut nunca te pedirá este código por teléfono o chat<br>
          • Si no solicitaste este código, ignora este email
        </div>
        
        <p>Si tienes alguna pregunta, contáctanos en <a href="mailto:soporte@byebut.com">soporte@byebut.com</a></p>
      </div>
      
      <div class="footer">
        <p>Este es un email automático de ByeBut. Por favor no respondas a este mensaje.</p>
        <p>ByeBut - Control Parental Inteligente | <a href="https://byebut.com">byebut.com</a></p>
      </div>
    </body>
    </html>
  `;
}

/**
 * Generate plain text email content
 */
function generateVerificationEmailText(
  code: string,
  expiresInMinutes: number,
  purpose: string,
  recipientName?: string,
  childName?: string
): string {
  const greeting = recipientName ? `Hola ${recipientName},` : 'Hola,';

  const purposeTexts = {
    parental_verification: `Has recibido este código de verificación para confirmar tu consentimiento parental y vincular el dispositivo de ${childName || 'tu hijo/a'} con ByeBut.

Este paso es requerido por el GDPR (Artículo 8) para proteger la privacidad de menores.`,
    account_recovery: `Has solicitado recuperar el acceso a tu cuenta de ByeBut.`,
    email_change: `Has solicitado cambiar el email asociado a tu cuenta de ByeBut.`,
  };

  return `
ByeBut - Código de Verificación
================================

${greeting}

${purposeTexts[purpose as keyof typeof purposeTexts] || purposeTexts.parental_verification}

Tu código de verificación es:

  ${code}

⏱️ Este código expira en ${expiresInMinutes} minutos

⚠️ IMPORTANTE:
• No compartas este código con nadie
• ByeBut nunca te pedirá este código por teléfono o chat
• Si no solicitaste este código, ignora este email

Si tienes alguna pregunta, contáctanos en soporte@byebut.com

---
Este es un email automático de ByeBut. Por favor no respondas a este mensaje.
ByeBut - Control Parental Inteligente | https://byebut.com
  `.trim();
}

/**
 * Send notification email (generic purpose)
 */
export async function sendNotificationEmail(
  to: string,
  subject: string,
  htmlContent: string,
  textContent?: string
): Promise<EmailResult> {
  if (!SENDGRID_API_KEY) {
    console.error('[Email] ❌ SendGrid not configured');
    return {
      success: false,
      error: 'Email service not configured',
    };
  }

  try {
    const msg = {
      to,
      from: {
        email: FROM_EMAIL,
        name: FROM_NAME,
      },
      subject,
      text: textContent || htmlContent.replace(/<[^>]*>/g, ''), // Strip HTML if no text provided
      html: htmlContent,
    };

    const [response] = await sgMail.send(msg);

    console.log(`[Email] ✅ Sent notification email to ${to}`);

    return {
      success: true,
      messageId: response.headers['x-message-id'],
    };
  } catch (error: any) {
    console.error('[Email] ❌ Failed to send notification email:', error.message);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Send dunning notification email for payment failures
 */
export async function sendDunningNotificationEmail(
  userId: string,
  notificationType: 'first_failure' | 'retry_scheduled' | 'final_failure' | 'payment_recovered',
  subscriptionData: {
    subscriptionId: string;
    amount?: number;
    currency?: string;
    nextRetryDate?: string;
    attemptNumber?: number;
  }
): Promise<EmailResult> {
  try {
    // Get user email from database
    const { data: userData, error: userError } = await supabaseAdmin
      .from('users')
      .select('email, display_name')
      .eq('id', userId)
      .single();

    if (userError || !userData) {
      console.error('[Email] Error fetching user for dunning notification:', userError);
      return {
        success: false,
        error: 'User not found',
      };
    }

    const to = userData.email;
    const recipientName = userData.display_name || userData.email.split('@')[0];

    // Generate email content based on notification type
    const { subject, htmlContent, textContent } = generateDunningEmailContent(
      notificationType,
      recipientName,
      subscriptionData
    );

    return await sendNotificationEmail(to, subject, htmlContent, textContent);
  } catch (error: any) {
    console.error('[Email] Error sending dunning notification:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Generate dunning email content based on notification type
 */
function generateDunningEmailContent(
  notificationType: 'first_failure' | 'retry_scheduled' | 'final_failure' | 'payment_recovered',
  recipientName: string,
  subscriptionData: {
    subscriptionId: string;
    amount?: number;
    currency?: string;
    nextRetryDate?: string;
    attemptNumber?: number;
  }
): { subject: string; htmlContent: string; textContent: string } {
  const greeting = `Hola ${recipientName},`;
  const formattedAmount = subscriptionData.amount 
    ? `${subscriptionData.amount} ${subscriptionData.currency || 'USD'}`
    : 'tu suscripción';
  
  const formattedDate = subscriptionData.nextRetryDate
    ? new Date(subscriptionData.nextRetryDate).toLocaleDateString('es-ES', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  const subjects = {
    first_failure: '⚠️ Problema con tu pago - ByeBut',
    retry_scheduled: '🔄 Nuevo intento de pago programado - ByeBut',
    final_failure: '❌ Tu suscripción ha sido cancelada - ByeBut',
    payment_recovered: '✅ ¡Pago exitoso! - ByeBut',
  };

  const subject = subjects[notificationType];

  let htmlContent = '';
  let textContent = '';

  if (notificationType === 'first_failure') {
    htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Problema con tu pago - ByeBut</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
          .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
          .content { padding: 30px 0; }
          .warning { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 12px; margin: 20px 0; }
          .action-box { background: #F3F4F6; border-radius: 8px; padding: 20px; margin: 20px 0; text-align: center; }
          .button { display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; }
          .footer { border-top: 1px solid #E5E7EB; padding-top: 20px; margin-top: 30px; font-size: 12px; color: #6B7280; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">🛡️ ByeBut</div>
        </div>
        <div class="content">
          <h2>${greeting}</h2>
          <div class="warning">
            <strong>⚠️ Problema con tu pago</strong><br>
            Hemos detectado un problema con el pago de ${formattedAmount}. Tu tarjeta fue rechazada.
          </div>
          <p>¡No te preocupes! Te ayudaremos a resolverlo:</p>
          <ul>
            <li>Verifica que tu tarjeta tenga fondos suficientes</li>
            <li>Revisa la fecha de vencimiento de tu tarjeta</li>
            <li>Intenta actualizar tu método de pago</li>
          </ul>
          <p>Programaremos automáticamente <strong>3 intentos de pago</strong> en los próximos días:</p>
          <div class="action-box">
            <p>📅 Próximo intento: <strong>${formattedDate}</strong></p>
            <p>Si el pago se procesa correctamente, tu suscripción continuará sin interrupciones.</p>
          </div>
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://byebut.com/dashboard/billing" class="button">Actualizar Método de Pago</a>
          </div>
          <p>Si necesitas ayuda, contáctanos en <a href="mailto:soporte@byebut.com">soporte@byebut.com</a></p>
        </div>
        <div class="footer">
          <p>Este es un email automático de ByeBut. Por favor no respondas a este mensaje.</p>
          <p>ByeBut - Control Parental Inteligente | <a href="https://byebut.com">byebut.com</a></p>
        </div>
      </body>
      </html>
    `;

    textContent = `
ByeBut - Problema con tu pago
==============================

${greeting}

⚠️ PROBLEMA CON TU PAGO

Hemos detectado un problema con el pago de ${formattedAmount}. Tu tarjeta fue rechazada.

¡No te preocupes! Te ayudaremos a resolverlo:

• Verifica que tu tarjeta tenga fondos suficientes
• Revisa la fecha de vencimiento de tu tarjeta
• Intenta actualizar tu método de pago

Programaremos automáticamente 3 intentos de pago en los próximos días:

📅 Próximo intento: ${formattedDate}

Si el pago se procesa correctamente, tu suscripción continuará sin interrupciones.

Para actualizar tu método de pago, visita: https://byebut.com/dashboard/billing

Si necesitas ayuda, contáctanos en soporte@byebut.com

---
Este es un email automático de ByeBut. Por favor no respondas a este mensaje.
ByeBut - Control Parental Inteligente | https://byebut.com
    `.trim();
  } else if (notificationType === 'retry_scheduled') {
    htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Nuevo intento de pago - ByeBut</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
          .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
          .content { padding: 30px 0; }
          .info { background: #DBEAFE; border-left: 4px solid #3B82F6; padding: 12px; margin: 20px 0; }
          .footer { border-top: 1px solid #E5E7EB; padding-top: 20px; margin-top: 30px; font-size: 12px; color: #6B7280; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">🛡️ ByeBut</div>
        </div>
        <div class="content">
          <h2>${greeting}</h2>
          <div class="info">
            <strong>🔄 Nuevo intento de pago programado</strong><br>
            Intento #${subscriptionData.attemptNumber} de 3
          </div>
          <p>El pago anterior no pudo procesarse. Hemos programado un nuevo intento:</p>
          <p><strong>📅 Fecha del próximo intento: ${formattedDate}</strong></p>
          <p>Si deseas actualizar tu método de pago antes del intento automático, puedes hacerlo desde tu dashboard:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://byebut.com/dashboard/billing" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Actualizar Método de Pago</a>
          </div>
          <p>Si tienes alguna pregunta, contáctanos en <a href="mailto:soporte@byebut.com">soporte@byebut.com</a></p>
        </div>
        <div class="footer">
          <p>Este es un email automático de ByeBut. Por favor no respondas a este mensaje.</p>
          <p>ByeBut - Control Parental Inteligente | <a href="https://byebut.com">byebut.com</a></p>
        </div>
      </body>
      </html>
    `;

    textContent = `
ByeBut - Nuevo intento de pago
===============================

${greeting}

🔄 NUEVO INTENTO DE PAGO PROGRAMADO
Intento #${subscriptionData.attemptNumber} de 3

El pago anterior no pudo procesarse. Hemos programado un nuevo intento:

📅 Fecha del próximo intento: ${formattedDate}

Si deseas actualizar tu método de pago antes del intento automático, visita: https://byebut.com/dashboard/billing

Si tienes alguna pregunta, contáctanos en soporte@byebut.com

---
Este es un email automático de ByeBut. Por favor no respondas a este mensaje.
ByeBut - Control Parental Inteligente | https://byebut.com
    `.trim();
  } else if (notificationType === 'final_failure') {
    htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Suscripción cancelada - ByeBut</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
          .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
          .content { padding: 30px 0; }
          .error { background: #FEE2E2; border-left: 4px solid #EF4444; padding: 12px; margin: 20px 0; }
          .offer { background: #D1FAE5; border-left: 4px solid #10B981; padding: 12px; margin: 20px 0; }
          .footer { border-top: 1px solid #E5E7EB; padding-top: 20px; margin-top: 30px; font-size: 12px; color: #6B7280; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">🛡️ ByeBut</div>
        </div>
        <div class="content">
          <h2>${greeting}</h2>
          <div class="error">
            <strong>❌ Tu suscripción ha sido cancelada</strong><br>
            Lamentablemente, no pudimos procesar tu pago después de 3 intentos.
          </div>
          <p>Tu cuenta de ByeBut ha sido cancelada debido a fallas recurrentes en el pago.</p>
          <div class="offer">
            <strong>🎁 Oferta especial de bienvenida</strong><br>
            ¡Te queremos de vuelta! Reactiva tu suscripción con un <strong>20% de descuento</strong> en tu primer mes.
          </div>
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://byebut.com/pricing?promo=WELCOME20" style="display: inline-block; background: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Reactivar con Descuento</a>
          </div>
          <p>Si tuviste un problema técnico con tu pago, por favor contáctanos en <a href="mailto:soporte@byebut.com">soporte@byebut.com</a> y te ayudaremos.</p>
        </div>
        <div class="footer">
          <p>Este es un email automático de ByeBut. Por favor no respondas a este mensaje.</p>
          <p>ByeBut - Control Parental Inteligente | <a href="https://byebut.com">byebut.com</a></p>
        </div>
      </body>
      </html>
    `;

    textContent = `
ByeBut - Suscripción cancelada
==============================

${greeting}

❌ TU SUSCRIPCIÓN HA SIDO CANCELADA

Lamentablemente, no pudimos procesar tu pago después de 3 intentos.

Tu cuenta de ByeBut ha sido cancelada debido a fallas recurrentes en el pago.

🎁 OFERTA ESPECIAL DE BIENVENIDA

¡Te queremos de vuelta! Reactiva tu suscripción con un 20% de descuento en tu primer mes.

Visita: https://byebut.com/pricing?promo=WELCOME20

Si tuviste un problema técnico con tu pago, por favor contáctanos en soporte@byebut.com y te ayudaremos.

---
Este es un email automático de ByeBut. Por favor no respondas a este mensaje.
ByeBut - Control Parental Inteligente | https://byebut.com
    `.trim();
  } else if (notificationType === 'payment_recovered') {
    htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Pago exitoso - ByeBut</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { text-align: center; padding: 20px 0; border-bottom: 2px solid #4F46E5; }
          .logo { font-size: 32px; font-weight: bold; color: #4F46E5; }
          .content { padding: 30px 0; }
          .success { background: #D1FAE5; border-left: 4px solid #10B981; padding: 12px; margin: 20px 0; }
          .footer { border-top: 1px solid #E5E7EB; padding-top: 20px; margin-top: 30px; font-size: 12px; color: #6B7280; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">🛡️ ByeBut</div>
        </div>
        <div class="content">
          <h2>${greeting}</h2>
          <div class="success">
            <strong>✅ ¡Pago exitoso!</strong><br>
            Tu pago de ${formattedAmount} ha sido procesado correctamente.
          </div>
          <p>¡Excelente noticia! Tu suscripción está activa y no perderás acceso a ninguno de nuestros servicios.</p>
          <p>Gracias por tu confianza en ByeBut. Seguimos trabajando para proteger a tu familia.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="https://byebut.com/dashboard" style="display: inline-block; background: #4F46E5; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">Ir al Dashboard</a>
          </div>
          <p>Si tienes alguna pregunta, contáctanos en <a href="mailto:soporte@byebut.com">soporte@byebut.com</a></p>
        </div>
        <div class="footer">
          <p>Este es un email automático de ByeBut. Por favor no respondas a este mensaje.</p>
          <p>ByeBut - Control Parental Inteligente | <a href="https://byebut.com">byebut.com</a></p>
        </div>
      </body>
      </html>
    `;

    textContent = `
ByeBut - Pago exitoso
=====================

${greeting}

✅ ¡PAGO EXITOSO!

Tu pago de ${formattedAmount} ha sido procesado correctamente.

¡Excelente noticia! Tu suscripción está activa y no perderás acceso a ninguno de nuestros servicios.

Gracias por tu confianza en ByeBut. Seguimos trabajando para proteger a tu familia.

Visita tu dashboard: https://byebut.com/dashboard

Si tienes alguna pregunta, contáctanos en soporte@byebut.com

---
Este es un email automático de ByeBut. Por favor no respondas a este mensaje.
ByeBut - Control Parental Inteligente | https://byebut.com
    `.trim();
  }

  return { subject, htmlContent, textContent };
}

export default {
  sendVerificationEmail,
  sendNotificationEmail,
  sendDunningNotificationEmail,
};
