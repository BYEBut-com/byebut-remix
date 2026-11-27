/**
 * ByeBut Backend - Carbon Credits Routes
 *
 * REST API endpoints for carbon credit management:
 *  - GET /api/carbon/credits/search - Search available carbon credits
 *  - POST /api/carbon/credits/purchase - Purchase carbon credits
 *  - GET /api/carbon/savings/calculate - Calculate carbon savings
 *  - GET /api/carbon/esg/report - Generate ESG report
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  calculateCarbonSavings,
  purchaseCarbonCredits,
  searchAvailableCredits,
  generateESGReport,
  type CarbonRegistry,
} from '../services/carbonCredits.js';
import { assertOrgAccess } from '../services/carbonOrgReport.js';
import { resolveProviderApiKeys } from '../services/carbonProviderCredentials.js';

const router = express.Router();

// ─── Search Available Credits ─────────────────────────────────────────────────

/**
 * GET /api/carbon/credits/search
 * Search for available carbon credits across registries
 */
router.get(
  '/credits/search',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { registries, projectType, vintage, minQuantity, maxPrice, organizationId } = req.query;

    const validRegistries: CarbonRegistry[] = [
      'verra',
      'gold_standard',
      'climatetrade',
      'puro_earth',
    ];
    const requestedRegistries = registries
      ? Array.isArray(registries)
        ? (registries as CarbonRegistry[])
        : [registries as CarbonRegistry]
      : undefined;

    if (requestedRegistries) {
      const invalidRegistries = requestedRegistries.filter(
        (r) => !validRegistries.includes(r as CarbonRegistry)
      );
      if (invalidRegistries.length > 0) {
        res.status(400).json({
          error: 'INVALID_REGISTRIES',
          message: `Invalid registries: ${invalidRegistries.join(', ')}`,
        });
        return;
      }
    }

    // Si el caller es member de una org, sus credenciales de registry
    // (carbon_provider_credentials) tienen prioridad sobre las env vars.
    // Sin organizationId → comportamiento previo (solo env vars).
    let apiKeys: Record<string, string> | undefined;
    if (typeof organizationId === 'string' && organizationId) {
      const org = await assertOrgAccess(organizationId, req.user!.id);
      if (org) {
        const resolved = await resolveProviderApiKeys(organizationId);
        if (Object.keys(resolved).length > 0) apiKeys = resolved as Record<string, string>;
      }
    }

    const credits = await searchAvailableCredits({
      registries: requestedRegistries,
      projectType: projectType as string | undefined,
      vintage: vintage ? parseInt(vintage as string) : undefined,
      minQuantity: minQuantity ? parseInt(minQuantity as string) : undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice as string) : undefined,
      apiKeys,
    });

    res.json({
      credits,
      total: credits.length,
      totalTons: credits.reduce((sum, c) => sum + c.quantity, 0),
      totalPrice: credits.reduce((sum, c) => sum + c.quantity * c.pricePerTon, 0),
    });
  })
);

// ─── Purchase Credits ─────────────────────────────────────────────────────────

/**
 * POST /api/carbon/credits/purchase
 * Purchase carbon credits for an organization
 */
router.post(
  '/credits/purchase',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId, credits } = req.body;

    if (!organizationId || !credits || !Array.isArray(credits)) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'organizationId and credits array are required',
      });
      return;
    }

    const purchase = await purchaseCarbonCredits(organizationId, credits);

    res.json({
      success: true,
      purchase,
    });
  })
);

// ─── Calculate Carbon Savings ─────────────────────────────────────────────────

/**
 * GET /api/carbon/savings/calculate
 * Calculate carbon savings based on screen time reduction
 */
router.get(
  '/savings/calculate',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { deviceId, periodStart, periodEnd, region } = req.query;
    const userId = req.user!.id;

    if (!deviceId || !periodStart || !periodEnd) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'deviceId, periodStart, and periodEnd are required',
      });
      return;
    }

    const savings = await calculateCarbonSavings(
      userId,
      deviceId as string,
      new Date(periodStart as string),
      new Date(periodEnd as string),
      (region as string) || 'global'
    );

    res.json(savings);
  })
);

// ─── Generate ESG Report ─────────────────────────────────────────────────────

/**
 * GET /api/carbon/esg/report
 * Generate ESG report with carbon credit certification
 */
router.get(
  '/esg/report',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId, periodStart, periodEnd } = req.query;

    if (!organizationId || !periodStart || !periodEnd) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'organizationId, periodStart, and periodEnd are required',
      });
      return;
    }

    const report = await generateESGReport(
      organizationId as string,
      new Date(periodStart as string),
      new Date(periodEnd as string)
    );

    res.json(report);
  })
);

export default router;
