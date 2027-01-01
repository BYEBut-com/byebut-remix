/**
 * Capability Predictor V2 — Phase 3A (Improved Feature 1)
 *
 * Uses historical data (high-rated apps) + keyword matching to predict
 * the most likely capabilities for a given prompt.
 *
 * Scoring:
 * - 40% keyword match
 * - 40% historical frequency in similar apps
 * - 20% capability correlation (which capabilities co-occur)
 */

import { pool } from './dbPool.js';
import { logger } from './logger.js';

export interface CapabilityPrediction {
  capability: string;
  score: number; // 0-1
  reason?: string;
}

export interface PredictionResult {
  capabilities: string[];
  predictions: CapabilityPrediction[];
  confidence: number; // 0-1 (confidence in top prediction)
  model_version: string;
}

export class CapabilityPredictorV2 {
  private historicalCache: Map<string, any> = new Map();
  private capabilityCorrelations: Map<string, Map<string, number>> = new Map();
  private modelVersion: string = 'v1_initial';

  /**
   * Predict capabilities for a given prompt
   */
  async predictCapabilities(
    prompt: string,
    domain?: string,
    region?: string
  ): Promise<PredictionResult> {
    try {
      // Load historical data (cache)
      await this.loadHistoricalData();

      // Analyze prompt for keywords/patterns
      const keywordMatches = this.matchKeywords(prompt);

      // Find similar apps in history
      const similarApps = await this.findSimilarApps(prompt, domain);

      // Score each capability
      const scores = await this.scoreCapabilities(keywordMatches, similarApps, domain);

      // Filter and rank by score
      const predictions = this.rankPredictions(scores);
      const capabilities = predictions
        .filter((p) => p.score > 0.5) // Confidence threshold
        .map((p) => p.capability);

      // Calculate overall confidence (top prediction score)
      const confidence = predictions.length > 0 ? predictions[0].score : 0;

      logger.debug('[CapabilityPredictorV2] prediction', {
        prompt: prompt.slice(0, 50),
        domain,
        predicted_capabilities: capabilities,
        confidence,
      });

      return {
        capabilities,
        predictions,
        confidence,
        model_version: this.modelVersion,
      };
    } catch (error) {
      logger.error('[CapabilityPredictorV2] prediction failed:', error);
      return {
        capabilities: [],
        predictions: [],
        confidence: 0,
        model_version: this.modelVersion,
      };
    }
  }

  /**
   * Load historical data: apps with high ratings + deployment configs
   * Cache lasts 1 hour
   */
  private async loadHistoricalData(): Promise<void> {
    // Check cache (expires every hour)
    const cacheKey = 'historical_data';
    const cached = this.historicalCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 3600000) {
      return;
    }

