/**
 * Analytics Library Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  initAnalytics,
  optInAnalytics,
  optOutAnalytics,
  hasAnalyticsConsent,
  identify,
  resetIdentity,
  track,
  group,
  trackPricingViewed,
  trackCheckoutStarted,
  trackSubscriptionActivated,
  trackSignup,
  Events,
} from './analytics';

// Mock PostHog
const mockPostHog = {
  init: vi.fn(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  has_opted_out_capturing: vi.fn(() => false),
  identify: vi.fn(),
  reset: vi.fn(),
  capture: vi.fn(),
  group: vi.fn(),
  get_distinct_id: vi.fn(() => 'test-distinct-id'),
  debug: vi.fn(),
};

vi.mock('posthog-js', () => ({
  default: mockPostHog,
}));

// Mock fetch
global.fetch = vi.fn();

describe('Analytics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset environment variables
    process.env.VITE_POSTHOG_KEY = 'test-key';
    process.env.VITE_POSTHOG_HOST = 'https://test.posthog.com';
    process.env.VITE_API_URL = 'http://localhost:3001';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initAnalytics', () => {
    it('should initialize PostHog when key is present', () => {
      initAnalytics();

      expect(mockPostHog.init).toHaveBeenCalledWith('test-key', {
        api_host: 'https://test.posthog.com',
        person_profiles: 'identified_only',
        capture_pageview: true,
        capture_pageleave: true,
        autocapture: true,
        persistence: 'localStorage',
        opt_out_capturing_by_default: false,
        loaded: expect.any(Function),
      });
    });

    it('should not initialize without API key', () => {
      process.env.VITE_POSTHOG_KEY = '';
      
      initAnalytics();

      expect(mockPostHog.init).not.toHaveBeenCalled();
    });

    it('should not initialize twice', () => {
      initAnalytics();
      initAnalytics();

      expect(mockPostHog.init).toHaveBeenCalledTimes(1);
    });
  });

  describe('consent management', () => {
    it('should opt in to analytics', () => {
      optInAnalytics();

      expect(mockPostHog.opt_in_capturing).toHaveBeenCalled();
    });

    it('should opt out of analytics', () => {
      optOutAnalytics();

      expect(mockPostHog.opt_out_capturing).toHaveBeenCalled();
    });

    it('should check consent status', () => {
      mockPostHog.has_opted_out_capturing.mockReturnValue(false);
      
      const hasConsent = hasAnalyticsConsent();

      expect(hasConsent).toBe(true);
      expect(mockPostHog.has_opted_out_capturing).toHaveBeenCalled();
    });

    it('should return false when opted out', () => {
      mockPostHog.has_opted_out_capturing.mockReturnValue(true);
      
      const hasConsent = hasAnalyticsConsent();

      expect(hasConsent).toBe(false);
    });
  });

  describe('identify', () => {
    it('should identify user with PostHog', () => {
      identify('user-123', { name: 'Test User' });

      expect(mockPostHog.identify).toHaveBeenCalledWith('user-123', { name: 'Test User' });
    });

    it('should relay identify to backend', async () => {
      (global.fetch as any).mockResolvedValue({ ok: true });

      identify('user-123', { email: 'test@example.com' });

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/analytics/identify',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            distinctId: 'user-123',
            properties: { email: 'test@example.com' },
          }),
        })
      );
    });

    it('should not identify without API key', () => {
      process.env.VITE_POSTHOG_KEY = '';

      identify('user-123');

      expect(mockPostHog.identify).not.toHaveBeenCalled();
    });
  });

  describe('resetIdentity', () => {
    it('should reset identity', () => {
      resetIdentity();

      expect(mockPostHog.reset).toHaveBeenCalled();
    });

    it('should not reset without API key', () => {
      process.env.VITE_POSTHOG_KEY = '';

      resetIdentity();

      expect(mockPostHog.reset).not.toHaveBeenCalled();
    });
  });

  describe('track', () => {
    it('should track event with PostHog', () => {
      track('test_event', { property: 'value' });

      expect(mockPostHog.capture).toHaveBeenCalledWith('test_event', { property: 'value' });
    });

    it('should relay event to backend', async () => {
      (global.fetch as any).mockResolvedValue({ ok: true });

      track('test_event', { property: 'value' });

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/analytics/event',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            event: 'test_event',
            distinctId: 'test-distinct-id',
            properties: { property: 'value' },
          }),
        })
      );
    });

    it('should relay event even without PostHog key', async () => {
      process.env.VITE_POSTHOG_KEY = '';
      (global.fetch as any).mockResolvedValue({ ok: true });

      track('test_event', { property: 'value' });

      await new Promise(resolve => setTimeout(resolve, 0));

      expect(mockPostHog.capture).not.toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  describe('group', () => {
    it('should track group with PostHog', () => {
      group('company', 'acme', { name: 'Acme Corp' });

      expect(mockPostHog.group).toHaveBeenCalledWith('company', 'acme', { name: 'Acme Corp' });
    });

    it('should not group without API key', () => {
      process.env.VITE_POSTHOG_KEY = '';

      group('company', 'acme');

      expect(mockPostHog.group).not.toHaveBeenCalled();
    });
  });

  describe('convenience helpers', () => {
    it('should track pricing viewed', () => {
      trackPricingViewed('premium');

      expect(mockPostHog.capture).toHaveBeenCalledWith(Events.PRICING_VIEWED, { plan: 'premium' });
    });

    it('should track checkout started', () => {
      trackCheckoutStarted('mercadopago', 5, 'USD', 100);

      expect(mockPostHog.capture).toHaveBeenCalledWith(Events.CHECKOUT_STARTED, {
        provider: 'mercadopago',
        seats: 5,
        currency: 'USD',
        totalAmount: 100,
      });
    });

    it('should track subscription activated', () => {
      trackSubscriptionActivated('stripe', 'premium', 50, 'USD');

      expect(mockPostHog.capture).toHaveBeenCalledWith(Events.SUBSCRIPTION_ACTIVATED, {
        provider: 'stripe',
        planType: 'premium',
        amount: 50,
        currency: 'USD',
        revenue: 50,
      });
    });

    it('should track signup', () => {
      trackSignup('test@example.com', 'family');

      expect(mockPostHog.capture).toHaveBeenCalledWith(Events.SIGNUP_COMPLETED, {
        email: 'test@example.com',
        plan: 'family',
      });
    });
  });

  describe('Events constants', () => {
    it('should have all required event constants', () => {
      expect(Events.LANDING_VIEWED).toBe('landing_viewed');
      expect(Events.SIGNUP_STARTED).toBe('signup_started');
      expect(Events.SIGNUP_COMPLETED).toBe('signup_completed');
      expect(Events.ONBOARDING_STARTED).toBe('onboarding_started');
      expect(Events.ONBOARDING_COMPLETED).toBe('onboarding_completed');
      expect(Events.FIRST_DEVICE_LINKED).toBe('first_device_linked');
      expect(Events.PRICING_VIEWED).toBe('pricing_viewed');
      expect(Events.PLAN_SELECTED).toBe('plan_selected');
      expect(Events.CHECKOUT_STARTED).toBe('checkout_started');
      expect(Events.CHECKOUT_COMPLETED).toBe('checkout_completed');
      expect(Events.TRIAL_STARTED).toBe('trial_started');
      expect(Events.SUBSCRIPTION_ACTIVATED).toBe('subscription_activated');
      expect(Events.SUBSCRIPTION_CANCELLED).toBe('subscription_cancelled');
      expect(Events.CARBON_REPORT_VIEWED).toBe('carbon_report_viewed');
      expect(Events.CARBON_CREDITS_SEARCHED).toBe('carbon_credits_searched');
      expect(Events.CARBON_CREDITS_PURCHASED).toBe('carbon_credits_purchased');
      expect(Events.WHITE_LABEL_CONFIG_CREATED).toBe('white_label_config_created');
      expect(Events.DASHBOARD_VIEWED).toBe('dashboard_viewed');
      expect(Events.DEVICE_PAUSED).toBe('device_paused');
      expect(Events.DEVICE_RESUMED).toBe('device_resumed');
      expect(Events.SEVEN_DAY_INACTIVE).toBe('7d_inactive');
    });
  });
});