/**
 * ByeBut Backend - CO2 Tracker Routes
 *
 * CO2 calculation endpoints with proper validation and error handling.
 * Proxies calculations to Rust sidecar with fallback.
 *
 * Endpoints:
 *   POST /api/co2/calculate - Calculate CO2 avoided from reduced screen time
 */

import express, { Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { rustBridge } from '../index.js';

const router = express.Router();

/**
 * POST /api/co2/calculate
 * Calculate CO2 avoided from reduced screen time
 */
router.post(
  '/calculate',
  validateBody([
    rules.positiveNumber('screen_time_hours'),
    rules.enum('device_type', ['smartphone', 'tablet', 'laptop', 'desktop', 'server'], true),
    rules.number('energy_efficiency', false, 0, 1),
    rules.number('carbon_intensity', false, 0, 2),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { screen_time_hours, device_type, energy_efficiency, carbon_intensity } = req.body;

    // Call Rust sidecar (with fallback if unavailable)
    const result = await rustBridge.calculateCO2({
      screen_time_hours,
      device_type,
      energy_efficiency: energy_efficiency || 0.065, // Default for smartphone
      carbon_intensity: carbon_intensity || 0.5, // Default global avg
    });

    res.json(result);
  })
);

export default router;
