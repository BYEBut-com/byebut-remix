import { Router, Request, Response } from 'express';
import axios from 'axios';
import { userRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const CORE_SIDECAR_URL = process.env.RUST_SIDECAR_CORE_URL || 'http://127.0.0.1:8080';

// POST /api/v1/zkp/verify
router.post('/verify', userRateLimiter, async (req: Request, res: Response) => {
  try {
    const { proof } = req.body;
    if (!proof) {
      return res.status(400).json({ error: 'proof object is required' });
    }
    const response = await axios.post(`${CORE_SIDECAR_URL}/api/v1/zkp/verify`, { proof });
    return res.json(response.data);
  } catch (error: any) {
    console.error('[ZKP Proxy] Error in verify:', error.message);
    return res.status(error.response?.status || 502).json({
      error: 'Failed to verify ZKP with core sidecar',
      details: error.message,
    });
  }
});

// GET /api/v1/zkp/health
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${CORE_SIDECAR_URL}/api/v1/zkp/health`);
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
