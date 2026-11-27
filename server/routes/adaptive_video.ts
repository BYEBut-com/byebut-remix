import { Router, Request, Response } from 'express';
import axios from 'axios';
import { extractJWT, authenticateUser } from '../middleware/auth.js';

const router = Router();
const MEDIA_SIDECAR_URL = process.env.RUST_MEDIA_SIDECAR_URL || 'http://127.0.0.1:8083';

// POST /api/v1/media/adaptive/generate
router.post('/generate', extractJWT(), authenticateUser(), async (req: Request, res: Response) => {
  try {
    const response = await axios.post(
      `${MEDIA_SIDECAR_URL}/api/v1/media/adaptive/generate`,
      req.body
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
    const response = await axios.get(`${MEDIA_SIDECAR_URL}/api/v1/media/adaptive/jobs`);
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
    const response = await axios.get(`${MEDIA_SIDECAR_URL}/api/v1/media/adaptive/health`);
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
