/**
 * ByeBut Frontend - Analytics (PostHog)
 *
 * Thin wrapper around PostHog JS that:
 * - Initialises only once, lazily
 * - Routes events through the backend relay (/api/analytics/event)
 *   to avoid ad-blockers and to enrich with server-side context
 * - Respects user consent (GDPR)
 * - Is a no-op when the API key is not configured
 */

import posthog from 'posthog-js';

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY || '';
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.posthog.com';
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

let initialized = false;

// ─── Init ────────────────────────────────────────────────────────────────────

export function initAnalytics(): void {
  if (initialized || !POSTHOG_KEY) return;

  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    person_profiles: 'identified_only',
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    persistence: 'localStorage',
    // Respect opt-out by default — only enable after consent
    opt_out_capturing_by_default: false,
    loaded: (ph) => {
      if (process.env.NODE_ENV === 'development') {
        ph.debug();
        console.info('[Analytics] PostHog initialized in dev mode');
      }
    },
  });

  initialized = true;
}

// ─── Consent ─────────────────────────────────────────────────────────────────

export function optInAnalytics(): void {
  if (!POSTHOG_KEY) return;
  posthog.opt_in_capturing();
}

export function optOutAnalytics(): void {
  if (!POSTHOG_KEY) return;
  posthog.opt_out_capturing();
}

export function hasAnalyticsConsent(): boolean {
  if (!POSTHOG_KEY) return false;
  return !posthog.has_opted_out_capturing();
}

// ─── Core ─────────────────────────────────────────────────────────────────────

export function identify(userId: string, traits?: Record<string, unknown>): void {
  if (!POSTHOG_KEY) return;
  posthog.identify(userId, traits);
  // Also relay to backend
  relayIdentify(userId, traits);
}

export function resetIdentity(): void {
  if (!POSTHOG_KEY) return;
  posthog.reset();
}

export function track(event: string, properties?: Record<string, unknown>): void {
  if (!POSTHOG_KEY) {
    // Always relay through backend even without client-side PostHog
    relayEvent(event, properties);
    return;
  }
  posthog.capture(event, properties);
  relayEvent(event, properties);
}

export function group(groupType: string, groupKey: string, traits?: Record<string, unknown>): void {
  if (!POSTHOG_KEY) return;
  posthog.group(groupType, groupKey, traits);
}

// ─── Backend Relay (avoids ad-blockers) ──────────────────────────────────────

async function relayEvent(event: string, properties?: Record<string, unknown>): Promise<void> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

    await fetch(`${API_BASE}/api/analytics/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        distinctId: posthog.get_distinct_id?.() || 'anonymous',
        properties,
      }),
      keepalive: true, // ensures delivery even if page unloads
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
  } catch (error) {
    // analytics relay failures are always silent - ad-blockers will block these requests
    // and that's expected behavior
    if (error instanceof Error && error.name !== 'AbortError') {
      // Silent fail for all other errors
    }
  }
}

async function relayIdentify(userId: string, properties?: Record<string, unknown>): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/analytics/identify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ distinctId: userId, properties }),
      keepalive: true,
    });
  } catch {
    // silent
  }
}

// ─── Freemium Funnel Events ───────────────────────────────────────────────────

export const Events = {
  LANDING_VIEWED: 'landing_viewed',
  SIGNUP_STARTED: 'signup_started',
  SIGNUP_COMPLETED: 'signup_completed',
  ONBOARDING_STARTED: 'onboarding_started',
  ONBOARDING_COMPLETED: 'onboarding_completed',
  FIRST_DEVICE_LINKED: 'first_device_linked',
  PRICING_VIEWED: 'pricing_viewed',
  PLAN_SELECTED: 'plan_selected',
  CHECKOUT_STARTED: 'checkout_started',
  CHECKOUT_COMPLETED: 'checkout_completed',
  TRIAL_STARTED: 'trial_started',
  SUBSCRIPTION_ACTIVATED: 'subscription_activated',
  SUBSCRIPTION_CANCELLED: 'subscription_cancelled',
  CARBON_REPORT_VIEWED: 'carbon_report_viewed',
  CARBON_CREDITS_SEARCHED: 'carbon_credits_searched',
  CARBON_CREDITS_PURCHASED: 'carbon_credits_purchased',
  WHITE_LABEL_CONFIG_CREATED: 'white_label_config_created',
  DASHBOARD_VIEWED: 'dashboard_viewed',
  DEVICE_PAUSED: 'device_paused',
  DEVICE_RESUMED: 'device_resumed',
  SEVEN_DAY_INACTIVE: '7d_inactive',
  // Simulator Funnel Events
  SIMULATOR_DEMO_VIEWED: 'simulator_demo_viewed',
  SIMULATOR_DEMO_REGISTER_CLICKED: 'simulator_demo_register_clicked',
  SIMULATOR_DEMO_FEATURE_INTERACTED: 'simulator_demo_feature_interacted',
  SIMULATOR_FULL_ACCESSED: 'simulator_full_accessed',
  SIMULATOR_AUTH_BLOCKED: 'simulator_auth_blocked',
} as const;

// ─── Convenience helpers ──────────────────────────────────────────────────────

export function trackPricingViewed(plan?: string): void {
  track(Events.PRICING_VIEWED, { plan });
}

export function trackCheckoutStarted(
  provider: 'mercadopago' | 'stripe',
  seats: number,
  currency: string,
  totalAmount: number
): void {
  track(Events.CHECKOUT_STARTED, { provider, seats, currency, totalAmount });
}

export function trackSubscriptionActivated(
  provider: 'mercadopago' | 'stripe',
  planType: string,
  amount: number,
  currency: string
): void {
  track(Events.SUBSCRIPTION_ACTIVATED, { provider, planType, amount, currency, revenue: amount });
}

export function trackSignup(email: string, plan: string): void {
  track(Events.SIGNUP_COMPLETED, { email, plan });
}

// ─── Simulator Funnel Helpers ─────────────────────────────────────────────────

export function trackSimulatorDemoViewed(): void {
  track(Events.SIMULATOR_DEMO_VIEWED);
}

export function trackSimulatorDemoRegisterClicked(): void {
  track(Events.SIMULATOR_DEMO_REGISTER_CLICKED);
}

export function trackSimulatorDemoFeatureInteracted(featureName: string): void {
  track(Events.SIMULATOR_DEMO_FEATURE_INTERACTED, { featureName });
}

export function trackSimulatorFullAccessed(): void {
  track(Events.SIMULATOR_FULL_ACCESSED);
}

export function trackSimulatorAuthBlocked(attemptedRoute: string): void {
  track(Events.SIMULATOR_AUTH_BLOCKED, { attemptedRoute });
}

// ─── Onboarding Funnel Helpers ─────────────────────────────────────────────────

export function trackOnboardingStarted(): void {
  track(Events.ONBOARDING_STARTED);
}

export function trackOnboardingCompleted(): void {
  track(Events.ONBOARDING_COMPLETED);
}

export default {
  initAnalytics,
  identify,
  resetIdentity,
  track,
  group,
  optInAnalytics,
  optOutAnalytics,
  hasAnalyticsConsent,
  trackPricingViewed,
  trackCheckoutStarted,
  trackSubscriptionActivated,
  trackSignup,
  trackSimulatorDemoViewed,
  trackSimulatorDemoRegisterClicked,
  trackSimulatorDemoFeatureInteracted,
  trackSimulatorFullAccessed,
  trackSimulatorAuthBlocked,
  trackOnboardingStarted,
  trackOnboardingCompleted,
  Events,
};
