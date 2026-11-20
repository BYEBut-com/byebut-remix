/**
 * Prediction Markets Routes
 * Endpoints for managing prediction markets and user bets
 */

import { Router, Request, Response } from 'express';
import { predictionMarketService } from '../services/predictionMarketService.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import logger from '../services/logger.js';

const router = Router();

router.use(requireAuth);

// Real-money prediction markets are a regulated activity (gambling / event
// contracts depending on jurisdiction). Bets stay DISABLED until legal review
// clears them: set PREDICTION_MARKET_BETS_ENABLED=on explicitly.
const BETS_ENABLED = process.env.PREDICTION_MARKET_BETS_ENABLED === 'on';

function betsGate(_req: Request, res: Response, next: () => void): void {
  if (!BETS_ENABLED) {
    res.status(403).json({
      error: 'prediction_market_unavailable',
      message:
        'Los mercados de predicción con dinero real están deshabilitados ' +
        'pendiente de revisión legal (licencias de gaming/event contracts por ' +
        'jurisdicción, KYC y términos de riesgo). Contactá a soporte para más info.',
    });
    return;
  }
  next();
}

// ============ MARKET MANAGEMENT ============

/**
 * POST /predictions/markets
 * Create a new prediction market
 */
router.post('/markets', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { title, description, category, initialOdds } = req.body;

    if (!title || !category) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const market = await predictionMarketService.createMarket(
      title,
      description,
      category,
      initialOdds
    );
    res.status(201).json(market);
  } catch (error) {
    logger.error('Failed to create market', { error });
    res.status(500).json({ error: 'Failed to create market' });
  }

  return;
});

/**
 * GET /predictions/markets
 * Get all active prediction markets
 */
router.get('/markets', async (req: Request, res: Response) => {
  try {
    const limitQuery = req.query.limit as any;
    const limitStr: string = Array.isArray(limitQuery)
      ? limitQuery[0]
      : typeof limitQuery === 'string'
        ? limitQuery
        : '50';
    const limit = Math.min(parseInt(limitStr) || 50, 100);
    const markets = await predictionMarketService.getAllActiveMarkets(limit);
    res.json(markets);
  } catch (error) {
    logger.error('Failed to get markets', { error });
    res.status(500).json({ error: 'Failed to get markets' });
  }
});

/**
 * GET /predictions/markets/:id
 * Get a specific market
 */
router.get('/markets/:id', async (req: Request, res: Response) => {
  try {
    const market = await predictionMarketService.getMarket(req.params.id as string);

    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    res.json(market);
  } catch (error) {
    logger.error('Failed to get market', { error });
    res.status(500).json({ error: 'Failed to get market' });
  }

  return;
});

/**
 * GET /predictions/markets/:id/odds
 * Get current odds for a market
 */
router.get('/markets/:id/odds', async (req: Request, res: Response) => {
  try {
    const odds = await predictionMarketService.getMarketOdds(req.params.id as string);
    res.json({ odds });
  } catch (error) {
    logger.error('Failed to get odds', { error });
    res.status(500).json({ error: 'Failed to get odds' });
  }
});

/**
 * GET /predictions/markets/:id/odds-history
 * Get odds history (for charting)
 */
router.get('/markets/:id/odds-history', async (req: Request, res: Response) => {
  try {
    const history = predictionMarketService.getOddsHistory(req.params.id as string);
    res.json(history);
  } catch (error) {
    logger.error('Failed to get odds history', { error });
    res.status(500).json({ error: 'Failed to get odds history' });
  }
});

// ============ BETTING ============

/**
 * POST /predictions/bets
 * Place a bet on a market
 */
router.post('/bets', betsGate, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { market_id, bet_type, amount_usd } = req.body;

    if (!market_id || !bet_type || !amount_usd) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (amount_usd <= 0) {
      return res.status(400).json({ error: 'Amount must be positive' });
    }

    const bet = await predictionMarketService.placeBet(market_id, userId, bet_type, amount_usd);
    res.status(201).json(bet);
  } catch (error) {
    logger.error('Failed to place bet', { error });
    res.status(500).json({ error: 'Failed to place bet' });
  }

  return;
});

/**
 * GET /predictions/bets
 * Get all bets for current user
 */
router.get('/bets', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const bets = await predictionMarketService.getUserBets(userId);
    res.json(bets);
  } catch (error) {
    logger.error('Failed to get user bets', { error });
    res.status(500).json({ error: 'Failed to get user bets' });
  }

  return;
});

/**
 * GET /predictions/roi
 * Get user's ROI
 */
router.get('/roi', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const roi = await predictionMarketService.calculateUserROI(userId);
    res.json(roi);
  } catch (error) {
    logger.error('Failed to calculate ROI', { error });
    res.status(500).json({ error: 'Failed to calculate ROI' });
  }

  return;
});

// ============ MARKET RESOLUTION ============

/**
 * POST /predictions/markets/:id/resolve
 * Resolve a market (admin only)
 */
router.post('/markets/:id/resolve', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { resolution } = req.body;

    if (!resolution || !['yes', 'no'].includes(resolution)) {
      return res.status(400).json({ error: 'Invalid resolution' });
    }

    const market = await predictionMarketService.resolveMarket(req.params.id as string, resolution);
    res.json(market);
  } catch (error) {
    logger.error('Failed to resolve market', { error });
    res.status(500).json({ error: 'Failed to resolve market' });
  }

  return;
});

export default router;
