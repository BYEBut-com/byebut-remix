/**
 * Public API Authentication Middleware
 *
 * Validates API keys for Public API endpoints.
 * Checks that the organization has an eligible plan tier (enterprise, reseller, gov).
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Spec: .kiro/specs/monetization-revenue-streams/tasks.md §7.1
 */

import { Request, Response, NextFunction } from 'express';
import logger from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

// Constants
const API_KEY_HEADER = 'x-api-key';
const ELIGIBLE_TIERS = ['enterprise', 'reseller', 'gov'] as const;
const API_KEYS_TABLE = 'api_keys';

type PlanTier = 'enterprise' | 'reseller' | 'gov';

/**
 * Middleware that requires a valid API key.
 * Returns 401 if key is missing or invalid.
 * Returns 403 if the organization's plan tier is not eligible.
 *
 * Eligible plan tiers: enterprise, reseller, gov
 *
 * Attaches req.apiOrganization for downstream use.
 */
export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  const apiKey = Array.isArray(req.headers[API_KEY_HEADER])
    ? req.headers[API_KEY_HEADER][0]
    : req.headers[API_KEY_HEADER];

  if (!apiKey) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'API key required',
    });
    return;
  }

  validateApiKey(apiKey)
    .then((result) => {
      if (!result.valid) {
        res.status(401).json({
          error: 'UNAUTHORIZED',
          message: 'Invalid API key',
        });
        return;
      }

      if (!result.isEligible) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Plan tier not eligible for Public API access',
        });
        return;
      }

      // Attach organization info to request
      (req as any).apiOrganization = result.organization;
      next();
    })
    .catch((err) => {
      logger.error('[PublicApiAuth] API key validation error', {
        apiKey: apiKey.substring(0, 10) + '...',
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({
        error: 'INTERNAL_ERROR',
        message: 'Failed to validate API key',
      });
    });
}

/**
 * Validates an API key and checks plan tier eligibility.
 *
 * @param apiKey The API key to validate
 * @returns Object with valid, isEligible, and organization info
 */
async function validateApiKey(apiKey: string): Promise<{
  valid: boolean;
  isEligible: boolean;
  organization?: any;
}> {
  // Query api_keys table
  const { data: apiKeyRecord, error: apiKeyError } = await supabaseAdmin
    .from('api_keys')
    .select('*, organizations(*)')
    .eq('key', apiKey)
    .eq('is_active', true)
    .single();

  if (apiKeyError || !apiKeyRecord) {
    return { valid: false, isEligible: false };
  }

  // Check plan tier eligibility
  const planTier = apiKeyRecord.organizations?.plan_tier;
  const eligibleTiers = ['enterprise', 'reseller', 'gov'];
  const isEligible = eligibleTiers.includes(planTier);

  return {
    valid: true,
    isEligible,
    organization: apiKeyRecord.organizations,
  };
}
