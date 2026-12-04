/**
 * Sovereign Identity Routes — /api/v1/identity/*
 *
 * Proxy autenticado hacia rust-sidecar /api/identity/* (DIDs soberanos,
 * personas, selective disclosure, ZK-SSO auth-requests, recovery Shamir +
 * escrow timelock, atestaciones web reales).
 *
 * Públicos (sin auth, solo cripto/verificación — no exponen datos de usuario):
 *  - POST /presentations/verify
 *  - GET  /auth-requests/:id        (status_url bearer-capability, como OID4VP)
 *
 * El resto requiere sesión; user_id siempre sale de req.user (nunca del body).
 */

import express, { Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js';
import {
  getIdentityBridge,
  IdentityApiError,
  IdentityTimeoutError,
  IdentityUnavailableError,
} from '../services/identityBridge.js';
import {
  createReclaimSession,
  handleProofCallback,
  handleCancelCallback,
  reclaimConfigured,
} from '../services/reclaimBridge.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// Rate limit simple en memoria para /attest/web: cada request dispara un
// fetch HTTPS saliente — cap de 10 por usuario por minuto.
const ATTEST_WINDOW_MS = 60_000;
const ATTEST_MAX_PER_WINDOW = 10;
const attestHits = new Map<string, number[]>();

function attestRateLimited(userId: string): boolean {
  const now = Date.now();
  const hits = (attestHits.get(userId) ?? []).filter((t) => now - t < ATTEST_WINDOW_MS);
  if (hits.length >= ATTEST_MAX_PER_WINDOW) {
    attestHits.set(userId, hits);
    return true;
  }
  hits.push(now);
  attestHits.set(userId, hits);
  // GC perezoso: evita crecimiento ilimitado del Map.
  if (attestHits.size > 1000) {
    for (const [k, v] of attestHits) {
      if (v.every((t) => now - t >= ATTEST_WINDOW_MS)) attestHits.delete(k);
    }
  }
  return false;
}

function mapBridgeError(error: unknown): never {
  if (error instanceof IdentityUnavailableError) {
    throw new BadRequestError('Identity service temporarily unavailable');
  }
  if (error instanceof IdentityTimeoutError) {
    throw new BadRequestError('Identity service timeout');
  }
  if (error instanceof IdentityApiError) {
    if (error.status === 404) {
      throw new BadRequestError(error.message || 'Identity resource not found');
    }
    throw new BadRequestError(error.message);
  }
  logger.error('[Identity] Unexpected bridge error:', error);
  throw error;
}

// ---------------------------------------------------------------------------
// Públicos
// ---------------------------------------------------------------------------

/** POST /api/v1/identity/presentations/verify — verificador público. */
router.post(
  '/presentations/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const { presentation } = req.body ?? {};
    if (!presentation) {
      throw new BadRequestError('presentation is required');
    }
    try {
      const result = await getIdentityBridge().verifyPresentation(presentation);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/auth-requests — relying party solicita claims (ZK-SSO). */
router.post(
  '/auth-requests',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { app_name, domain, required_claims } = req.body ?? {};
    if (!app_name || !domain || !Array.isArray(required_claims)) {
      throw new BadRequestError('app_name, domain and required_claims[] are required');
    }
    try {
      const result = await getIdentityBridge().createAuthRequest(
        app_name,
        domain,
        required_claims
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** GET /api/v1/identity/auth-requests/:id — polling de relying party. */
router.get(
  '/auth-requests/:id',
  asyncHandler(async (req: Request, res: Response) => {
    try {
      const result = await getIdentityBridge().getAuthRequest(String(req.params.id));
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

// ---------------------------------------------------------------------------
// Autenticados — user_id siempre = req.user.id
// ---------------------------------------------------------------------------

/** POST /api/v1/identity/setup — crea identidad soberana (una vez). */
router.post(
  '/setup',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { recovery } = req.body ?? {};
    try {
      const result = await getIdentityBridge().setupIdentity(
        req.user!.id,
        recovery ?? undefined
      );
      logger.info(`[Identity] Identity setup for user ${req.user!.id}`);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** GET /api/v1/identity/me — estado de identidad + personas. */
router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await getIdentityBridge().getIdentity(req.user!.id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** GET /api/v1/identity/me/did — DID document soberano del usuario. */
router.get(
  '/me/did',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await getIdentityBridge().getUserDid(req.user!.id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/me/personas — crea sub-identidad. */
router.post(
  '/me/personas',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { alias, purpose } = req.body ?? {};
    if (!alias || typeof alias !== 'string') {
      throw new BadRequestError('alias is required');
    }
    try {
      const result = await getIdentityBridge().createPersona(
        req.user!.id,
        alias,
        purpose
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** GET /api/v1/identity/me/personas — lista sub-identidades. */
router.get(
  '/me/personas',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await getIdentityBridge().listPersonas(req.user!.id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/me/presentations — selective disclosure. */
router.post(
  '/me/presentations',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { vc_id, disclosed_fields, domain, nonce } = req.body ?? {};
    if (!vc_id || !Array.isArray(disclosed_fields) || !domain) {
      throw new BadRequestError('vc_id, disclosed_fields[] and domain are required');
    }
    try {
      const result = await getIdentityBridge().createPresentation(
        req.user!.id,
        vc_id,
        disclosed_fields,
        domain,
        nonce
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/me/auth-requests/:id/respond — holder responde. */
router.post(
  '/me/auth-requests/:id/respond',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await getIdentityBridge().respondAuthRequest(
        String(req.params.id),
        req.user!.id
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/me/recovery/escrow — deposita shares con timelock. */
router.post(
  '/me/recovery/escrow',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { shares, delay_secs } = req.body ?? {};
    if (!Array.isArray(shares) || typeof delay_secs !== 'number') {
      throw new BadRequestError('shares[] and delay_secs are required');
    }
    try {
      const result = await getIdentityBridge().escrowShares(
        req.user!.id,
        shares,
        delay_secs
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/me/recovery/escrow/claim — reclama tras timelock. */
router.post(
  '/me/recovery/escrow/claim',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await getIdentityBridge().claimEscrow(req.user!.id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/recovery/reconstruct — reconstruye vault_seed. */
router.post(
  '/recovery/reconstruct',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { package: pkg, shares } = req.body ?? {};
    if (!pkg || !Array.isArray(shares)) {
      throw new BadRequestError('package and shares[] are required');
    }
    try {
      const result = await getIdentityBridge().reconstructVaultSeed(pkg, shares);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** GET /api/v1/identity/attest/templates — catálogo público de atestaciones. */
router.get(
  '/attest/templates',
  requireAuth,
  asyncHandler(async (_req: Request, res: Response) => {
    try {
      const result = await getIdentityBridge().attestTemplates();
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** POST /api/v1/identity/me/attest/web — atestación HTTPS real → VC. */
router.post(
  '/me/attest/web',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { template_id, params, issue_vc } = req.body ?? {};
    if (!template_id || typeof template_id !== 'string') {
      throw new BadRequestError('template_id is required');
    }
    if (attestRateLimited(req.user!.id)) {
      throw new BadRequestError('Rate limit excedido: máximo 10 atestaciones por minuto');
    }
    try {
      const result = await getIdentityBridge().attestWeb(
        req.user!.id,
        template_id,
        params && typeof params === 'object' ? params : {},
        issue_vc !== false
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

/** GET /api/v1/identity/me/attest/reclaim/status — config zkTLS disponible. */
router.get(
  '/me/attest/reclaim/status',
  requireAuth,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({
      success: true,
      data: {
        configured: reclaimConfigured(),
        provider: 'reclaim_protocol',
        note: reclaimConfigured()
          ? 'zkTLS vía Reclaim Protocol disponible'
          : 'Requiere RECLAIM_APP_ID + RECLAIM_APP_SECRET + URLs públicas (RECLAIM_CALLBACK_URL)',
      },
    });
  })
);

/** POST /api/v1/identity/me/attest/reclaim/session — inicia witness zkTLS. */
router.post(
  '/me/attest/reclaim/session',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { provider_id, params } = req.body ?? {};
    if (!provider_id || typeof provider_id !== 'string') {
      throw new BadRequestError('provider_id is required (UUID del provider en Reclaim)');
    }
    try {
      const result = await createReclaimSession(
        req.user!.id,
        provider_id,
        params && typeof params === 'object' ? params : undefined
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      if (error instanceof Error && error.message.includes('RECLAIM_APP')) {
        throw new BadRequestError(error.message);
      }
      logger.error('[Identity] reclaim session error:', error);
      throw new BadRequestError('No se pudo crear la sesión Reclaim');
    }
  })
);

/**
 * POST /api/v1/identity/reclaim/callback — callback PÚBLICO de Reclaim.
 * Recibe el proof firmado por los attestors, verifica con verifyProof y
 * emite la VC ZkTLSAttestation. La autenticidad la da el sessionId + la
 * verificación criptográfica del proof (no hay sesión de usuario acá).
 */
router.post(
  '/reclaim/callback',
  asyncHandler(async (req: Request, res: Response) => {
    const sessionId = req.header('x-reclaim-session-id');
    try {
      const verified = await handleProofCallback(sessionId, req.body);
      const vcResult = (await getIdentityBridge().issueReclaimVc(
        verified.user_id,
        verified.provider_id,
        verified.claims,
        verified.session_id,
        verified.proof_hash,
        verified.context
      )) as { credential?: { vc_id?: string } };

      logger.info(
        `[Identity] zkTLS attestation issued: session=${verified.session_id} provider=${verified.provider_id} vc=${vcResult?.credential?.vc_id ?? 'n/a'}`
      );
      res.status(200).json({
        success: true,
        data: {
          vc_id: vcResult?.credential?.vc_id ?? null,
          provider_id: verified.provider_id,
          proof_hash: verified.proof_hash,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'callback failed';
      logger.warn(`[Identity] reclaim callback rejected: ${message}`);
      // 200 siempre para no reintentar proofs inválidos; el detalle va en el body.
      res.status(200).json({ success: false, error: message });
    }
  })
);

/** POST /api/v1/identity/reclaim/cancel-callback — cancelación de Reclaim. */
router.post(
  '/reclaim/cancel-callback',
  asyncHandler(async (req: Request, res: Response) => {
    handleCancelCallback(req.header('x-reclaim-session-id'));
    res.status(200).json({ success: true });
  })
);

/** GET /api/v1/identity/health — health del módulo. */
router.get(
  '/health',
  asyncHandler(async (_req: Request, res: Response) => {
    try {
      const result = await getIdentityBridge().healthCheck();
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      mapBridgeError(error);
    }
  })
);

export default router;
