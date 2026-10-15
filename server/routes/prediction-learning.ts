/**
 * Prediction Learning Routes - Multi-Domain API
 * Endpoints for prediction learning with domain-specific metrics
 *
 * Bridges to Rust Sidecar Prediction Learning Engine
 */

import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import logger from '../services/logger.js';

const router = Router();

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';

router.use(requireAuth);

// ============ FEEDBACK ENDPOINTS ============

/**
 * POST /api/v1/predictions/feedback
 * Register prediction execution feedback (with domain support)
 */
router.post('/feedback', async (req: Request, res: Response) => {
  try {
    const {
      prediction_id,
      domain,
      predicted_impact,
      actual_impact,
      predicted_cost,
      actual_cost,
      predicted_time_hours,
      actual_time_hours,
      confidence_pct,
      was_successful,
      context,
    } = req.body;

    if (!prediction_id || !predicted_impact || !actual_impact) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prediction_id,
        domain, // NUEVO 2026-10-15: Domain support
        predicted_impact,
        actual_impact,
        predicted_cost,
        actual_cost,
        predicted_time_hours,
        actual_time_hours,
        confidence_pct,
        was_successful,
        context,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return res.status(response.status).json(error);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Feedback error:', error);
    res.status(500).json({ error: 'Failed to register feedback' });
  }
});

// ============ METRICS ENDPOINTS ============

/**
 * GET /api/v1/predictions/metrics
 * Get global accuracy metrics (average across all domains)
 */
router.get('/metrics', async (req: Request, res: Response) => {
  try {
    const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/metrics`);

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to get metrics' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Metrics error:', error);
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

/**
 * GET /api/v1/predictions/metrics/domain/:domain
 * Get accuracy metrics for a specific domain
 */
router.get('/metrics/domain/:domain', async (req: Request, res: Response) => {
  try {
    const { domain } = req.params;

    const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/metrics/domain/${domain}`);

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to get domain metrics' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Domain metrics error:', error);
    res.status(500).json({ error: 'Failed to get domain metrics' });
  }
});

/**
 * GET /api/v1/predictions/metrics/all-domains
 * Get accuracy metrics for all domains
 */
router.get('/metrics/all-domains', async (req: Request, res: Response) => {
  try {
    const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/metrics/all-domains`);

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to get all domain metrics' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] All domains metrics error:', error);
    res.status(500).json({ error: 'Failed to get all domain metrics' });
  }
});

// ============ TUNING ENDPOINTS ============

/**
 * POST /api/v1/predictions/tune
 * Auto-tune prediction thresholds
 */
router.post('/tune', async (req: Request, res: Response) => {
  try {
    const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/tune`, {
      method: 'POST',
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to auto-tune' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Auto-tune error:', error);
    res.status(500).json({ error: 'Failed to auto-tune' });
  }
});

/**
 * GET /api/v1/predictions/thresholds
 * Get learned thresholds
 */
router.get('/thresholds', async (req: Request, res: Response) => {
  try {
    const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/thresholds`);

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to get thresholds' });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    logger.error('[Prediction Learning] Thresholds error:', error);
    res.status(500).json({ error: 'Failed to get thresholds' });
  }
});

export default router;
