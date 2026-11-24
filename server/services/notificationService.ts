/**
 * Notification Service - Slack & Email Alerts
 *
 * Purpose:
 * - Send real-time alerts to Slack for critical system events
 * - Send email notifications for compliance and security alerts
 * - Integrate with Unified Monitoring Dashboard alert system
 *
 * Requirements: Fase 2 - Alertas reales para dashboard unificado
 */

import nodemailer from 'nodemailer';

interface SlackMessage {
  text: string;
  attachments?: Array<{
    color: string;
    title: string;
    text: string;
    fields?: Array<{
      title: string;
      value: string;
      short: boolean;
    }>;
    timestamp?: number;
  }>;
}

interface EmailNotification {
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface AlertConfig {
  slack: {
    enabled: boolean;
    webhookUrl: string;
    channel: string;
  };
  email: {
    enabled: boolean;
    smtpConfig: {
      host: string;
      port: number;
      secure: boolean;
      auth: {
        user: string;
        pass: string;
      };
    };
    recipients: string[];
  };
}

class NotificationService {
  private config: AlertConfig;

  constructor() {
    this.config = {
      slack: {
        enabled: process.env.SLACK_ENABLED === 'true',
        webhookUrl: process.env.SLACK_WEBHOOK_URL || '',
        channel: process.env.SLACK_CHANNEL || '#byebut-alerts',
      },
      email: {
        enabled: process.env.EMAIL_ENABLED === 'true',
        smtpConfig: {
          host: process.env.SMTP_HOST || 'smtp.gmail.com',
          port: parseInt(process.env.SMTP_PORT || '587'),
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: process.env.SMTP_USER || '',
            pass: process.env.SMTP_PASS || '',
          },
        },
        recipients: process.env.ALERT_RECIPIENTS?.split(',') || [],
      },
    };
  }

