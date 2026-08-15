/**
 * Email Service - SendGrid Integration
 * 
 * Purpose:
 * - Send transactional emails via SendGrid
 * - Support HTML and plain text emails
 * - Handle template-based emails
 * - Manage email delivery status
 * 
 * Environment variables:
 * - SENDGRID_API_KEY - SendGrid API key
 * - SENDGRID_FROM_EMAIL - Default from email address
 * - SENDGRID_FROM_NAME - Default from name
 */

import sgMail from '@sendgrid/mail';
import { logger } from './logger.js';

// Configuration
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
const SENDGRID_FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || 'noreply@byebut.com';
const SENDGRID_FROM_NAME = process.env.SENDGRID_FROM_NAME || 'ByeBut';

interface EmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  fromName?: string;
  templateId?: string;
  dynamicTemplateData?: Record<string, unknown>;
}

/**
 * Initialize SendGrid
 */
export function initializeEmailService(): boolean {
  if (!SENDGRID_API_KEY) {
    logger.warn('SendGrid not initialized: SENDGRID_API_KEY not configured');
    return false;
  }

  try {
    sgMail.setApiKey(SENDGRID_API_KEY);
    logger.info('SendGrid initialized successfully');
    return true;
  } catch (error) {
    logger.error('Failed to initialize SendGrid', { error });
    return false;
  }
}

/**
 * Send email
 */
export async function sendEmail(options: EmailOptions): Promise<boolean> {
  if (!SENDGRID_API_KEY) {
    logger.warn('SendGrid not configured, skipping email');
    return false;
  }

  try {
    const message: sgMail.MailDataRequired = {
      to: options.to,
      from: {
        email: options.from || SENDGRID_FROM_EMAIL,
        name: options.fromName || SENDGRID_FROM_NAME,
      },
      subject: options.subject,
      content: [
        {
          type: 'text/plain',
          value: options.text || '',
        },
      ],
    };

    if (options.html) {
      message.content.push({
        type: 'text/html',
        value: options.html,
      });
    }

    if (options.templateId) {
      message.templateId = options.templateId;
      message.dynamicTemplateData = options.dynamicTemplateData;
    }

    await sgMail.send(message);
    logger.info('Email sent successfully', { to: options.to, subject: options.subject });
    return true;
  } catch (error) {
    logger.error('Failed to send email', { error, to: options.to, subject: options.subject });
    return false;
  }
}

/**
 * Send alert email
 */
export async function sendAlertEmail(alert: {
  severity: string;
  title: string;
  message: string;
  service?: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}): Promise<boolean> {
  const to = process.env.ALERT_EMAIL_TO?.split(',') || [];
  
  if (to.length === 0) {
    logger.warn('No alert email recipients configured');
    return false;
  }

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: ${getSeverityColor(alert.severity)};">
        ${alert.severity.toUpperCase()}: ${alert.title}
      </h2>
      <p><strong>Service:</strong> ${alert.service || 'backend'}</p>
      <p><strong>Time:</strong> ${alert.timestamp.toISOString()}</p>
      <p><strong>Message:</strong></p>
      <p style="background: #f5f5f5; padding: 10px; border-radius: 5px;">
        ${alert.message}
      </p>
      ${alert.metadata ? `
        <p><strong>Metadata:</strong></p>
        <pre style="background: #f5f5f5; padding: 10px; border-radius: 5px; overflow-x: auto;">
          ${JSON.stringify(alert.metadata, null, 2)}
        </pre>
      ` : ''}
      <hr style="margin: 20px 0;">
      <p style="color: #666; font-size: 12px;">
        This is an automated alert from ByeBut Monitoring System.
      </p>
    </div>
  `;

  return sendEmail({
    to,
    subject: `[${alert.severity.toUpperCase()}] ${alert.title}`,
    html,
    text: `${alert.severity.toUpperCase()}: ${alert.title}\n\n${alert.message}`,
  });
}

/**
 * Send deletion notification email
 */
export async function sendDeletionNotification(
  email: string,
  deletionType: 'user' | 'admin' | 'system' | 'legal',
  gracePeriodEndsAt: Date
): Promise<boolean> {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #e74c3c;">Account Deletion Requested</h2>
      <p>Your ByeBut account has been scheduled for deletion.</p>
      <p><strong>Requested by:</strong> ${deletionType}</p>
      <p><strong>Deletion date:</strong> ${gracePeriodEndsAt.toISOString()}</p>
      <p style="background: #fff3cd; padding: 15px; border-radius: 5px; border-left: 4px solid #ffc107;">
        <strong>Action Required:</strong> If you did not request this deletion, please contact support immediately.
      </p>
      <p>You can cancel this deletion request before the grace period ends by contacting support.</p>
      <hr style="margin: 20px 0;">
      <p style="color: #666; font-size: 12px;">
        This is an automated email from ByeBut. Please do not reply.
      </p>
    </div>
  `;

  return sendEmail({
    to: email,
    subject: 'Your ByeBut Account Deletion Request',
    html,
    text: `Your ByeBut account has been scheduled for deletion on ${gracePeriodEndsAt.toISOString()}.`,
  });
}

/**
 * Send deletion cancellation email
 */
export async function sendDeletionCancellationEmail(
  email: string,
  reason?: string
): Promise<boolean> {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #27ae60;">Account Deletion Cancelled</h2>
      <p>Your ByeBut account deletion request has been cancelled.</p>
      ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
      <p style="background: #d4edda; padding: 15px; border-radius: 5px; border-left: 4px solid #28a745;">
        <strong>Your account is safe:</strong> Your data will not be deleted.
      </p>
      <p>If you did not cancel this request, please contact support immediately.</p>
      <hr style="margin: 20px 0;">
      <p style="color: #666; font-size: 12px;">
        This is an automated email from ByeBut. Please do not reply.
      </p>
    </div>
  `;

  return sendEmail({
    to: email,
    subject: 'Your ByeBut Account Deletion Cancelled',
    html,
    text: 'Your ByeBut account deletion request has been cancelled. Your data will not be deleted.',
  });
}

/**
 * Get severity color for HTML styling
 */
function getSeverityColor(severity: string): string {
  switch (severity.toLowerCase()) {
    case 'critical':
      return '#e74c3c';
    case 'error':
      return '#e67e22';
    case 'warning':
      return '#f39c12';
    case 'info':
      return '#3498db';
    default:
      return '#95a5a6';
  }
}