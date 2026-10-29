import { Router, Request, Response } from 'express';
import axios from 'axios';
import { AuthenticatedRequest, authenticateUser, extractJWT } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const PREDICTION_SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

// POST /api/v1/marketplace/list
router.post(
  '/list',
  userRateLimiter,
  extractJWT(),
  authenticateUser(),
  async (req: Request, res: Response) => {
    try {
      const sellerId = (req as AuthenticatedRequest).user?.id;
      if (!sellerId) {
        return res
          .status(401)
          .json({ error: 'UNAUTHORIZED', message: 'Authenticated seller is required' });
      }

      const { credits_amount, price_usd_per_credit, co2_offset_tonnes } = req.body;
      const response = await axios.post(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/list`, {
        seller_id: sellerId,
        credits_amount,
        price_usd_per_credit,
        co2_offset_tonnes,
      });
      return res.status(201).json(response.data);
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      logger.error('CARBON_MARKETPLACE_LIST_FAILED', {
        error: error instanceof Error ? error.message : String(error),
      });
      return res.status(status || 502).json({
        error: 'Failed to create carbon listing',
      });
    }
  }
);

// POST /api/v1/marketplace/buy
router.post('/buy', async (_req: Request, res: Response) => {
  return res.status(501).json({
    error: 'SETTLEMENT_UNAVAILABLE',
    message:
      'Purchases are disabled until verified credit custody and payment settlement are integrated.',
  });
});

// GET /api/v1/marketplace/listings
router.get('/listings', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/listings`);
    return res.json(response.data);
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    logger.error('CARBON_MARKETPLACE_LISTINGS_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(status || 502).json({
      error: 'Failed to fetch carbon listings',
    });
  }
});

// GET /api/v1/marketplace/stats
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/stats`);
    return res.json(response.data);
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    logger.error('CARBON_MARKETPLACE_STATS_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(status || 502).json({
      error: 'Failed to fetch market stats',
    });
  }
});

// GET /api/v1/marketplace/health
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${PREDICTION_SIDECAR_URL}/api/v1/marketplace/health`);
    return res.json(response.data);
  } catch (error) {
    logger.error('CARBON_MARKETPLACE_HEALTH_FAILED', {
      error: error instanceof Error ? error.message : String(error),
    });
    return res.status(502).json({
      status: 'degraded',
      error: 'Prediction sidecar marketplace unreachable',
    });
  }
});

export default router;
