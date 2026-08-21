/**
 * ByeBut Backend - Notification Service
 *
 * Sistema de notificaciones multi-canal:
 * - Email (Sendgrid/SES)
 * - Slack webhooks
 * - SMS (Twilio)
 * - In-app notifications (stored in database)
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Alert Deduplication & Cooldown System ───────────────────────────────────

interface AlertHistory {
  deviceId: string;
  status: 'warning' | 'critical' | 'offline';
  lastSentAt: Date;
  alertCount: number;
}

// In-memory store for alert history (in production, use Redis)
const alertHistory = new Map<string, AlertHistory>();

// Cooldown periods by severity (in milliseconds)
const COOLDOWN_PERIODS = {
  warning: 30 * 60 * 1000,    // 30 minutes
  critical: 15 * 60 * 1000,   // 15 minutes
  offline: 5 * 60 * 1000,     // 5 minutes
};

/**
 * Check if alert should be sent based on cooldown and deduplication
 */
function shouldSendAlert(deviceId: string, status: 'warning' | 'critical' | 'offline'): boolean {
  const key = `${deviceId}:${status}`;
  const now = new Date();
  const cooldown = COOLDOWN_PERIODS[status];
  
  const history = alertHistory.get(key);
  
  if (!history) {
    // First alert for this device + status combination
    return true;
  }
  
  const timeSinceLastAlert = now.getTime() - history.lastSentAt.getTime();
  
  if (timeSinceLastAlert < cooldown) {
    // Still in cooldown period
    console.log(`[Notifications] Alert for ${deviceId} (${status}) in cooldown. ${Math.round((cooldown - timeSinceLastAlert) / 1000 / 60)} minutes remaining.`);
    return false;
  }
  
  // Cooldown expired, allow alert
  return true;
}

/**
 * Record that an alert was sent
 */
function recordAlertSent(deviceId: string, status: 'warning' | 'critical' | 'offline'): void {
  const key = `${deviceId}:${status}`;
  const history = alertHistory.get(key);
  
  alertHistory.set(key, {
    deviceId,
    status,
    lastSentAt: new Date(),
    alertCount: (history?.alertCount || 0) + 1,
  });
  
  // Clean up old entries (older than 1 hour) to prevent memory leaks
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  for (const [key, value] of alertHistory.entries()) {
    if (value.lastSentAt < oneHourAgo) {
      alertHistory.delete(key);
    }
  }
}

// ─── Types ──────────────────────────────────────────────────────────────────

export type NotificationChannel = 'email' | 'slack' | 'sms' | 'in_app';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface Notification {
  id?: string;
  userId: string;
  channels: NotificationChannel[];
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  priority: NotificationPriority;
  scheduledFor?: Date;
  metadata?: Record<string, unknown>;
}

export interface NotificationResult {
  success: boolean;
  channel: NotificationChannel;
  error?: string;
  messageId?: string;
}

export interface NotificationPreferences {
  userId: string;
  emailEnabled: boolean;
  slackEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  email?: string;
  slackWebhookUrl?: string;
  phoneNumber?: string;
}

// ─── Email Notifications (Sendgrid/SES) ─────────────────────────────────────

/**
 * Send email notification using Sendgrid or AWS SES
 */
