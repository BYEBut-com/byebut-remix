import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const GAME_DEV_URL = process.env.RUST_GAME_DEV_SIDECAR_URL || 'http://127.0.0.1:8090';
const SIDECAR_KEY = process.env.SIDECAR_API_KEY || '';

async function proxyToGameDev(path: string, req: Request, res: Response) {
  try {
    const url = `${GAME_DEV_URL}${path}`;
    const response = await fetch(url, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        'X-Sidecar-Key': SIDECAR_KEY,
      },
      body: req.method !== 'GET' ? JSON.stringify(req.body) : undefined,
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    console.error('Casino floor proxy error:', error);
    res.status(500).json({ error: 'Casino floor sidecar error' });
  }
}

// GET /api/v1/game-dev/floor — estado del casino floor
router.get('/floor', requireAuth, async (req, res) => {
  await proxyToGameDev('/api/v1/game-dev/floor', req, res);
});

export default router;
