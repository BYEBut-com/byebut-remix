/**
 * Prediction Markets Service
 * Manages energy discovery prediction markets with odds calculation,
 * market creation, and settlement logic
 */

import { pool } from './dbPool.js';
import logger from './logger.js';
import { z } from 'zod';

// ============ TYPES & SCHEMAS ============

export const PredictionMarketSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(255),
  description: z.string().optional(),
  category: z.enum(['energy_source', 'efficiency_gain', 'cost_reduction', 'market_penetration']),
  current_odds: z.number().min(0).max(1),
  volume_usd: z.number().min(0),
  created_at: z.date(),
  resolved_at: z.date().nullable(),
  resolution: z.enum(['yes', 'no', 'ambiguous']).nullable(),
  status: z.enum(['active', 'resolved', 'cancelled']),
});

export const MarketBetSchema = z.object({
  id: z.string().uuid(),
  market_id: z.string().uuid(),
  user_id: z.string().uuid(),
  bet_type: z.enum(['yes', 'no']),
  amount_usd: z.number().positive(),
  odds_at_bet: z.number().min(0).max(1),
  potential_payout: z.number().positive(),
  created_at: z.date(),
  resolved: z.boolean(),
  payout_amount: z.number().min(0).nullable(),
});

export type PredictionMarket = z.infer<typeof PredictionMarketSchema>;
export type MarketBet = z.infer<typeof MarketBetSchema>;

interface OddsUpdate {
  timestamp: number;
  odds: number;
  volume_change: number;
}

// ============ PREDICTION MARKET SERVICE ============

class PredictionMarketService {
  private oddsHistoryMap = new Map<string, OddsUpdate[]>();
  private readonly MAX_HISTORY_SIZE = 1000;

  /**
   * Create a new prediction market
   */
  async createMarket(
    title: string,
    description: string,
    category: PredictionMarket['category'],
    initialOdds: number = 0.5
  ): Promise<PredictionMarket> {
    try {
      const query = `
        INSERT INTO prediction_markets 
        (title, description, category, current_odds, volume_usd, status, created_at)
        VALUES ($1, $2, $3, $4, $5, 'active', NOW())
        RETURNING *;
      `;

      const result = await pool.query(query, [title, description, category, initialOdds, 0]);
      const market = result.rows[0];

      // Initialize odds history
      this.oddsHistoryMap.set(market.id, [
        {
          timestamp: Date.now(),
          odds: initialOdds,
          volume_change: 0,
        },
      ]);

      logger.info(`Prediction market created: ${market.id}`, { market });
      return market;
    } catch (error) {
      logger.error('Failed to create prediction market', { error });
      throw error;
    }
  }

  /**
   * Place a bet on a market
   */
  async placeBet(
    marketId: string,
    userId: string,
    betType: 'yes' | 'no',
    amountUsd: number
  ): Promise<MarketBet> {
    try {
      // Fetch current market
      const market = await this.getMarket(marketId);
      if (!market || market.status !== 'active') {
        throw new Error('Market is not active');
      }

      // Calculate potential payout
      const odds = market.current_odds;
      const potentialPayout =
        betType === 'yes' ? amountUsd * (1 / odds) : amountUsd * (1 / (1 - odds));

      const query = `
        INSERT INTO market_bets 
        (market_id, user_id, bet_type, amount_usd, odds_at_bet, potential_payout, created_at, resolved)
        VALUES ($1, $2, $3, $4, $5, $6, NOW(), false)
        RETURNING *;
      `;

      const result = await pool.query(query, [
        marketId,
        userId,
        betType,
        amountUsd,
        odds,
        potentialPayout,
      ]);
      const bet = result.rows[0];

      // Update market volume
      await this.updateMarketVolume(marketId, amountUsd);

      // Update odds based on bet flow
      await this.updateOddsFromBetFlow(marketId, betType, amountUsd);

      logger.info(`Bet placed on market ${marketId}`, { bet, userId });
      return bet;
    } catch (error) {
      logger.error('Failed to place bet', { error, marketId, userId });
      throw error;
    }
  }

  /**
   * Get current odds for a market
   */
  async getMarketOdds(marketId: string): Promise<number> {
    try {
      const query = `SELECT current_odds FROM prediction_markets WHERE id = $1;`;
      const result = await pool.query(query, [marketId]);

      if (result.rows.length === 0) {
        throw new Error(`Market not found: ${marketId}`);
      }

      return result.rows[0].current_odds;
    } catch (error) {
      logger.error('Failed to get market odds', { error, marketId });
      throw error;
    }
  }

  /**
   * Get odds history for a market (for graphing)
   */
  getOddsHistory(marketId: string): OddsUpdate[] {
    return this.oddsHistoryMap.get(marketId) || [];
  }

  /**
   * Get a specific market
   */
  async getMarket(marketId: string): Promise<PredictionMarket | null> {
    try {
      const query = `SELECT * FROM prediction_markets WHERE id = $1;`;
      const result = await pool.query(query, [marketId]);

      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      logger.error('Failed to get market', { error, marketId });
      throw error;
    }
  }

