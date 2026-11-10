// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Automation Routes - Real-time metrics for autonomous development system
 *
 * Endpoints:
 * - GET /api/v1/automation/metrics - Get current automation metrics
 * - GET /api/v1/automation/thresholds - Get current learning thresholds
 * - POST /api/v1/automation/optimize - Trigger threshold optimization
 * - GET /api/v1/automation/healing/history - Get self-healing history
 * - GET /api/v1/automation/lessons - Get lessons learned
 * - GET /api/v1/automation/alerts - Get console alerts
 */

import { Router, Request, Response } from 'express';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { logger } from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
const rustBridge = new RustSidecarBridge();

/**
 * GET /api/v1/automation/metrics
 * Get current automation metrics
 */
router.get('/metrics', async (req: Request, res: Response) => {
  try {
    const response = await rustBridge.callRustFunction('get_automation_metrics', {});
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Failed to get automation metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve automation metrics',
    });
  }
});

/**
 * GET /api/v1/automation/thresholds
 * Get current learning thresholds
 */
router.get('/thresholds', async (req: Request, res: Response) => {
  try {
    const response = await rustBridge.callRustFunction('get_current_thresholds', {});
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Failed to get thresholds:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve thresholds',
    });
  }
});

/**
 * POST /api/v1/automation/optimize
 * Trigger threshold optimization
 */
router.post('/optimize', async (req: Request, res: Response) => {
  try {
    const response = await rustBridge.callRustFunction('optimize_thresholds', {});
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Failed to optimize thresholds:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to optimize thresholds',
    });
  }
});

/**
 * GET /api/v1/automation/healing/history
 * Get self-healing history
 */
router.get('/healing/history', async (req: Request, res: Response) => {
  try {
    const response = await rustBridge.callRustFunction('get_healing_history', {});
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Failed to get healing history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve healing history',
    });
  }
});

/**
 * GET /api/v1/automation/lessons
 * Get lessons learned
 */
router.get('/lessons', async (req: Request, res: Response) => {
  try {
    const failureType = req.query.type as string;
    const response = await rustBridge.callRustFunction('get_lessons_learned', {
      failure_type: failureType,
    });
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Failed to get lessons learned:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve lessons learned',
    });
  }
});

/**
 * GET /api/v1/automation/alerts
 * Get console alerts
 */
router.get('/alerts', async (req: Request, res: Response) => {
  try {
    const response = await rustBridge.callRustFunction('get_console_alerts', {});
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Failed to get console alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve console alerts',
    });
  }
});

/**
 * GET /api/v1/automation/statistics
 * Get comprehensive automation statistics
 */
router.get('/statistics', async (req: Request, res: Response) => {
  try {
    const [metrics, thresholds, healingStats, lessons] = await Promise.all([
      rustBridge.callRustFunction('get_automation_metrics', {}),
      rustBridge.callRustFunction('get_current_thresholds', {}),
      rustBridge.callRustFunction('get_healing_statistics', {}),
      rustBridge.callRustFunction('get_all_lessons', {}),
    ]);

    res.json({
      success: true,
      data: {
        metrics,
        thresholds,
        healing: healingStats,
        lessons: lessons,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error('Failed to get automation statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve automation statistics',
    });
  }
});

export default router;
