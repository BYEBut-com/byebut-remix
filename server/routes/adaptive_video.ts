import { Router, Request, Response } from 'express';
import axios from 'axios';
import { extractJWT, authenticateUser } from '../middleware/auth.js';

const router = Router();
const MEDIA_SIDECAR_URL = process.env.RUST_MEDIA_SIDECAR_URL || 'http://127.0.0.1:8083';

// rust-media-sidecar exige x-sidecar-key en todas las rutas /api/v1/*
// (mismo contrato que rustBridge.proxyRequest). Sin el header el sidecar
// responde 401 y el proxy devolvía 502 "unreachable" — bug 2026-12-13.
const sidecarHeaders = (): Record<string, string> => {
  const key = process.env.SIDECAR_API_KEY;
  return key ? { 'x-sidecar-key': key } : {};
};

// POST /api/v1/media/adaptive/generate
router.post('/generate', extractJWT(), authenticateUser(), async (req: Request, res: Response) => {
  try {
    const response = await axios.post(
      `${MEDIA_SIDECAR_URL}/api/v1/media/adaptive/generate`,
      req.body,
      { headers: sidecarHeaders(), timeout: 120_000 }
    );
    return res.json(response.data);
  } catch (error: any) {
    console.error('[Adaptive Video Proxy] Error in generate:', error.message);
    return res.status(error.response?.status || 502).json({
      error: 'Failed to trigger adaptive video generation',
      details: error.message,
    });
  }
});

// GET /api/v1/media/adaptive/jobs
router.get('/jobs', extractJWT(), authenticateUser(), async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${MEDIA_SIDECAR_URL}/api/v1/media/adaptive/jobs`, {
      headers: sidecarHeaders(),
      timeout: 15_000,
    });
    return res.json(response.data);
  } catch (error: any) {
    return res.status(error.response?.status || 502).json({
      error: 'Failed to fetch adaptive video jobs',
      details: error.message,
    });
  }
});

// GET /api/v1/media/adaptive/health
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${MEDIA_SIDECAR_URL}/api/v1/media/adaptive/health`, {
      headers: sidecarHeaders(),
      timeout: 10_000,
    });
    return res.json(response.data);
  } catch (error: any) {
    return res.status(502).json({
      status: 'degraded',
      error: 'Media sidecar adaptive video unreachable',
      details: error.message,
    });
  }
});

export default router;
