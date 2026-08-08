/**
 * PostHog Analytics Configuration
 * 
 * Product analytics, session recording, and feature flags.
 * 
 * Environment variable: NEXT_PUBLIC_POSTHOG_KEY
 */

import posthog from 'posthog-js';

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://app.posthog.com';

export function initPostHog() {
  if (typeof window !== 'undefined' && POSTHOG_KEY) {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      capture_pageview: true,
      capture_pageleave: true,
      capture_clicks: true,
      capture_form_submissions: true,
      capture_form_interactions: true,
      autocapture: true,
      session_recording: {
        maskAllInputs: true,
        maskInputOptions: {
          password: true,
          email: true,
        },
      },
      persistence: 'localStorage',
      loaded: (ph) => {
        // Only capture in production or with explicit consent
        if (process.env.NODE_ENV === 'production') {
          ph.opt_in_capturing();
        } else {
          ph.opt_out_capturing();
        }
      },
    });
  }
}

export function trackEvent(eventName: string, properties?: Record<string, unknown>) {
  if (typeof window !== 'undefined' && POSTHOG_KEY) {
    posthog.capture(eventName, properties);
  }
}

export function identifyUser(userId: string, properties?: Record<string, unknown>) {
  if (typeof window !== 'undefined' && POSTHOG_KEY) {
    posthog.identify(userId, properties);
  }
}

export function resetUser() {
  if (typeof window !== 'undefined' && POSTHOG_KEY) {
    posthog.reset();
  }
}

export function isFeatureEnabled(featureFlag: string): boolean {
  if (typeof window !== 'undefined' && POSTHOG_KEY) {
    return posthog.isFeatureEnabled(featureFlag);
  }
  return false;
}

export { posthog };