async function sendEmail(
  to: string,
  subject: string,
  htmlBody: string,
  textBody?: string
): Promise<NotificationResult> {
  try {
    // Check if Sendgrid is configured
    const sendgridApiKey = process.env.SENDGRID_API_KEY;
    
    if (sendgridApiKey) {
      // Use Sendgrid
      try {
        const sgMail = await import('@sendgrid/mail');
        (sgMail as any).setApiKey(sendgridApiKey);
        
        const msg = {
          to,
          from: process.env.SENDGRID_FROM_EMAIL || 'noreply@byebut.com',
          subject,
          text: textBody || htmlBody.replace(/<[^>]*>/g, ''),
          html: htmlBody,
        };
        
        await (sgMail as any).send(msg);
        
        return {
          success: true,
          channel: 'email',
          messageId: `sg_${Date.now()}`,
        };
      } catch (importError) {
        console.warn('[Notifications] Sendgrid not installed:', importError);
        return {
          success: false,
          channel: 'email',
          error: 'Sendgrid package not installed',
        };
      }
    }
    
    // Check if AWS SES is configured
    const sesRegion = process.env.AWS_SES_REGION;
    const sesAccessKey = process.env.AWS_ACCESS_KEY_ID;
    const sesSecretKey = process.env.AWS_SECRET_ACCESS_KEY;
    
    if (sesRegion && sesAccessKey && sesSecretKey) {
      // Use AWS SES
      try {
        const AWS = await import('@aws-sdk/client-ses');
        const ses = new AWS.SES({
          region: sesRegion,
          credentials: {
            accessKeyId: sesAccessKey,
            secretAccessKey: sesSecretKey,
          },
        });
        
        const command = new AWS.SendEmailCommand({
          Source: process.env.SES_FROM_EMAIL || 'noreply@byebut.com',
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: subject },
            Body: {
              Text: { Data: textBody || htmlBody.replace(/<[^>]*>/g, '') },
              Html: { Data: htmlBody },
            },
          },
        });
        
        await ses.send(command);
        
        return {
          success: true,
          channel: 'email',
          messageId: `ses_${Date.now()}`,
        };
      } catch (importError) {
        console.warn('[Notifications] AWS SES not installed:', importError);
        return {
          success: false,
          channel: 'email',
          error: 'AWS SES package not installed',
        };
      }
    }
    
    // No email service configured
    console.warn('[Notifications] No email service configured (Sendgrid/SES)');
    return {
      success: false,
      channel: 'email',
      error: 'No email service configured',
    };
  } catch (error) {
    console.error('[Notifications] Email send error:', error);
    return {
      success: false,
      channel: 'email',
      error: error instanceof Error ? error.message : 'Failed to send email',
    };
  }
}

// ─── Slack Notifications ─────────────────────────────────────────────────────

/**
 * Send Slack notification via webhook
 */
async function sendSlack(
  webhookUrl: string,
  message: {
    text?: string;
    blocks?: Array<{ type: string; text?: { text: string } }>;
    attachments?: Array<{ title: string; text: string; color?: string }>;
  }
): Promise<NotificationResult> {
  try {
    if (!webhookUrl) {
      return {
        success: false,
        channel: 'slack',
        error: 'Slack webhook URL not configured',
      };
    }
    
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    
    if (!response.ok) {
      throw new Error(`Slack webhook returned ${response.status}`);
    }
    
    return {
      success: true,
      channel: 'slack',
      messageId: `slack_${Date.now()}`,
    };
  } catch (error) {
    console.error('[Notifications] Slack send error:', error);
    return {
      success: false,
      channel: 'slack',
      error: error instanceof Error ? error.message : 'Failed to send Slack notification',
    };
  }
}

// ─── SMS Notifications (Twilio) ───────────────────────────────────────────────

/**
 * Send SMS notification using Twilio
 */
export async function sendSMS(
  to: string,
  body: string
): Promise<NotificationResult> {
  try {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;
    
    if (!accountSid || !authToken || !fromNumber) {
      return {
        success: false,
        channel: 'sms',
        error: 'Twilio not configured',
      };
    }
    
    try {
      const twilio = await import('twilio');
      const client = (twilio as any).default(accountSid, authToken);
      
      const message = await client.messages.create({
        body,
        from: fromNumber,
        to,
      });
      
      return {
        success: true,
        channel: 'sms',
        messageId: message.sid,
      };
    } catch (importError) {
      console.warn('[Notifications] Twilio not installed:', importError);
      return {
        success: false,
        channel: 'sms',
        error: 'Twilio package not installed',
      };
    }
  } catch (error) {
    console.error('[Notifications] SMS send error:', error);
    return {
      success: false,
      channel: 'sms',
      error: error instanceof Error ? error.message : 'Failed to send SMS',
    };
  }
}

// ─── In-App Notifications ─────────────────────────────────────────────────────

/**
 * Store in-app notification in database
 */
async function sendInApp(notification: Notification): Promise<NotificationResult> {
  try {
    const { data, error } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: notification.userId,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        data: notification.data,
        priority: notification.priority,
        scheduled_for: notification.scheduledFor,
        metadata: notification.metadata,
        read: false,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();
    
    if (error) {
      throw error;
    }
    
    return {
      success: true,
      channel: 'in_app',
      messageId: data.id,
    };
  } catch (error) {
    console.error('[Notifications] In-app notification error:', error);
    return {
      success: false,
      channel: 'in_app',
      error: error instanceof Error ? error.message : 'Failed to store in-app notification',
    };
  }
}

// ─── Main Notification Service ────────────────────────────────────────────────

