/**
 * Landing page routes - Public endpoints for landing page metrics
 * 
 * These routes serve as HTTP fallback for landing page data when WebSocket is unavailable.
 * All endpoints are public (no authentication required) as they serve aggregated system metrics.
 */

import { Router } from 'express';
import axios from 'axios';

const router = Router();

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';

/**
 * GET /api/landing/metrics
 * 
 * Public endpoint to fetch current landing metrics (CO₂, families, hours, brotes).
 * Serves as HTTP fallback when WebSocket connection fails.
 */
router.get('/metrics', async (req, res) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}/landing/metrics`, {
      timeout: 5000, // 5 second timeout
    });

    res.json(response.data);
  } catch (error) {
    // Fallback to simulated data if Rust sidecar is unavailable
    console.error('[Landing] Failed to fetch metrics from Rust sidecar:', error);
    
    const fallbackMetrics = {
      co2_kg: 18420.0,
      families: 2418,
      hours_off: 341200,
      brotes: 89600,
      timestamp: new Date().toISOString(),
      _fallback: true,
    };

    res.json(fallbackMetrics);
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
    const response = await axios.post(
      `${RUST_SIDECAR_URL}/landing/gamification`,
      req.body,
      {
        timeout: 5000,
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    res.json(response.data);
  } catch (error) {
    console.error('[Landing] Failed to fetch gamification data from Rust sidecar:', error);
    
    // Fallback to simulated gamification data
    const fallbackGamification = {
      current_xp: 1250,
      current_level: 3,
      streak_days: 7,
      habits_completed_today: 3,
      potential_co2_savings: 0.34, // kg for 4-person family
      _fallback: true,
    };

    res.json(fallbackGamification);
  }
});

/**
 * GET /api/landing/health
 * 
 * Health check endpoint for landing services.
 * Returns status of Rust sidecar connection.
 */
router.get('/health', async (req, res) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}/landing/metrics`, {
      timeout: 3000,
    });

    res.json({
      status: 'healthy',
      rust_sidecar: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.json({
      status: 'degraded',
      rust_sidecar: 'disconnected',
      timestamp: new Date().toISOString(),
      using_fallback: true,
    });
  }
});

export default router;