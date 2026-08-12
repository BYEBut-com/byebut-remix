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

  describe('Upsell Opportunity Detection', () => {
    it('should detect upsell opportunities for user', async () => {
      const userId = 'test-user-id';

      const opportunities = await upsellService.detectUpsellOpportunities(userId);

      expect(Array.isArray(opportunities)).toBe(true);
      opportunities.forEach(opp => {
        expect(opp.trigger_id).toBeDefined();
        expect(opp.campaign_id).toBeDefined();
        expect(opp.priority).toBeDefined();
      });
    });

    it('should calculate opportunity score', async () => {
      const userId = 'test-user-id';

      const opportunities = await upsellService.detectUpsellOpportunities(userId);

      opportunities.forEach(opp => {
        expect(opp.score).toBeDefined();
        expect(opp.score).toBeGreaterThanOrEqual(0);
        expect(opp.score).toBeLessThanOrEqual(100);
      });
    });
  });

  describe('Campaign Management', () => {
    it('should get active campaigns', () => {
      const campaigns = upsellService.getActiveCampaigns();

      expect(Array.isArray(campaigns)).toBe(true);
      campaigns.forEach(campaign => {
        expect(campaign.id).toBeDefined();
        expect(campaign.name).toBeDefined();
        expect(campaign.active).toBe(true);
      });
    });

    it('should get campaign for specific trigger', () => {
      const triggerId = 'screen_time_limit_reached';

      const campaign = upsellService.getCampaignForTrigger(triggerId);

      if (campaign) {
        expect(campaign.id).toBeDefined();
        expect(campaign.triggers).toContain(triggerId);
      }
    });

    it('should return null for non-existent trigger', () => {
      const invalidTriggerId = 'invalid_trigger';

      const campaign = upsellService.getCampaignForTrigger(invalidTriggerId);

      expect(campaign).toBeNull();
    });
  });

  describe('Upsell Interaction Tracking', () => {
    it('should track upsell interaction', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';
      const action = 'clicked';

      const interaction = await upsellService.trackUpsellInteraction(userId, campaignId, action);

      expect(interaction).toBeDefined();
      expect(interaction.user_id).toBe(userId);
      expect(interaction.campaign_id).toBe(campaignId);
      expect(interaction.action).toBe(action);
    });

    it('should get user upsell history', async () => {
      const userId = 'test-user-id';

      const history = await upsellService.getUserUpsellHistory(userId);

      expect(Array.isArray(history)).toBe(true);
      history.forEach(interaction => {
        expect(interaction.user_id).toBe(userId);
        expect(interaction.action).toBeDefined();
      });
    });
  });

  describe('Upsell Display Logic', () => {
    it('should determine if upsell should be shown', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';

      const shouldShow = await upsellService.shouldShowUpsell(userId, campaignId);

      expect(typeof shouldShow).toBe('boolean');
    });

    it('should respect user dismiss preferences', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';

      // Simulate user has dismissed this campaign
      await upsellService.trackUpsellInteraction(userId, campaignId, 'dismissed');

      const shouldShow = await upsellService.shouldShowUpsell(userId, campaignId);

      expect(shouldShow).toBe(false);
    });
  });

  describe('Campaign Metrics', () => {
    it('should get campaign metrics', async () => {
      const campaignId = 'premium_upgrade';

      const metrics = await upsellService.getCampaignMetrics(campaignId);

      expect(metrics).toBeDefined();
      expect(metrics.impressions).toBeDefined();
      expect(metrics.clicks).toBeDefined();
      expect(metrics.conversions).toBeDefined();
      expect(metrics.conversion_rate).toBeDefined();
    });

    it('should calculate conversion rate correctly', async () => {
      const campaignId = 'premium_upgrade';

      const metrics = await upsellService.getCampaignMetrics(campaignId);

      if (metrics.impressions > 0) {
        const expectedRate = (metrics.conversions / metrics.impressions) * 100;
        expect(metrics.conversion_rate).toBeCloseTo(expectedRate, 2);
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID gracefully', async () => {
      const invalidId = 'invalid-id';

      const opportunities = await upsellService.detectUpsellOpportunities(invalidId);

      expect(Array.isArray(opportunities)).toBe(true);
      expect(opportunities.length).toBe(0);
    });

    it('should handle invalid campaign ID in metrics', async () => {
      const invalidCampaignId = 'invalid_campaign';

      const metrics = await upsellService.getCampaignMetrics(invalidCampaignId);

      expect(metrics).toBeDefined();
      expect(metrics.impressions).toBe(0);
      expect(metrics.conversions).toBe(0);
    });

    it('should handle interaction tracking errors gracefully', async () => {
      const userId = 'test-user-id';
      const invalidCampaignId = 'invalid_campaign';
      const action = 'clicked';

      const interaction = await upsellService.trackUpsellInteraction(userId, invalidCampaignId, action);

      expect(interaction).toBeDefined();
      expect(interaction.success).toBe(false);
    });
  });
});