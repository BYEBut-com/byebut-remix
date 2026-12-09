import { Router, Request, Response } from 'express';
import axios from 'axios';
import { userRateLimiter } from '../middleware/rateLimiter.js';
import { extractJWT, authenticateUser } from '../middleware/auth.js';

const router = Router();
const CORE_SIDECAR_URL = process.env.RUST_SIDECAR_CORE_URL || 'http://127.0.0.1:8091';
// rust-sidecar-core exige x-sidecar-key en todas las rutas no-health cuando
// SIDECAR_API_KEY está configurada (mismo contrato que RustSidecarBridge).
const SIDECAR_HEADERS = {
  ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
};

// POST /api/v1/zkp/verify
router.post('/verify', userRateLimiter, async (req: Request, res: Response) => {
  try {
    const { proof } = req.body;
    if (!proof) {
      return res.status(400).json({ error: 'proof object is required' });
    }
    const response = await axios.post(
      `${CORE_SIDECAR_URL}/api/v1/zkp/verify`,
      { proof },
      { headers: SIDECAR_HEADERS }
    );
    return res.json(response.data);
  } catch (error: any) {
    console.error('[ZKP Proxy] Error in verify:', error.message);
    return res.status(error.response?.status || 502).json({
      error: 'Failed to verify ZKP with core sidecar',
      details: error.message,
    });
  }
});

// POST /api/v1/zkp/relay-auth (Pilar 2: ZKP Auth para Blind Relay)
// Emite sesiones de relay: exige usuario autenticado (antes era público con solo rate-limit).
router.post(
  '/relay-auth',
  extractJWT(),
  authenticateUser(),
  userRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { proof, session_nonce } = req.body;
      if (!proof) {
        return res.status(400).json({ error: 'proof object is required' });
      }
      const response = await axios.post(
        `${CORE_SIDECAR_URL}/api/v1/zkp/relay-auth`,
        {
          proof,
          session_nonce: session_nonce || '',
        },
        { headers: SIDECAR_HEADERS }
      );
      return res.json(response.data);
    } catch (error: any) {
      console.error('[ZKP Proxy] Error in relay-auth:', error.message);
      return res.status(error.response?.status || 502).json(
        error.response?.data || {
          error: 'Failed to authenticate relay session with core sidecar',
          details: error.message,
        }
      );
    }
  }
);

// GET /api/v1/zkp/relay-auth/health
router.get('/relay-auth/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${CORE_SIDECAR_URL}/api/v1/zkp/relay-auth/health`, {
      headers: SIDECAR_HEADERS,
    });
    return res.json(response.data);
  } catch (error: any) {
    return res.status(502).json({
      status: 'degraded',
      error: 'Core sidecar unreachable',
      details: error.message,
    });
  }
});

// GET /api/v1/zkp/health
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${CORE_SIDECAR_URL}/api/v1/zkp/health`, {
      headers: SIDECAR_HEADERS,
    });
    return res.json(response.data);
  } catch (error: any) {
    return res.status(502).json({
      status: 'degraded',
      error: 'Core sidecar unreachable',
      details: error.message,
    });
  }
});

export default router;