/**
 * Send connectivity alert to parent when child device goes offline
 */
export async function sendConnectivityAlert(
  parentEmail: string,
  parentUserId: string,
  deviceName: string,
  deviceId: string,
  status: 'warning' | 'critical' | 'offline',
  lastSeen?: Date
): Promise<NotificationResult> {
  // Check cooldown and deduplication
  if (!shouldSendAlert(deviceId, status)) {
    return {
      success: false,
      channel: 'email',
      error: 'Alert in cooldown period (deduplication)',
    };
  }
  const statusConfig = {
    warning: {
      subject: `⚠️ Alerta: ${deviceName} tiene conexión inestable`,
      color: '#f59e0b', // amber
      urgency: 'Tu dispositivo puede desconectarse pronto'
    },
    critical: {
      subject: `🚨 Crítico: ${deviceName} está perdiendo conexión`,
      color: '#ef4444', // red
      urgency: 'El dispositivo podría desconectarse en cualquier momento'
    },
    offline: {
      subject: `🔴 Urgente: ${deviceName} se ha desconectado`,
      color: '#dc2626', // dark red
      urgency: 'El dispositivo ya no está respondiendo'
    }
  };

  const config = statusConfig[status];
  const lastSeenText = lastSeen ? lastSeen.toLocaleString('es-ES', { 
    dateStyle: 'short', 
    timeStyle: 'short' 
  }) : 'Desconocido';

  const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #0D9488 0%, #0891b2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
        .content { background: #f8fafc; padding: 30px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; }
        .alert-box { background: ${config.color}15; border-left: 4px solid ${config.color}; padding: 15px; margin: 20px 0; border-radius: 4px; }
        .status-badge { display: inline-block; padding: 6px 12px; background: ${config.color}; color: white; border-radius: 20px; font-size: 12px; font-weight: bold; text-transform: uppercase; }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin: 20px 0; }
        .info-item { background: white; padding: 15px; border-radius: 8px; border: 1px solid #e2e8f0; }
        .info-label { font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
        .info-value { font-size: 16px; font-weight: 600; color: #1e293b; margin-top: 5px; }
        .cta-button { display: inline-block; background: #0D9488; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600; margin: 20px 0; }
        .footer { text-align: center; color: #64748b; font-size: 12px; margin-top: 30px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1 style="margin: 0; font-size: 24px;">🔔 Alerta de Conectividad</h1>
          <p style="margin: 10px 0 0 0; opacity: 0.9;">ByeBut - Bienestar Digital Familiar</p>
        </div>
        <div class="content">
          <div style="text-align: center; margin: 20px 0;">
            <span class="status-badge">${status}</span>
          </div>
          
          <div class="alert-box">
            <p style="margin: 0; font-weight: 500;">${config.urgency}</p>
          </div>

          <div class="info-grid">
            <div class="info-item">
              <div class="info-label">Dispositivo</div>
              <div class="info-value">${deviceName}</div>
            </div>
            <div class="info-item">
              <div class="info-label">ID</div>
              <div class="info-value">${deviceId}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Última conexión</div>
              <div class="info-value">${lastSeenText}</div>
            </div>
            <div class="info-item">
              <div class="info-label">Estado actual</div>
              <div class="info-value" style="color: ${config.color};">${status.toUpperCase()}</div>
            </div>
          </div>

          <p style="color: #64748b; line-height: 1.6;">
            Esta alerta indica que el dispositivo de tu hijo puede haber perdido conexión o que la aplicación fue cerrada. 
            Si esto persiste, verifica que la aplicación esté instalada y activa en el dispositivo.
          </p>

          <div style="text-align: center;">
            <a href="https://byebut.com/dashboard" class="cta-button">Ver Dashboard</a>
          </div>

          <div class="footer">
            <p>Si no reconoces esta actividad, contacta a soporte inmediatamente.</p>
            <p style="margin-top: 10px;">© 2024 ByeBut - Todos los derechos reservados</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const textBody = `
ALERTA DE CONECTIVIDAD - ByeBut
================================

Dispositivo: ${deviceName}
ID: ${deviceId}
Estado: ${status.toUpperCase()}
Última conexión: ${lastSeenText}

${config.urgency}

Esta alerta indica que el dispositivo puede haber perdido conexión o que la aplicación fue cerrada.

Para más información, visita: https://byebut.com/dashboard

Si no reconoces esta actividad, contacta a soporte.
© 2024 ByeBut - Bienestar Digital Familiar
  `;

  const result = await sendEmail(parentEmail, config.subject, htmlBody, textBody);
  
  // Record that alert was sent if successful
  if (result.success) {
    recordAlertSent(deviceId, status);
  }
  
  return result;
}

/**
 * Send notification through multiple channels
 */
export async function sendNotification(
  notification: Notification,
  preferences?: NotificationPreferences
): Promise<NotificationResult[]> {
  const results: NotificationResult[] = [];
  
  // Get user preferences if not provided
  let userPrefs = preferences;
  if (!userPrefs) {
    userPrefs = await getUserNotificationPreferences(notification.userId);
  }
  
  // Send through each enabled channel
  for (const channel of notification.channels) {
    let result: NotificationResult;
    
    switch (channel) {
      case 'email':
        if (userPrefs.emailEnabled && userPrefs.email) {
          result = await sendEmail(
            userPrefs.email,
            notification.title,
            notification.body,
            notification.data?.textBody as string | undefined
          );
        } else {
          result = {
            success: false,
            channel: 'email',
            error: 'Email disabled or not configured',
          };
        }
        break;
        
      case 'slack':
        if (userPrefs.slackEnabled && userPrefs.slackWebhookUrl) {
          result = await sendSlack(userPrefs.slackWebhookUrl, {
            text: notification.title,
            blocks: notification.data?.blocks as Array<{ type: string; text?: { text: string } }> | undefined,
            attachments: notification.data?.attachments as Array<{ title: string; text: string; color?: string }> | undefined,
          });
        } else {
          result = {
            success: false,
            channel: 'slack',
            error: 'Slack disabled or not configured',
          };
        }
        break;
        
      case 'sms':
        if (userPrefs.smsEnabled && userPrefs.phoneNumber) {
          result = await sendSMS(userPrefs.phoneNumber, notification.body);
        } else {
          result = {
            success: false,
            channel: 'sms',
            error: 'SMS disabled or not configured',
          };
        }
        break;
        
      case 'in_app':
        if (userPrefs.inAppEnabled) {
          result = await sendInApp(notification);
        } else {
          result = {
            success: false,
            channel: 'in_app',
            error: 'In-app notifications disabled',
          };
        }
        break;
        
      default:
        result = {
          success: false,
          channel: channel,
          error: 'Unknown channel',
        };
    }
    
    results.push(result);
  }
  
  return results;
}

/**
 * Get user notification preferences
 */
export async function getUserNotificationPreferences(
  userId: string
): Promise<NotificationPreferences> {
  try {
    const { data, error } = await supabaseAdmin
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    if (error || !data) {
      // Return default preferences
      return {
        userId,
        emailEnabled: true,
        slackEnabled: false,
        smsEnabled: false,
        inAppEnabled: true,
      };
    }
    
    return {
      userId: data.user_id,
      emailEnabled: data.email_enabled ?? true,
      slackEnabled: data.slack_enabled ?? false,
      smsEnabled: data.sms_enabled ?? false,
      inAppEnabled: data.in_app_enabled ?? true,
      email: data.email,
      slackWebhookUrl: data.slack_webhook_url,
      phoneNumber: data.phone_number,
    };
  } catch (error) {
    console.error('[Notifications] Error getting preferences:', error);
    // Return default preferences
    return {
      userId,
      emailEnabled: true,
      slackEnabled: false,
      smsEnabled: false,
      inAppEnabled: true,
    };
  }
}

/**
 * Update user notification preferences
 */
export async function updateNotificationPreferences(
  userId: string,
  preferences: Partial<NotificationPreferences>
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabaseAdmin
      .from('notification_preferences')
      .upsert({
        user_id: userId,
        email_enabled: preferences.emailEnabled,
        slack_enabled: preferences.slackEnabled,
        sms_enabled: preferences.smsEnabled,
        in_app_enabled: preferences.inAppEnabled,
        email: preferences.email,
        slack_webhook_url: preferences.slackWebhookUrl,
        phone_number: preferences.phoneNumber,
        updated_at: new Date().toISOString(),
      });
    
    if (error) {
      throw error;
    }
    
    return { success: true };
  } catch (error) {
    console.error('[Notifications] Error updating preferences:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update preferences',
    };
  }
}

export default {
  sendNotification,
  getUserNotificationPreferences,
  updateNotificationPreferences,
};