    try {
      // Query: apps published, rated >= 4.0
      const result = await pool.query(
        `SELECT 
          id, app_name, gallery_description, domain, capabilities,
          avg_ux_rating, tech_stack, created_at
         FROM generated_apps
         WHERE is_public = true 
           AND avg_ux_rating >= 4.0
           AND capabilities IS NOT NULL
           AND array_length(capabilities, 1) > 0
         ORDER BY avg_ux_rating DESC
         LIMIT 100`
      );

      this.historicalCache.set(cacheKey, {
        apps: result.rows,
        timestamp: Date.now(),
      });

      // Build capability correlation matrix
      this.buildCorrelationMatrix(result.rows);

      logger.debug('[CapabilityPredictorV2] historical data loaded', {
        apps_count: result.rows.length,
        correlations_count: this.capabilityCorrelations.size,
      });
    } catch (error) {
      logger.warn('[CapabilityPredictorV2] historical data load failed:', error);
      // Graceful fallback: predictions will have lower confidence
    }
  }

  /**
   * Match keywords in prompt to known patterns
   * Returns normalized scores (0-1)
   */
  private matchKeywords(prompt: string): Map<string, number> {
    const lower = prompt.toLowerCase();
    const matches = new Map<string, number>();

    const patterns: Record<string, string[]> = {
      auth_system: [
        'login',
        'authentication',
        'sign in',
        'account',
        'password',
        'oauth',
        'jwt',
        'mfa',
        'two-factor',
        'user management',
      ],
      crypto_wallet: [
        'wallet',
        'crypto',
        'cryptocurrency',
        'blockchain',
        'nft',
        'ethereum',
        'polygon',
        'web3',
        'web 3',
        'dapp',
        'defi',
        'token',
        'smart contract',
      ],
      booking_system: [
        'appointment',
        'booking',
        'schedule',
        'calendar',
        'availability',
        'slot',
        'time slot',
        'reservation',
        'book',
        'barber',
        'salon',
        'dentist',
        'therapist',
      ],
      reservation_public: [
        'restaurant',
        'salon',
        'venue',
        'table',
        'dining',
        'hair',
        'beauty',
        'spa',
        'event space',
        'reservation system',
      ],
      landing_only: [
        'landing',
        'homepage',
        'marketing',
        'hero',
        'conversion',
        'lead',
        'signup',
        'promotional',
        'static',
        'informational',
      ],
    };

    for (const [cap, keywords] of Object.entries(patterns)) {
      const matchCount = keywords.filter((kw) => lower.includes(kw)).length;
      if (matchCount > 0) {
        // Normalize: matchCount / total keywords in pattern
        matches.set(cap, matchCount / keywords.length);
      }
    }

    return matches;
  }

  /**
   * Find similar apps from historical data
   * Simple approach: filter by domain if provided, else top 5 by rating
   */
  private async findSimilarApps(prompt: string, domain?: string): Promise<any[]> {
    const cached = this.historicalCache.get('historical_data');
    if (!cached || !Array.isArray(cached.apps)) {
      return [];
    }

    let apps = cached.apps as any[];

    // Filter by domain if provided
    if (domain) {
      apps = apps.filter((a) => a.domain === domain);
    }

    // Return top 5 (already sorted by rating in query)
    return apps.slice(0, 5);
  }

  /**
   * Score each capability based on:
   * 1. Keyword match (40%)
   * 2. Historical frequency (40%)
   * 3. Capability correlation (20%)
   */
  private async scoreCapabilities(
    keywordMatches: Map<string, number>,
    similarApps: any[],
    domain?: string
  ): Promise<Map<string, number>> {
    const scores = new Map<string, number>();

    // 1. Keyword match score (40% weight)
    for (const [cap, score] of keywordMatches) {
      scores.set(cap, score * 0.4);
    }

    // 2. Historical frequency score (40% weight)
    if (similarApps.length > 0) {
      const capFreq = new Map<string, number>();

      for (const app of similarApps) {
        const caps = app.capabilities || [];
        for (const cap of caps) {
          capFreq.set(cap, (capFreq.get(cap) || 0) + 1);
        }
      }

      for (const [cap, freq] of capFreq) {
        const historicalScore = freq / similarApps.length;
        const existing = scores.get(cap) || 0;
        scores.set(cap, existing + historicalScore * 0.4);
      }
    }

    // 3. Capability correlation score (20% weight)
    // Find top-scoring capabilities and boost their correlated neighbors
    const topCaps = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map((e) => e[0]);

    if (topCaps.length > 0 && this.capabilityCorrelations.has(topCaps[0])) {
      const correlations = this.capabilityCorrelations.get(topCaps[0])!;
      for (const [cap, corrScore] of correlations) {
        const maxCorr = Math.max(...correlations.values());
        const normalizedCorr = maxCorr > 0 ? corrScore / maxCorr : 0;
        const existing = scores.get(cap) || 0;
        scores.set(cap, existing + normalizedCorr * 0.2);
      }
    }

    return scores;
  }

  /**
   * Rank predictions by score, return as sorted array
   */
  private rankPredictions(scores: Map<string, number>): CapabilityPrediction[] {
    return Array.from(scores.entries())
      .map(([cap, score]) => ({
        capability: cap,
        score: Math.min(1, score), // Clamp to 0-1
        reason:
          score > 0.7 ? 'High confidence' : score > 0.5 ? 'Medium confidence' : 'Low confidence',
      }))
      .sort((a, b) => b.score - a.score);
  }

  /**
   * Build capability co-occurrence matrix from historical apps
   * Used to boost related capabilities
   */
  private buildCorrelationMatrix(apps: any[]): void {
    this.capabilityCorrelations.clear();

    for (const app of apps) {
      const caps = app.capabilities || [];
      for (const cap of caps) {
        if (!this.capabilityCorrelations.has(cap)) {
          this.capabilityCorrelations.set(cap, new Map());
        }

        // Increment co-occurrence count for each other capability
        for (const otherCap of caps) {
          if (otherCap !== cap) {
            const corrs = this.capabilityCorrelations.get(cap)!;
            corrs.set(otherCap, (corrs.get(otherCap) || 0) + 1);
          }
        }
      }
    }

    logger.debug('[CapabilityPredictorV2] correlation matrix built', {
      capabilities_with_correlations: this.capabilityCorrelations.size,
    });
  }

  /**
   * Clear cache (for testing or manual refresh)
   */
  clearCache(): void {
    this.historicalCache.clear();
    this.capabilityCorrelations.clear();
    logger.info('[CapabilityPredictorV2] cache cleared');
  }

  /**
   * Get model version
   */
  getModelVersion(): string {
    return this.modelVersion;
  }
}

export const capabilityPredictorV2 = new CapabilityPredictorV2();
