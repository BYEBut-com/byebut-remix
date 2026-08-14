/**
 * Alerting Service - Basic Error and Uptime Alerts
 * 
 * Provides basic alerting functionality for:
 * - Critical errors via Slack webhooks
 * - Email alerts for uptime monitoring
 * - Basic alert formatting and routing
 * 
 * Environment variables:
 * - SLACK_WEBHOOK_URL - Slack webhook for error alerts
 * - ALERT_EMAIL_FROM - From email address
 * - ALERT_EMAIL_TO - Comma-separated recipient emails
 */

import { logger } from './logger.js';

// Configuration
const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;
const ALERT_EMAIL_FROM = process.env.ALERT_EMAIL_FROM || 'alerts@byebut.com';
const ALERT_EMAIL_TO = process.env.ALERT_EMAIL_TO?.split(',') || [];

/**
 * Alert severity levels
 */
export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

/**
 * Alert interface
 */
export interface Alert {
  severity: AlertSeverity;
  title: string;
  message: string;
  service?: string;
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

/**
 * Send alert to Slack webhook
 */
export async function sendSlackAlert(alert: Alert): Promise<boolean> {
  if (!SLACK_WEBHOOK_URL) {
    logger.warn('Slack webhook not configured, skipping alert');
    return false;
  }

  try {
    const color = getSeverityColor(alert.severity);
    const emoji = getSeverityEmoji(alert.severity);

    const slackPayload = {
      attachments: [
        {
          color,
          blocks: [
            {
              type: 'header',
              text: {
                type: 'plain_text',
                text: `${emoji} ${alert.title}`,
              },
            },
            {
              type: 'section',
              fields: [
                {
                  type: 'mrkdwn',
                  text: `*Severity:*\n${alert.severity.toUpperCase()}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Service:*\n${alert.service || 'backend'}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Time:*\n${alert.timestamp.toISOString()}`,
                },
              ],
            },
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: `*Message:*\n${alert.message}`,
              },
            },
          ],
        },
      ],
    };

    const response = await fetch(SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(slackPayload),
    });

    if (!response.ok) {
      throw new Error(`Slack webhook returned ${response.status}`);
    }

    logger.info('Alert sent to Slack successfully', { title: alert.title });
    return true;
  } catch (error) {
    logger.error('Failed to send Slack alert', error);
    return false;
  }
}

/**
 * Send email alert (basic implementation)
 */
export async function sendEmailAlert(alert: Alert): Promise<boolean> {
  if (ALERT_EMAIL_TO.length === 0) {
    logger.warn('No alert email recipients configured, skipping email alert');
    return false;
  }

  try {
    // This is a basic implementation. In production, use a proper email service
    // like SendGrid, AWS SES, or similar
    logger.info('Email alert would be sent', {
      to: ALERT_EMAIL_TO,
      from: ALERT_EMAIL_FROM,
      subject: `[${alert.severity.toUpperCase()}] ${alert.title}`,
    });

    // TODO: Implement actual email sending using SendGrid or similar
    // const emailService = await import('./emailService');
    // await emailService.sendAlertEmail(alert);

    return true;
  } catch (error) {
    logger.error('Failed to send email alert', error);
    return false;
  }
}

/**
 * Send alert through multiple channels
 */
export async function sendAlert(alert: Alert): Promise<void> {
  logger.info('Sending alert', { 
    severity: alert.severity, 
    title: alert.title 
  });

  // Send to Slack for real-time notifications
  await sendSlackAlert(alert);

  // Send email for critical alerts
  if (alert.severity === AlertSeverity.CRITICAL || alert.severity === AlertSeverity.ERROR) {
    await sendEmailAlert(alert);
  }
}

/**
 * Send critical error alert
 */
export async function alertCriticalError(
  title: string, 
  message: string, 
  metadata?: Record<string, unknown>
): Promise<void> {
  await sendAlert({
    severity: AlertSeverity.CRITICAL,
    title,
    message,
    service: 'backend',
    timestamp: new Date(),
    metadata,
  });
}

/**
 * Send error alert
 */
export async function alertError(
  title: string, 
  message: string, 
  metadata?: Record<string, unknown>
): Promise<void> {
  await sendAlert({
    severity: AlertSeverity.ERROR,
    title,
    message,
    service: 'backend',
    timestamp: new Date(),
    metadata,
  });
}

/**
 * Send warning alert
 */
export async function alertWarning(
  title: string, 
  message: string, 
  metadata?: Record<string, unknown>
): Promise<void> {
  await sendAlert({
    severity: AlertSeverity.WARNING,
    title,
    message,
    service: 'backend',
    timestamp: new Date(),
    metadata,
  });
}

/**
 * Send uptime/deployment alert
 */
export async function alertUptime(
  status: 'up' | 'down' | 'degraded',
  service: string,
  message: string
): Promise<void> {
  const severity = status === 'down' ? AlertSeverity.CRITICAL : 
                  status === 'degraded' ? AlertSeverity.WARNING : 
                  AlertSeverity.INFO;

  await sendAlert({
    severity,
    title: `Service ${status.toUpperCase()}: ${service}`,
    message,
    service,
    timestamp: new Date(),
  });
}

/**
 * Get color for Slack message based on severity
 */
function getSeverityColor(severity: AlertSeverity): string {
  switch (severity) {
    case AlertSeverity.CRITICAL:
      return '#FF0000'; // Red
    case AlertSeverity.ERROR:
      return '#FF6600'; // Orange
    case AlertSeverity.WARNING:
      return '#FFCC00'; // Yellow
    case AlertSeverity.INFO:
      return '#36A64F'; // Green
    default:
      return '#CCCCCC'; // Gray
  }
}

/**
 * Get emoji for alert based on severity
 */
function getSeverityEmoji(severity: AlertSeverity): string {
  switch (severity) {
    case AlertSeverity.CRITICAL:
      return '🚨';
    case AlertSeverity.ERROR:
      return '❌';
    case AlertSeverity.WARNING:
      return '⚠️';
    case AlertSeverity.INFO:
      return 'ℹ️';
    default:
      return '📋';
  }
}