/**
 * Notification Routes - Real-time Alert System
 *
 * Purpose:
 * - REST API for sending real-time alerts from Unified Monitoring Dashboard
 * - Integration with Slack and Email notification services
 * - Alert configuration management
 *
 * Requirements: Fase 2 - Notificaciones reales para dashboard unificado
 */

import { Router, Request, Response } from 'express';
import { notificationService } from '../services/notificationService.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

// ============================================
// POST /api/notifications/send
// Send a monitoring alert
// ============================================

router.post('/send', async (req: Request, res: Response) => {
  try {
    const { alertType, severity, title, message, metadata } = req.body;

    // Validate required fields
    if (!alertType || !severity || !title || !message) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: alertType, severity, title, message',
      });
    }

    // Validate alert type
    const validAlertTypes = ['health', 'security', 'compliance', 'performance'];
    if (!validAlertTypes.includes(alertType)) {
      return res.status(400).json({
        success: false,
        error: `Invalid alertType. Must be one of: ${validAlertTypes.join(', ')}`,
      });
    }

    // Validate severity
    const validSeverities = ['critical', 'warning', 'info'];
    if (!validSeverities.includes(severity)) {
      return res.status(400).json({
        success: false,
        error: `Invalid severity. Must be one of: ${validSeverities.join(', ')}`,
      });
    }

    // Send the alert
    const results = await notificationService.sendMonitoringAlert(
      alertType,
      severity,
      title,
      message,
      metadata
    );

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      alert: {
        alertType,
        severity,
        title,
        message,
        metadata,
      },
      delivery: {
        slack: results.slack,
        email: results.email,
      },
    });
  } catch (error: any) {
    console.error('[Notifications] ❌ Error sending alert:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }

  return;
});

// ============================================
// GET /api/notifications/config
// Get notification configuration status
// ============================================

router.get('/config', (req: Request, res: Response) => {
  try {
    const configStatus = notificationService.getConfigStatus();

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      config: configStatus,
    });
  } catch (error: any) {
    console.error('[Notifications] ❌ Error getting config:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// POST /api/notifications/test
// Test notification configuration
// ============================================

router.post('/test', async (req: Request, res: Response) => {
  try {
    const testResults = await notificationService.testConfiguration();

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      testResults,
    });
  } catch (error: any) {
    console.error('[Notifications] ❌ Error testing configuration:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// POST /api/notifications/slack
// Send Slack-only notification
// ============================================

router.post('/slack', async (req: Request, res: Response) => {
  try {
    const { severity, title, message, metadata } = req.body;

    if (!severity || !title || !message) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: severity, title, message',
      });
    }

    const result = await notificationService.sendSlackAlert(severity, title, message, metadata);

    res.json({
      success: result,
      timestamp: new Date().toISOString(),
      delivery: {
        slack: result,
      },
    });
  } catch (error: any) {
    console.error('[Notifications] ❌ Error sending Slack notification:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }

  return;
});

// ============================================
// POST /api/notifications/email
// Send email-only notification
// ============================================

router.post('/email', async (req: Request, res: Response) => {
  try {
    const { subject, html, text } = req.body;

    if (!subject || !html || !text) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: subject, html, text',
      });
    }

    const result = await notificationService.sendEmailAlert(subject, html, text);

    res.json({
      success: result,
      timestamp: new Date().toISOString(),
      delivery: {
        email: result,
      },
    });
  } catch (error: any) {
    console.error('[Notifications] ❌ Error sending email notification:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }

  return;
});

export default router;