  /**
   * Send alert to Slack
   */
  async sendSlackAlert(
    severity: 'critical' | 'warning' | 'info',
    title: string,
    message: string,
    metadata?: Record<string, any>
  ): Promise<boolean> {
    if (!this.config.slack.enabled || !this.config.slack.webhookUrl) {
      console.log('[Notification] Slack notifications disabled or not configured');
      return false;
    }

    try {
      const color =
        severity === 'critical' ? 'danger' : severity === 'warning' ? 'warning' : 'good';

      const slackMessage: SlackMessage = {
        text: `🚨 ${severity.toUpperCase()}: ${title}`,
        attachments: [
          {
            color,
            title,
            text: message,
            fields: metadata
              ? Object.entries(metadata).map(([key, value]) => ({
                  title: key,
                  value: String(value),
                  short: true,
                }))
              : undefined,
            timestamp: Math.floor(Date.now() / 1000),
          },
        ],
      };

      const response = await fetch(this.config.slack.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(slackMessage),
      });

      if (!response.ok) {
        throw new Error(`Slack API error: ${response.statusText}`);
      }

      console.log(`[Notification] ✅ Slack alert sent: ${title}`);
      return true;
    } catch (error) {
      console.error('[Notification] ❌ Failed to send Slack alert:', error);
      return false;
    }
  }

  /**
   * Send email notification
   */
  async sendEmailAlert(
    subject: string,
    htmlContent: string,
    textContent: string
  ): Promise<boolean> {
    if (!this.config.email.enabled || this.config.email.recipients.length === 0) {
      console.log('[Notification] Email notifications disabled or no recipients');
      return false;
    }

    const { host, port, secure, auth } = this.config.email.smtpConfig;
    if (!auth.user || !auth.pass) {
      console.log('[Notification] Email SMTP credentials not configured (SMTP_USER/SMTP_PASS)');
      return false;
    }

    try {
      const transporter = nodemailer.createTransport({ host, port, secure, auth });
      await transporter.sendMail({
        from: auth.user,
        to: this.config.email.recipients.join(','),
        subject,
        html: htmlContent,
        text: textContent,
      });

      console.log(`[Notification] ✅ Email alert sent: ${subject}`);
      return true;
    } catch (error) {
      console.error('[Notification] ❌ Failed to send email alert:', error);
      return false;
    }
  }

  /**
   * Send monitoring alert (integrates with Unified Monitoring Dashboard)
   */
  async sendMonitoringAlert(
    alertType: 'health' | 'security' | 'compliance' | 'performance',
    severity: 'critical' | 'warning' | 'info',
    title: string,
    message: string,
    metadata?: Record<string, any>
  ): Promise<{ slack: boolean; email: boolean }> {
    const results: { slack: boolean; email: boolean } = {
      slack: false,
      email: false,
    };

    // Send to Slack for all alerts
    results.slack = await this.sendSlackAlert(severity, title, message, {
      ...metadata,
      alertType,
      timestamp: new Date().toISOString(),
    });

    // Send email only for critical alerts
    if (severity === 'critical') {
      const emailSubject = `[${alertType.toUpperCase()}] ${severity.toUpperCase()}: ${title}`;
      const emailHtml = `
        <h2>${title}</h2>
        <p><strong>Severity:</strong> ${severity}</p>
        <p><strong>Type:</strong> ${alertType}</p>
        <p><strong>Message:</strong> ${message}</p>
        ${metadata ? `<pre>${JSON.stringify(metadata, null, 2)}</pre>` : ''}
        <p><em>Timestamp: ${new Date().toISOString()}</em></p>
      `;
      const emailText = `
        ${title}
        Severity: ${severity}
        Type: ${alertType}
        Message: ${message}
        ${metadata ? JSON.stringify(metadata, null, 2) : ''}
        Timestamp: ${new Date().toISOString()}
      `;

      results.email = await this.sendEmailAlert(emailSubject, emailHtml, emailText);
    }

    return results;
  }

  /**
   * Test notification configuration
   */
  async testConfiguration(): Promise<{
    slack: { enabled: boolean; configured: boolean; testResult?: boolean };
    email: { enabled: boolean; configured: boolean; testResult?: boolean };
  }> {
    const results: {
      slack: { enabled: boolean; configured: boolean; testResult?: boolean };
      email: { enabled: boolean; configured: boolean; testResult?: boolean };
    } = {
      slack: {
        enabled: this.config.slack.enabled,
        configured: !!this.config.slack.webhookUrl,
      },
      email: {
        enabled: this.config.email.enabled,
        configured:
          this.config.email.recipients.length > 0 &&
          !!this.config.email.smtpConfig.auth.user &&
          !!this.config.email.smtpConfig.auth.pass,
      },
    };

    // Test Slack if configured
    if (results.slack.configured) {
      results.slack.testResult = await this.sendSlackAlert(
        'info',
        'Test Notification',
        'This is a test notification from ByeBut Monitoring System',
        { test: true }
      );
    }

    // Test Email if configured
    if (results.email.configured) {
      results.email.testResult = await this.sendEmailAlert(
        'Test Notification',
        '<h1>Test Email</h1><p>This is a test notification from ByeBut Monitoring System</p>',
        'Test Email - This is a test notification from ByeBut Monitoring System'
      );
    }

    return results;
  }

  /**
   * Get current configuration status
   */
  getConfigStatus(): {
    slack: { enabled: boolean; configured: boolean };
    email: { enabled: boolean; configured: boolean; recipientCount: number };
  } {
    return {
      slack: {
        enabled: this.config.slack.enabled,
        configured: !!this.config.slack.webhookUrl,
      },
      email: {
        enabled: this.config.email.enabled,
        configured:
          this.config.email.recipients.length > 0 &&
          !!this.config.email.smtpConfig.auth.user &&
          !!this.config.email.smtpConfig.auth.pass,
        recipientCount: this.config.email.recipients.length,
      },
    };
  }
}

// Export singleton instance
export const notificationService = new NotificationService();

// Export types for use in other modules
export type { SlackMessage, EmailNotification, AlertConfig };
