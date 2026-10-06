/**
 * ByeBut Backend - Analytics Service (PostHog)
 *
 * Server-side analytics for freemium conversion tracking.
 * Uses PostHog Node SDK for:
 *  - Funnel tracking (signup → trial → paid)
 *  - Feature adoption events
 *  - Churn signals
 *  - Revenue attribution
 *
 * PostHog is GDPR-compliant by default when self-hosted or EU cloud.
 * Events are batched and sent asynchronously — no blocking on the request path.
 */

import { PostHog } from 'posthog-node';
import { emitServiceWarning } from '../utils/optionalServiceLogging.js';

// ─── Config ──────────────────────────────────────────────────────────────────

const posthogApiKey = process.env.POSTHOG_API_KEY || '';
const posthogHost = process.env.POSTHOG_HOST || 'https://eu.posthog.com';
const ANALYTICS_ENABLED = !!posthogApiKey && process.env.NODE_ENV !== 'test';

let client: PostHog | null = null;

if (ANALYTICS_ENABLED) {
  client = new PostHog(posthogApiKey, {
    host: posthogHost,
    flushAt: 20, // batch size before auto-flush
    flushInterval: 10000, // flush every 10 s
  });
  console.info('[Analytics] ✅ PostHog connected:', posthogHost);
} else {
  emitServiceWarning('Analytics', 'PostHog disabled (POSTHOG_API_KEY not set or test mode)', {
    required: false,
  });
}

export function isAnalyticsEnabled(): boolean {
  return ANALYTICS_ENABLED;
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AnalyticsEvent {
  event: string;
  distinctId: string;
  properties?: Record<string, unknown>;
  timestamp?: Date;
}

export interface IdentifyPayload {
  distinctId: string;
  properties: Record<string, unknown>;
}

// ─── Core tracking methods ────────────────────────────────────────────────────

/**
 * Track a single event. Non-blocking — failures are silently swallowed.
 */
export function track(payload: AnalyticsEvent): void {
  if (!client) return;
  try {
    client.capture({
      distinctId: payload.distinctId,
      event: payload.event,
      properties: payload.properties || {},
      timestamp: payload.timestamp,
    });
  } catch (err) {
    console.warn('[Analytics] track error (non-fatal):', err instanceof Error ? err.message : err);
  }
}

/**
 * Identify a user with traits (called on registration/login).
 */
export function identify(payload: IdentifyPayload): void {
  if (!client) return;
  try {
    client.identify({ distinctId: payload.distinctId, properties: payload.properties });
  } catch (err) {
    console.warn(
      '[Analytics] identify error (non-fatal):',
      err instanceof Error ? err.message : err
    );
  }
}

/**
 * Associate a user with a group (org/tenant level analytics).
 */
export function groupIdentify(
  groupType: string,
  groupKey: string,
  properties: Record<string, unknown>
): void {
  if (!client) return;
  try {
    client.groupIdentify({ groupType, groupKey, properties });
  } catch (err) {
    console.warn(
      '[Analytics] groupIdentify error (non-fatal):',
      err instanceof Error ? err.message : err
    );
  }
}

// ─── Freemium funnel events ───────────────────────────────────────────────────
// These are the standard events tracked throughout the conversion funnel.
// Keep event names stable — they power PostHog funnels and cohorts.

export const AnalyticsEvents = {
  // Acquisition
  LANDING_VIEWED: 'landing_viewed',
  SIGNUP_STARTED: 'signup_started',
  SIGNUP_COMPLETED: 'signup_completed',
  EMAIL_VERIFIED: 'email_verified',

  // Onboarding
  ONBOARDING_STARTED: 'onboarding_started',
  ONBOARDING_COMPLETED: 'onboarding_completed',
  FIRST_DEVICE_LINKED: 'first_device_linked',
  FIRST_RULE_CREATED: 'first_rule_created',

  // Engagement (activation signals)
  DASHBOARD_VIEWED: 'dashboard_viewed',
  DEVICE_PAUSED: 'device_paused',
  DEVICE_RESUMED: 'device_resumed',
  CARBON_REPORT_VIEWED: 'carbon_report_viewed',
  SWARM_PANEL_OPENED: 'swarm_panel_opened',

  // Freemium conversion
  PRICING_VIEWED: 'pricing_viewed',
  PLAN_SELECTED: 'plan_selected',
  CHECKOUT_STARTED: 'checkout_started', // MP or Stripe
  CHECKOUT_COMPLETED: 'checkout_completed',
  TRIAL_STARTED: 'trial_started',
  TRIAL_EXPIRED: 'trial_expired',
  SUBSCRIPTION_ACTIVATED: 'subscription_activated',
  SUBSCRIPTION_CANCELLED: 'subscription_cancelled',

  // Retention / churn signals
  SEVEN_DAY_INACTIVE: '7d_inactive',
  THIRTY_DAY_INACTIVE: '30d_inactive',
  DEVICE_REMOVED: 'device_removed',
  ACCOUNT_DELETED: 'account_deleted',

  // White-label
  WHITE_LABEL_CONFIG_CREATED: 'white_label_config_created',
  WHITE_LABEL_DOMAIN_SET: 'white_label_domain_set',

  // Carbon credits
  CARBON_CREDITS_SEARCHED: 'carbon_credits_searched',
  CARBON_CREDITS_PURCHASED: 'carbon_credits_purchased',
} as const;

// ─── High-level helpers ───────────────────────────────────────────────────────

export function trackSignup(userId: string, email: string, plan: string): void {
  identify({
    distinctId: userId,
    properties: { email, plan, createdAt: new Date().toISOString() },
  });
  track({
    event: AnalyticsEvents.SIGNUP_COMPLETED,
    distinctId: userId,
    properties: { email, plan },
  });
}

export function trackCheckout(
  userId: string,
  provider: 'mercadopago' | 'stripe',
  seats: number,
  currency: string,
  totalAmount: number
): void {
  track({
    event: AnalyticsEvents.CHECKOUT_STARTED,
    distinctId: userId,
    properties: { provider, seats, currency, totalAmount },
  });
}

export function trackSubscriptionActivated(
  userId: string,
  provider: 'mercadopago' | 'stripe',
  planType: string,
  amount: number,
  currency: string
): void {
  track({
    event: AnalyticsEvents.SUBSCRIPTION_ACTIVATED,
    distinctId: userId,
    properties: { provider, planType, amount, currency, revenue: amount },
  });
}

export function trackCarbonPurchase(
  userId: string,
  organizationId: string,
  totalTons: number,
  totalPrice: number,
  registries: string[]
): void {
  track({
    event: AnalyticsEvents.CARBON_CREDITS_PURCHASED,
    distinctId: userId,
    properties: { organizationId, totalTons, totalPrice, registries },
  });
}

/**
 * Flush all pending events — call this on graceful shutdown.
 */
export async function shutdownAnalytics(): Promise<void> {
  if (client) {
    await client.shutdown();
    console.info('[Analytics] PostHog flushed and shutdown.');
  }
}

export default {
  track,
  identify,
  groupIdentify,
  trackSignup,
  trackCheckout,
  trackSubscriptionActivated,
  trackCarbonPurchase,
  shutdownAnalytics,
  isAnalyticsEnabled,
  AnalyticsEvents,
};
