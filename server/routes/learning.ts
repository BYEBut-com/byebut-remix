/**
 * Auto-Learning System Routes
 * Endpoints for error detection, pattern analysis, and auto-fixes
 */

import { Router, Request, Response } from 'express';
import { autoLearningService } from '../services/autoLearningService.js';
import { requireAuth } from '../middleware/auth.js';
import logger from '../services/logger.js';

const router = Router();

router.use(requireAuth);

/**
 * POST /learning/errors/detect
 * Detect and log an error
 */
router.post('/errors/detect', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { error_type, severity, affected_modules, error_details } = req.body;

    if (!error_type || !severity || !affected_modules) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const pattern = await autoLearningService.detectError(
      error_type,
      severity,
      affected_modules,
      error_details || {},
      userId
    );

    if (!pattern) {
      return res.status(400).json({ error: 'Failed to detect error' });
    }

    res.status(201).json(pattern);
  } catch (error) {
    logger.error('Failed to detect error', { error });
    res.status(500).json({ error: 'Failed to detect error' });
  }

  return;
});

/**
 * GET /learning/feedback
 * Get learning suggestions for current user
 */
router.get('/feedback', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const limitQuery = req.query.limit as any;
    const limitStr: string = Array.isArray(limitQuery)
      ? limitQuery[0]
      : typeof limitQuery === 'string'
        ? limitQuery
        : '20';
    const limit = Math.min(parseInt(limitStr) || 20, 100);

    const feedback = await autoLearningService.getLearningFeedback(userId, limit);
    res.json(feedback);
  } catch (error) {
    logger.error('Failed to get feedback', { error });
    res.status(500).json({ error: 'Failed to get feedback' });
  }

  return;
});

/**
 * POST /learning/analyze
 * Analyze error patterns and generate suggestions
 */
router.post('/analyze', async (req: Request, res: Response) => {
  try {
    const suggestions = await autoLearningService.analyzeErrorPatterns();
    res.json({
      suggestions_count: suggestions.length,
      suggestions,
    });
  } catch (error) {
    logger.error('Failed to analyze patterns', { error });
    res.status(500).json({ error: 'Failed to analyze patterns' });
  }
});

/**
 * POST /learning/suggestions/:id/apply
 * Apply a suggestion (auto-fix)
 */
router.post('/suggestions/:id/apply', async (req: Request, res: Response) => {
  try {
    const { approved } = req.body;

    if (approved === undefined) {
      return res.status(400).json({ error: 'Missing approval status' });
    }

    const applied = await autoLearningService.applySuggestion(req.params.id as string, approved);

    res.json({
      applied,
      status: applied ? 'suggestion_applied' : 'suggestion_rejected',
    });
  } catch (error) {
    logger.error('Failed to apply suggestion', { error });
    res.status(500).json({ error: 'Failed to apply suggestion' });
  }

  return;
});

/**
 * GET /learning/metrics
 * Get system learning metrics
 */
router.get('/metrics', async (req: Request, res: Response) => {
  try {
    const metrics = await autoLearningService.getSystemMetrics();
    res.json(metrics);
  } catch (error) {
    logger.error('Failed to get metrics', { error });
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

/**
 * POST /learning/loop
 * Trigger a learning loop (periodic analysis)
 */
router.post('/loop', async (req: Request, res: Response) => {
  try {
    const result = await autoLearningService.triggerLearningLoop();
    res.json(result);
  } catch (error) {
    logger.error('Failed to trigger learning loop', { error });
    res.status(500).json({ error: 'Failed to trigger loop' });
  }
});

export default router;
