/**
 * ByeBut Backend - Notification Routes
 *
 * REST API endpoints for notification management:
 *  - POST /api/notifications/send - Send notification
 *  - GET /api/notifications/preferences - Get user preferences
 *  - PUT /api/notifications/preferences - Update user preferences
 *  - GET /api/notifications/history - Get notification history
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logger } from '../services/logger.js';
import {
  sendNotification,
  getUserNotificationPreferences,
  updateNotificationPreferences,
  sendConnectivityAlert,
  type Notification,
  type NotificationChannel,
  type NotificationPriority,
} from '../services/notifications.js';

const router = express.Router();

// ─── Send Notification ───────────────────────────────────────────────────────

/**
 * POST /api/notifications/send
 * Send notification through multiple channels
 */
router.post('/send', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const { channels, type, title, body, data, priority, scheduledFor } = req.body;
  const userId = req.user!.id;

  if (!channels || !type || !title || !body) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'channels, type, title, and body are required',
    });
    return;
  }

  const validChannels: NotificationChannel[] = ['email', 'slack', 'sms', 'in_app'];
  const invalidChannels = channels.filter((c: string) => !validChannels.includes(c as NotificationChannel));
  
  if (invalidChannels.length > 0) {
    res.status(400).json({
      error: 'INVALID_CHANNELS',
      message: `Invalid channels: ${invalidChannels.join(', ')}`,
    });
    return;
  }

  const validPriorities: NotificationPriority[] = ['low', 'normal', 'high', 'urgent'];
  if (priority && !validPriorities.includes(priority as NotificationPriority)) {
    res.status(400).json({
      error: 'INVALID_PRIORITY',
      message: `Invalid priority. Valid priorities: ${validPriorities.join(', ')}`,
    });
    return;
  }

  const notification: Notification = {
    userId,
    channels,
    type,
    title,
    body,
    data,
    priority: priority || 'normal',
    scheduledFor: scheduledFor ? new Date(scheduledFor) : undefined,
  };

  const results = await sendNotification(notification);

  res.json({
    success: true,
    notificationId: results.find(r => r.messageId)?.messageId,
    results,
    summary: {
      total: results.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
    },
  });
}));

// ─── Notification Preferences ─────────────────────────────────────────────────

/**
 * GET /api/notifications/preferences
 * Get user notification preferences
 */
router.get('/preferences', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const preferences = await getUserNotificationPreferences(userId);
  res.json(preferences);
}));

/**
 * PUT /api/notifications/preferences
 * Update user notification preferences
 */
router.put('/preferences', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const {
    emailEnabled,
    slackEnabled,
    smsEnabled,
    inAppEnabled,
    email,
    slackWebhookUrl,
    phoneNumber,
  } = req.body;

  const result = await updateNotificationPreferences(userId, {
    emailEnabled,
    slackEnabled,
    smsEnabled,
    inAppEnabled,
    email,
    slackWebhookUrl,
    phoneNumber,
  });

  if (result.success) {
    res.json({
      success: true,
      message: 'Preferences updated successfully',
    });
  } else {
    res.status(500).json({
      error: 'UPDATE_FAILED',
      message: result.error || 'Failed to update preferences',
    });
  }
}));

// ─── Notification History ─────────────────────────────────────────────────────

/**
 * GET /api/notifications/history
 * Get user notification history
 */
router.get('/history', requireAuth, asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const { limit = 50, offset = 0 } = req.query;

  // This would query the notifications table
  // For now, return a placeholder response
  res.json({
    notifications: [],
    total: 0,
    limit: parseInt(limit as string),
    offset: parseInt(offset as string),
  });
}));

// ─── Internal Service Endpoints ─────────────────────────────────────────────────

/**
 * POST /api/notifications/connectivity-alert
 * Internal endpoint for Rust backend to send connectivity alerts
 * Protected by API key for service-to-service communication
 */
router.post('/connectivity-alert', asyncHandler(async (req: Request, res: Response) => {
  // Verify API key for internal service communication
  const apiKey = req.headers['x-api-key'] as string;
  
  // SECURITY: INTERNAL_API_KEY must be set in environment (Railway secrets)
  const internalApiKey = process.env.INTERNAL_API_KEY;
  if (!internalApiKey) {
    logger.error('CRITICAL: INTERNAL_API_KEY not configured');
    res.status(500).json({ error: 'SERVER_ERROR', message: 'Internal API key not configured' });
    return;
  }
  
  if (apiKey !== internalApiKey) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Invalid or missing API key',
    });
    return;
  }

  const { 
    parentUserId, 
    parentEmail, 
    deviceName, 
    deviceId, 
    status, 
    lastSeen 
  } = req.body;

  if (!parentUserId || !parentEmail || !deviceName || !deviceId || !status) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'parentUserId, parentEmail, deviceName, deviceId, and status are required',
    });
    return;
  }

  const validStatuses = ['warning', 'critical', 'offline'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({
      error: 'INVALID_STATUS',
      message: `Invalid status. Valid statuses: ${validStatuses.join(', ')}`,
    });
    return;
  }

  try {
    const result = await sendConnectivityAlert(
      parentEmail,
      parentUserId,
      deviceName,
      deviceId,
      status,
      lastSeen ? new Date(lastSeen) : undefined
    );

    if (result.success) {
      res.json({
        success: true,
        message: 'Connectivity alert sent successfully',
        messageId: result.messageId,
      });
    } else {
      res.status(500).json({
        error: 'SEND_FAILED',
        message: result.error || 'Failed to send connectivity alert',
      });
    }
  } catch (error) {
    console.error('[Notifications] Connectivity alert error:', error);
    res.status(500).json({
      error: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : 'Failed to send connectivity alert',
    });
  }
}));

export default router;