  /**
   * Resolve a market (YES or NO)
   */
  async resolveMarket(marketId: string, resolution: 'yes' | 'no'): Promise<PredictionMarket> {
    try {
      const query = `
        UPDATE prediction_markets 
        SET status = 'resolved', resolution = $2, resolved_at = NOW()
        WHERE id = $1
        RETURNING *;
      `;

      const result = await pool.query(query, [marketId, resolution]);

      if (result.rows.length === 0) {
        throw new Error(`Market not found: ${marketId}`);
      }

      // Settle all bets
      await this.settleBetsForMarket(marketId, resolution);

      logger.info(`Market resolved: ${marketId} → ${resolution}`);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to resolve market', { error, marketId });
      throw error;
    }
  }

  /**
   * Get all active markets
   */
  async getAllActiveMarkets(limit: number = 50): Promise<PredictionMarket[]> {
    try {
      const query = `
        SELECT * FROM prediction_markets 
        WHERE status = 'active' 
        ORDER BY created_at DESC 
        LIMIT $1;
      `;

      const result = await pool.query(query, [limit]);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get active markets', { error });
      throw error;
    }
  }

  /**
   * Get all bets for a user
   */
  async getUserBets(userId: string): Promise<MarketBet[]> {
    try {
      const query = `
        SELECT * FROM market_bets 
        WHERE user_id = $1 
        ORDER BY created_at DESC;
      `;

      const result = await pool.query(query, [userId]);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get user bets', { error, userId });
      throw error;
    }
  }

  /**
   * Calculate market ROI for a user
   */
  async calculateUserROI(userId: string): Promise<{
    total_wagered: number;
    total_payout: number;
    roi_percentage: number;
  }> {
    try {
      const query = `
        SELECT 
          SUM(amount_usd) as total_wagered,
          SUM(COALESCE(payout_amount, 0)) as total_payout
        FROM market_bets 
        WHERE user_id = $1 AND resolved = true;
      `;

      const result = await pool.query(query, [userId]);
      const { total_wagered = 0, total_payout = 0 } = result.rows[0] || {};

      const roi_percentage =
        total_wagered > 0 ? ((total_payout - total_wagered) / total_wagered) * 100 : 0;

      return { total_wagered, total_payout, roi_percentage };
    } catch (error) {
      logger.error('Failed to calculate user ROI', { error, userId });
      throw error;
    }
  }

  // ============ PRIVATE METHODS ============

  private async updateMarketVolume(marketId: string, amount: number): Promise<void> {
    try {
      const query = `
        UPDATE prediction_markets 
        SET volume_usd = volume_usd + $2 
        WHERE id = $1;
      `;
      await pool.query(query, [marketId, amount]);
    } catch (error) {
      logger.error('Failed to update market volume', { error, marketId, amount });
    }
  }

  private async updateOddsFromBetFlow(
    marketId: string,
    betType: 'yes' | 'no',
    amount: number
  ): Promise<void> {
    try {
      const market = await this.getMarket(marketId);
      if (!market) return;

      // Simple odds update: if more "yes" bets, odds increase
      const oldOdds = market.current_odds;
      let newOdds = oldOdds;

      if (betType === 'yes') {
        // Increase odds for YES (more demand)
        newOdds = Math.min(oldOdds + (amount / (market.volume_usd + amount)) * 0.1, 0.99);
      } else {
        // Decrease odds for NO (more demand for NO)
        newOdds = Math.max(oldOdds - (amount / (market.volume_usd + amount)) * 0.1, 0.01);
      }

      // Update odds in DB
      const query = `UPDATE prediction_markets SET current_odds = $2 WHERE id = $1;`;
      await pool.query(query, [marketId, newOdds]);

      // Record in history
      const history = this.oddsHistoryMap.get(marketId) || [];
      history.push({
        timestamp: Date.now(),
        odds: newOdds,
        volume_change: amount,
      });

      // Keep history manageable
      if (history.length > this.MAX_HISTORY_SIZE) {
        history.shift();
      }

      this.oddsHistoryMap.set(marketId, history);
    } catch (error) {
      logger.error('Failed to update odds from bet flow', { error, marketId });
    }
  }

  private async settleBetsForMarket(marketId: string, resolution: 'yes' | 'no'): Promise<void> {
    try {
      // Get all unresolved bets
      const query = `SELECT * FROM market_bets WHERE market_id = $1 AND resolved = false;`;
      const result = await pool.query(query, [marketId]);
      const bets = result.rows;

      for (const bet of bets) {
        const won =
          (resolution === 'yes' && bet.bet_type === 'yes') ||
          (resolution === 'no' && bet.bet_type === 'no');
        const payout = won ? bet.potential_payout : 0;

        const updateQuery = `
          UPDATE market_bets 
          SET resolved = true, payout_amount = $2 
          WHERE id = $1;
        `;
        await pool.query(updateQuery, [bet.id, payout]);
      }

      logger.info(`Settled ${bets.length} bets for market ${marketId}`);
    } catch (error) {
      logger.error('Failed to settle bets', { error, marketId });
    }
  }
}

export const predictionMarketService = new PredictionMarketService();
