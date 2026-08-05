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

export default {
  sendVerificationEmail,
  sendNotificationEmail,
};
