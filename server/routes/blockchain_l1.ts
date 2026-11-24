import { Router, Request, Response } from 'express';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { extractJWT, authenticateUser } from '../middleware/auth.js';

// ============================================================================
// BLOCKCHAIN L1 EXTENDED SURFACE + ESG-ONCHAIN PROXY
// ============================================================================
// Generic authenticated proxy to the rust-sidecar extended L1 APIs:
//   /api/v1/blockchain-l1/*  → rust-sidecar/src/api/blockchain_l1.rs (~75 handlers)
//   /api/v1/esg-onchain/*    → rust-sidecar/src/api/blockchain_esg.rs (~17 handlers)
// Auth is required for the whole surface: it exposes key-management endpoints
// (HSM, MPC) and value-moving operations (swaps, marketplace, staking).
// ============================================================================

const PROXY_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE']);

function createProxyRouter(upstreamPrefix: string) {
  const router = Router();
  const rustBridge = new RustSidecarBridge();

  // Public transparency route: Value Anchor Index audit (Anti-Burns Pillar 4)
  router.get('/vai', async (_req: Request, res: Response) => {
    try {
      const data = await rustBridge.proxyRequest<unknown>('GET', `${upstreamPrefix}/vai`);
      return res.status(200).json(data);
    } catch (error: any) {
      const status = error?.response?.status;
      if (typeof status === 'number' && status >= 400 && status < 600) {
        return res.status(status).json(error?.response?.data ?? { error: 'upstream_error' });
      }
      return res.status(502).json({
        error: 'upstream_unavailable',
        message: error?.message || 'Blockchain L1 upstream unavailable',
      });
    }
  });

  // Public anchor verification: GET /anchor/{kind}/{ref_id} and
  // /anchor/verify/{hash} — read-only attestation proofs. No auth required:
  // the anchored hash IS the public proof.
  router.get('/anchor/*', async (req: Request, res: Response) => {
    try {
      const splat = (req.params as Record<string, string>)[0] ?? '';
      const data = await rustBridge.proxyRequest<unknown>(
        'GET',
        `${upstreamPrefix}/anchor/${splat}`
      );
      return res.status(200).json(data);
    } catch (error: any) {
      const status = error?.response?.status;
      if (typeof status === 'number' && status >= 400 && status < 600) {
        return res.status(status).json(error?.response?.data ?? { error: 'upstream_error' });
      }
      return res.status(502).json({
        error: 'upstream_unavailable',
        message: error?.message || 'Blockchain L1 upstream unavailable',
      });
    }
  });

  router.all('/*', extractJWT(), authenticateUser(), async (req: Request, res: Response) => {
    if (!PROXY_METHODS.has(req.method)) {
      return res.status(405).json({ error: 'method_not_allowed' });
    }
    try {
      const splat = (req.params as Record<string, string>)[0] ?? '';
      const upstream = `${upstreamPrefix}/${splat}`;
      const data = await rustBridge.proxyRequest<unknown>(
        req.method as 'GET' | 'POST' | 'PUT' | 'DELETE',
        upstream,
        req.method === 'GET' || req.method === 'DELETE' ? undefined : req.body
      );
      return res.status(200).json(data);
    } catch (error: any) {
      const status = error?.response?.status;
      if (typeof status === 'number' && status >= 400 && status < 600) {
        return res.status(status).json(error?.response?.data ?? { error: 'upstream_error' });
      }
      return res.status(502).json({
        error: 'upstream_unavailable',
        message: error?.message || 'Blockchain L1 upstream unavailable',
      });
    }
  });

  return router;
}

export const blockchainL1Routes = createProxyRouter('/api/v1/blockchain-l1');
export const blockchainEsgRoutes = createProxyRouter('/api/v1/esg-onchain');
