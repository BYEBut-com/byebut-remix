/**
 * ByeBut Backend - SSO Provider Routes
 *
 * REST API endpoints for SSO provider management:
 *  - GET /api/sso/providers - Get all provider statuses
 *  - GET /api/sso/providers/:provider - Get specific provider status
 *  - GET /api/sso/oauth-url - Generate OAuth URL for a provider
 *  - POST /api/sso/link - Link provider to user account
 *  - POST /api/sso/enterprise/configure - Configure enterprise SSO
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  getProviderStatus,
  getAllProviderStatuses,
  generateOAuthUrl,
  linkProviderToUser,
  configureEnterpriseSSO,
  type SSOProvider,
} from '../services/ssoProvider.js';

const router = express.Router();

/**
 * Rol del caller dentro de una organización.
 * Mismo criterio que organizationPeople.ts: 'owner' si es owner_id /
 * owner_user_id de la org; si no, el role de organization_members
 * (solo membresías aceptadas). Devuelve null si no pertenece.
 */
async function getOrgRole(orgId: string, userId: string): Promise<string | null> {
  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('owner_id, owner_user_id')
    .eq('id', orgId)
    .maybeSingle();
  if (!org) return null;
  if (org.owner_id === userId || org.owner_user_id === userId) return 'owner';
  const { data: member } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .maybeSingle();
  return member?.role ?? null;
}

// ─── Provider Status ────────────────────────────────────────────────────────

/**
 * GET /api/sso/providers
 * Get status of all supported SSO providers
 */
router.get(
  '/providers',
  asyncHandler(async (_req: Request, res: Response) => {
    const statuses = await getAllProviderStatuses();
    res.json({
      providers: statuses,
      total: statuses.length,
      enabled: statuses.filter((s) => s.enabled).length,
    });
  })
);

/**
 * GET /api/sso/providers/:provider
 * Get status of a specific SSO provider
 */
router.get(
  '/providers/:provider',
  asyncHandler(async (req: Request, res: Response) => {
    const provider = req.params.provider as SSOProvider;

    const validProviders: SSOProvider[] = [
      'google',
      'github',
      'azure',
      'okta',
      'keycloak',
      'gitlab',
      'bitbucket',
    ];
    if (!validProviders.includes(provider)) {
      res.status(400).json({
        error: 'INVALID_PROVIDER',
        message: `Invalid provider. Valid providers: ${validProviders.join(', ')}`,
      });
      return;
    }

    const status = await getProviderStatus(provider);
    res.json(status);
  })
);

// ─── OAuth URL Generation ─────────────────────────────────────────────────────

/**
 * GET /api/sso/oauth-url
 * Generate OAuth URL for a provider
 */
router.get(
  '/oauth-url',
  asyncHandler(async (req: Request, res: Response) => {
    const { provider, redirectTo, scopes, state } = req.query;

    if (!provider || typeof provider !== 'string') {
      res.status(400).json({
        error: 'MISSING_PROVIDER',
        message: 'provider query parameter is required',
      });
      return;
    }

    if (!redirectTo || typeof redirectTo !== 'string') {
      res.status(400).json({
        error: 'MISSING_REDIRECT',
        message: 'redirectTo query parameter is required',
      });
      return;
    }

    const validProviders: SSOProvider[] = [
      'google',
      'github',
      'azure',
      'okta',
      'keycloak',
      'gitlab',
      'bitbucket',
    ];
    if (!validProviders.includes(provider as SSOProvider)) {
      res.status(400).json({
        error: 'INVALID_PROVIDER',
        message: `Invalid provider. Valid providers: ${validProviders.join(', ')}`,
      });
      return;
    }

    const url = generateOAuthUrl(provider as SSOProvider, redirectTo, {
      scopes: scopes
        ? Array.isArray(scopes)
          ? (scopes as string[])
          : [scopes as string]
        : undefined,
      state: state as string | undefined,
    });

    res.json({
      provider,
      oauthUrl: url,
      redirectTo,
    });
  })
);

// ─── Provider Linking ───────────────────────────────────────────────────────

/**
 * POST /api/sso/link
 * Link an SSO provider to the authenticated user's account
 */
router.post(
  '/link',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { provider, providerUserId, providerEmail } = req.body;
    const userId = req.user!.id;

    if (!provider || !providerUserId || !providerEmail) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'provider, providerUserId, and providerEmail are required',
      });
      return;
    }

    const validProviders: SSOProvider[] = [
      'google',
      'github',
      'azure',
      'okta',
      'keycloak',
      'gitlab',
      'bitbucket',
    ];
    if (!validProviders.includes(provider as SSOProvider)) {
      res.status(400).json({
        error: 'INVALID_PROVIDER',
        message: `Invalid provider. Valid providers: ${validProviders.join(', ')}`,
      });
      return;
    }

    const result = await linkProviderToUser(
      userId,
      provider as SSOProvider,
      providerUserId,
      providerEmail
    );

    if (result.success) {
      res.json({
        success: true,
        message: `Successfully linked ${provider} to your account`,
      });
    } else {
      res.status(500).json({
        error: 'LINK_FAILED',
        message: result.error || 'Failed to link provider',
      });
    }
  })
);

// ─── Enterprise SSO Configuration ─────────────────────────────────────────────

/**
 * POST /api/sso/enterprise/configure
 * Configure enterprise SSO for an organization (requires admin role)
 */
router.post(
  '/enterprise/configure',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { organizationId, provider, clientId, clientSecret, domain, issuerUrl } = req.body;

    if (!organizationId || !provider || !clientId || !clientSecret) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'organizationId, provider, clientId, and clientSecret are required',
      });
      return;
    }

    const validProviders = ['azure', 'okta', 'keycloak'];
    if (!validProviders.includes(provider)) {
      res.status(400).json({
        error: 'INVALID_PROVIDER',
        message: `Invalid enterprise provider. Valid providers: ${validProviders.join(', ')}`,
      });
      return;
    }

    // Configurar SSO enterprise modifica la org: solo owner/admin de la
    // organización puede hacerlo (mismo criterio que organizationPeople.ts).
    const callerRole = await getOrgRole(organizationId, req.user!.id);
    if (callerRole !== 'owner' && callerRole !== 'admin') {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only organization owners or admins can configure enterprise SSO',
      });
      return;
    }

    const result = await configureEnterpriseSSO(organizationId, provider, {
      clientId,
      clientSecret,
      domain,
      issuerUrl,
    });

    if (result.success) {
      res.json({
        success: true,
        message: `Successfully configured ${provider} SSO for organization`,
      });
    } else {
      res.status(500).json({
        error: 'CONFIGURATION_FAILED',
        message: result.error || 'Failed to configure enterprise SSO',
      });
    }
  })
);

export default router;
