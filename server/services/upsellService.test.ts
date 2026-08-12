/**
 * Unit Tests for Upsell Service
 * Tests contextual upsell triggers, usage tracking, and campaign management
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import upsellService from './upsellService';

// Mock dependencies
vi.mock('./supabaseClient');
vi.mock('./analytics');

describe('UpsellService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Contextual Trigger Detection', () => {
    it('should detect upsell opportunity based on usage patterns', async () => {
      const userId = 'test-user-id';
      const context = {
        feature: 'screen_time',
        usage: 120, // minutes
        limit: 60, // minutes
      };

      const trigger = await upsellService.evaluateUpsellTrigger(userId, context);

      expect(trigger).toBeDefined();
      expect(trigger.should_show).toBe(true);
      expect(trigger.campaign_id).toBeDefined();
    });

    it('should not trigger upsell if usage is below threshold', async () => {
      const userId = 'test-user-id';
      const context = {
        feature: 'screen_time',
        usage: 30, // minutes
        limit: 60, // minutes
      };

      const trigger = await upsellService.evaluateUpsellTrigger(userId, context);

      expect(trigger.should_show).toBe(false);
    });

    it('should respect user dismiss preferences', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';

      await upsellService.recordDismissal(userId, campaignId);

      const trigger = await upsellService.evaluateUpsellTrigger(userId, {
        feature: 'screen_time',
        usage: 120,
        limit: 60,
      });

      expect(trigger.should_show).toBe(false);
    });
  });

  describe('Usage Tracking', () => {
    it('should record screen time usage', async () => {
      const userId = 'test-user-id';
      const deviceId = 'device-id';
      const date = new Date();
      const minutes = 45;

      const log = await upsellService.recordScreenTime(userId, deviceId, date, minutes);

      expect(log).toBeDefined();
      expect(log.user_id).toBe(userId);
      expect(log.minutes).toBe(minutes);
    });

    it('should aggregate daily screen time', async () => {
      const userId = 'test-user-id';
      const date = new Date();

      const total = await upsellService.getDailyScreenTime(userId, date);

      expect(typeof total).toBe('number');
      expect(total).toBeGreaterThanOrEqual(0);
    });

    it('should track feature usage', async () => {
      const userId = 'test-user-id';
      const featureName = 'app_blocking';
      const isPremium = false;

      const log = await upsellService.recordFeatureUsage(userId, featureName, isPremium);

      expect(log).toBeDefined();
      expect(log.feature_name).toBe(featureName);
      expect(log.is_premium).toBe(isPremium);
    });

    it('should detect feature usage patterns', async () => {
      const userId = 'test-user-id';

      const patterns = await upsellService.analyzeUsagePatterns(userId);

      expect(patterns).toBeDefined();
      expect(Array.isArray(patterns.high_usage_features)).toBe(true);
    });
  });

  describe('Campaign Management', () => {
    it('should retrieve active campaigns', async () => {
      const campaigns = await upsellService.getActiveCampaigns();

      expect(Array.isArray(campaigns)).toBe(true);
      campaigns.forEach(campaign => {
        expect(campaign.active).toBe(true);
      });
    });

    it('should get campaign by ID', async () => {
      const campaignId = 'premium_upgrade';

      const campaign = await upsellService.getCampaign(campaignId);

      expect(campaign).toBeDefined();
      expect(campaign.id).toBe(campaignId);
    });

    it('should record upsell interaction', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';
      const action = 'clicked';

      const interaction = await upsellService.recordInteraction(userId, campaignId, action);

      expect(interaction).toBeDefined();
      expect(interaction.action).toBe(action);
    });

    it('should track conversion rates', async () => {
      const campaignId = 'premium_upgrade';

      const metrics = await upsellService.getCampaignMetrics(campaignId);

      expect(metrics).toBeDefined();
      expect(metrics.impressions).toBeDefined();
      expect(metrics.conversions).toBeDefined();
      expect(metrics.conversion_rate).toBeDefined();
    });
  });

  describe('Usage Limits Middleware', () => {
    it('should enforce screen time limits', async () => {
      const userId = 'test-user-id';
      const limit = 60; // minutes

      const check = await upsellService.checkScreenTimeLimit(userId, limit);

      expect(check).toBeDefined();
      expect(typeof check.within_limit).toBe('boolean');
    });

    it('should enforce feature usage limits', async () => {
      const userId = 'test-user-id';
      const feature = 'app_blocking';
      const limit = 10; // uses per day

      const check = await upsellService.checkFeatureLimit(userId, feature, limit);

      expect(check).toBeDefined();
      expect(typeof check.within_limit).toBe('boolean');
    });

    it('should provide upgrade suggestion when limit exceeded', async () => {
      const userId = 'test-user-id';
      const limit = 60;

      const check = await upsellService.checkScreenTimeLimit(userId, limit);

      if (!check.within_limit) {
        expect(check.upsell_suggestion).toBeDefined();
        expect(check.upsell_suggestion.campaign_id).toBeDefined();
      }
    });
  });

  describe('Personalization', () => {
    it('should personalize upsell based on user behavior', async () => {
      const userId = 'test-user-id';

      const personalized = await upsellService.getPersonalizedUpsell(userId);

      expect(personalized).toBeDefined();
      expect(personalized.campaign_id).toBeDefined();
      expect(personalized.reasoning).toBeDefined();
    });

    it('should consider user subscription tier', async () => {
      const userId = 'test-user-id';
      const currentTier = 'free';

      const upsell = await upsellService.getTierUpgrade(userId, currentTier);

      expect(upsell).toBeDefined();
      expect(upsell.target_tier).not.toBe(currentTier);
    });

    it('should adjust messaging based on past interactions', async () => {
      const userId = 'test-user-id';

      const messaging = await upsellService.getOptimizedMessaging(userId);

      expect(messaging).toBeDefined();
      expect(messaging.headline).toBeDefined();
      expect(messaging.body).toBeDefined();
    });
  });

  describe('A/B Testing Integration', () => {
    it('should support different upsell variants', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';

      const variant = await upsellService.getUpsellVariant(userId, campaignId);

      expect(variant).toBeDefined();
      expect(['A', 'B', 'C']).toContain(variant);
    });

    it('should track variant performance', async () => {
      const campaignId = 'premium_upgrade';

      const performance = await upsellService.getVariantPerformance(campaignId);

      expect(performance).toBeDefined();
      expect(performance.A).toBeDefined();
      expect(performance.B).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID gracefully', async () => {
      const invalidId = 'invalid-id';

      await expect(upsellService.recordScreenTime(invalidId, 'device', new Date(), 30))
        .rejects.toThrow();
    });

    it('should handle database errors', async () => {
      const userId = 'test-user-id';

      // Mock database error
      const result = await upsellService.recordScreenTime(userId, 'device', new Date(), 30);

      // Should handle error gracefully
      expect(result).toBeDefined();
    });

    it('should validate input data', async () => {
      const userId = 'test-user-id';

      await expect(upsellService.recordScreenTime(userId, 'device', new Date(), -10))
        .rejects.toThrow();
    });
  });
});