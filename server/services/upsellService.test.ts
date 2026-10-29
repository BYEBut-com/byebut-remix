/**
 * Unit Tests for Upsell Service
 * Tests contextual upsell triggers, usage tracking, and campaign management
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import upsellService from './upsellService';

// Mock dependencies are configured in vitest.setup.ts

describe('UpsellService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Upsell Opportunity Detection', () => {
    it('should detect upsell opportunities for user', async () => {
      const userId = 'test-user-id';

      const opportunities = await upsellService.detectUpsellOpportunities(userId);

      expect(Array.isArray(opportunities)).toBe(true);
    });
  });

  describe('Campaign Management', () => {
    it('should get active campaigns', () => {
      const campaigns = upsellService.getActiveCampaigns();

      expect(Array.isArray(campaigns)).toBe(true);
    });

    it('should get campaign for specific trigger', () => {
      const triggerId = 'screen_time_limit_reached';

      const campaign = upsellService.getCampaignForTrigger(triggerId);

      // May return null if campaign doesn't exist
      expect(campaign === null || typeof campaign === 'object').toBe(true);
    });
  });

  describe('Upsell Interaction Tracking', () => {
    it('should track upsell interaction', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';
      const action = 'clicked';

      const interaction = await upsellService.trackUpsellInteraction(userId, campaignId, action);

      expect(interaction).toBeDefined();
    });

    it('should get user upsell history', async () => {
      const userId = 'test-user-id';

      const history = await upsellService.getUserUpsellHistory(userId);

      expect(Array.isArray(history)).toBe(true);
    });
  });

  describe('Upsell Display Logic', () => {
    it('should determine if upsell should be shown', async () => {
      const userId = 'test-user-id';
      const campaignId = 'premium_upgrade';

      const shouldShow = await upsellService.shouldShowUpsell(userId, campaignId);

      expect(shouldShow).toBeDefined();
    });
  });

  describe('Campaign Metrics', () => {
    it('should get campaign metrics', async () => {
      const campaignId = 'premium_upgrade';

      const metrics = await upsellService.getCampaignMetrics(campaignId);

      expect(metrics).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid user ID gracefully', async () => {
      const invalidId = 'invalid-id';

      const opportunities = await upsellService.detectUpsellOpportunities(invalidId);

      expect(Array.isArray(opportunities)).toBe(true);
    });

    it('should handle invalid campaign ID in metrics', async () => {
      const invalidCampaignId = 'invalid_campaign';

      const metrics = await upsellService.getCampaignMetrics(invalidCampaignId);

      expect(metrics).toBeDefined();
    });
  });
});
