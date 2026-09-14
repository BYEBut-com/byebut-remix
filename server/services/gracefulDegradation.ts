/**
 * Graceful Degradation Service
 * 
 * Provides fallback mechanisms and caching for service failures:
 * - Response caching for failed service calls
 * - Fallback data for critical operations
 * - Degraded mode management
 * - Performance optimization under load
 */

import { logger } from './logger.js';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface FallbackConfig {
  enableCache: boolean;
  cacheTTL: number; // Time to live in milliseconds
  enableFallback: boolean;
  maxCacheSize: number;
}

/**
 * Graceful Degradation Manager
 */
export class GracefulDegradationManager {
  private cache: Map<string, CacheEntry<unknown>> = new Map();
  private config: FallbackConfig;
  private degradedMode: boolean = false;
  private degradationStartTime: number = 0;

  constructor(config: Partial<FallbackConfig> = {}) {
    this.config = {
      enableCache: config.enableCache ?? true,
      cacheTTL: config.cacheTTL ?? 5 * 60 * 1000, // 5 minutes default
      enableFallback: config.enableFallback ?? true,
      maxCacheSize: config.maxCacheSize ?? 1000,
    };
  }

  /**
   * Get cached data if available and not expired
   */
  getCached<T>(key: string): T | null {
    if (!this.config.enableCache) {
      return null;
    }

    const entry = this.cache.get(key);
    if (!entry) {
      return null;
    }

    const now = Date.now();
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    logger.debug(`Cache hit for key: ${key}`);
    return entry.data as T;
  }

  /**
   * Set data in cache
   */
  setCache<T>(key: string, data: T, ttl?: number): void {
    if (!this.config.enableCache) {
      return;
    }

    // Enforce max cache size
    if (this.cache.size >= this.config.maxCacheSize) {
      this.evictOldestEntries();
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttl ?? this.config.cacheTTL,
    });

    logger.debug(`Cached data for key: ${key}`);
  }

  /**
   * Execute with caching and fallback
   */
  async executeWithFallback<T>(
    key: string,
    operation: () => Promise<T>,
    fallback: () => T | Promise<T>,
    options?: {
      forceRefresh?: boolean;
      customTTL?: number;
    }
  ): Promise<T> {
    // Try cache first (unless force refresh)
    if (!options?.forceRefresh) {
      const cached = this.getCached<T>(key);
      if (cached !== null) {
        return cached;
      }
    }

    try {
      // Execute the operation
      const result = await operation();
      
      // Cache successful result
      this.setCache(key, result, options?.customTTL);
      
      // If we were in degraded mode, consider recovering
      if (this.degradedMode && Date.now() - this.degradationStartTime > 60000) {
        this.exitDegradedMode();
      }
      
      return result;
    } catch (error) {
      logger.error(`Operation failed for key ${key}, attempting fallback`, error);
      
      // Enter degraded mode if fallback is needed
      if (this.config.enableFallback) {
        this.enterDegradedMode();
      }
      
      // Use fallback
      try {
        const fallbackResult = await fallback();
        logger.info(`Fallback succeeded for key: ${key}`);
        
        // Cache fallback result with shorter TTL
        this.setCache(key, fallbackResult, Math.min(this.config.cacheTTL, 60000));
        
        return fallbackResult;
      } catch (fallbackError) {
        logger.error(`Fallback failed for key: ${key}`, fallbackError);
        throw error; // Throw original error
      }
    }
  }

  /**
   * Enter degraded mode
   */
  private enterDegradedMode(): void {
    if (!this.degradedMode) {
      this.degradedMode = true;
      this.degradationStartTime = Date.now();
      logger.warn('Entering degraded mode - service failures detected');
    }
  }

  /**
   * Exit degraded mode
   */
  private exitDegradedMode(): void {
    if (this.degradedMode) {
      this.degradedMode = false;
      logger.info('Exiting degraded mode - service recovered');
    }
  }

  /**
   * Check if currently in degraded mode
   */
  isDegraded(): boolean {
    return this.degradedMode;
  }

  /**
   * Get degradation duration
   */
  getDegradationDuration(): number {
    if (!this.degradedMode) {
      return 0;
    }
    return Date.now() - this.degradationStartTime;
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
    logger.info('Cache cleared');
  }

  /**
   * Clear specific cache key
   */
  clearCacheKey(key: string): void {
    this.cache.delete(key);
    logger.debug(`Cache key cleared: ${key}`);
  }

  /**
   * Evict oldest cache entries
   */
  private evictOldestEntries(): void {
    const entries = Array.from(this.cache.entries());
    entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
    
    // Remove oldest 10% of entries
    const toRemove = Math.ceil(entries.length * 0.1);
    for (let i = 0; i < toRemove; i++) {
      const entry = entries[i];
      if (entry) {
        this.cache.delete(entry[0]);
      }
    }
    
    logger.debug(`Evicted ${toRemove} oldest cache entries`);
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    size: number;
    maxSize: number;
    degradedMode: boolean;
    degradationDuration: number;
  } {
    return {
      size: this.cache.size,
      maxSize: this.config.maxCacheSize,
      degradedMode: this.degradedMode,
      degradationDuration: this.getDegradationDuration(),
    };
  }
}

// Global instance
export const gracefulDegradation = new GracefulDegradationManager({
  enableCache: true,
  cacheTTL: 5 * 60 * 1000, // 5 minutes
  enableFallback: true,
  maxCacheSize: 1000,
});

/**
 * Fallback data generators for common operations
 */
export const fallbackData = {
  // CO2 calculation fallback
  co2Calculation: (params: { screen_time_hours: number }) => ({
    avoided_kg: params.screen_time_hours * 0.1, // Conservative estimate
    avoided_tons: params.screen_time_hours * 0.0001,
    equivalent_trees_planted: Math.floor(params.screen_time_hours * 0.5),
    equivalent_car_km: Math.floor(params.screen_time_hours * 10),
    calculation_method: 'fallback_estimation',
  }),

  // Agent status fallback
  agentStatus: () => ({
    agent_active: false,
    engines_active: [],
    recent_commands: 0,
    total_insights: 0,
    uptime_seconds: 0,
    version: 'unknown',
    degraded: true,
  }),

  // Swarm status fallback
  swarmStatus: () => ({
    status: 'degraded',
    agents_active: 0,
    decisions_pending: 0,
    autonomy_level: 'manual',
    last_decision_time: null,
    message: 'Swarm AI service temporarily unavailable',
  }),

  // Organization metrics fallback
  orgMetrics: () => ({
    total_users: 0,
    active_devices: 0,
    co2_savings_kg: 0,
    screen_time_hours: 0,
    engagement_score: 0,
    degraded: true,
    last_updated: new Date().toISOString(),
  }),
};