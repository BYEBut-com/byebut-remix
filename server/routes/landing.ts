/**
 * Landing page routes - Public endpoints for landing page metrics
 *
 * These routes serve as HTTP fallback for landing page data when WebSocket is unavailable.
 * All endpoints are public (no authentication required) as they serve aggregated system metrics.
 */

import { Router } from 'express';
import axios from 'axios';
import { logger } from '../services/logger.js';
import { RUST_SIDECAR_URL_CLEAN, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';

const router = Router();

const RUST_LANDING_API_URL = `${RUST_SIDECAR_URL_CLEAN}${SIDECAR_API_PATHS.LANDING}`;

/**
 * GET /api/landing/metrics
 *
 * Public endpoint to fetch current landing metrics (CO₂, families, hours, brotes).
 * Serves as HTTP fallback when WebSocket connection fails.
 */
router.get('/metrics', async (_req, res) => {
  try {
    const response = await axios.get(`${RUST_LANDING_API_URL}/metrics`, {
      timeout: 5000, // 5 second timeout
    });

    res.json(response.data);
  } catch (error) {
    logger.error('[Landing] Metrics unavailable', error);
    res.status(503).json({
      error: 'LANDING_METRICS_UNAVAILABLE',
      message: 'Las métricas de impacto no están disponibles temporalmente.',
    });
  }
});

/**
 * POST /api/landing/gamification
 *
 * Public endpoint to fetch gamification preview data.
 * Request body: { family_size?: number, region?: string }
 */
router.post('/gamification', async (req, res) => {
  try {
    const response = await axios.post(`${RUST_LANDING_API_URL}/gamification`, req.body, {
      timeout: 5000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    res.json(response.data);
  } catch (error) {
    logger.error('[Landing] Gamification preview unavailable', error);
    res.status(503).json({
      error: 'LANDING_GAMIFICATION_UNAVAILABLE',
      message: 'La vista previa no está disponible temporalmente.',
    });
  }
});

router.post('/esg-calculator', async (req, res) => {
  try {
    const response = await axios.post(`${RUST_LANDING_API_URL}/esg-calculator`, req.body, {
      timeout: 5000,
      headers: { 'Content-Type': 'application/json' },
    });

    res.json(response.data);
  } catch (error) {
    logger.error('[Landing] ESG calculation unavailable', error);
    res.status(503).json({
      error: 'LANDING_ESG_CALCULATION_UNAVAILABLE',
      message: 'La calculadora de impacto no está disponible temporalmente.',
    });
  }
});

/**
 * GET /api/landing/health
 *
 * Health check endpoint for landing services.
 * Returns status of Rust sidecar connection.
 */
router.get('/health', async (_req, res) => {
  try {
    await axios.get(`${RUST_LANDING_API_URL}/health`, {
      timeout: 3000,
    });

    res.json({
      status: 'healthy',
      rust_sidecar: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.warn('[Landing] Health check degraded', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(503).json({
      status: 'degraded',
      rust_sidecar: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
