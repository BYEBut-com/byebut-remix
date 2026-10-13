'use client';

/**
 * useSubscription — resolves whether the current user has an active subscription.
 *
 * Resolution order:
 *   1. user_metadata.subscription (zero-latency, set by server webhook)
 *   2. /api/payments/subscription/status (proxies to Express backend)
 *   3. Graceful fallback → hasActiveSubscription: false
 *
 * Data source note:
 *   user_metadata.subscription is populated by the payment webhook handler when a
 *   subscription is confirmed. The API endpoint is used as fallback for users whose
 *   metadata has not been updated yet (e.g., new subscriptions or cached clients).
 */

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase-client';

export interface SubscriptionStatus {
  hasActiveSubscription: boolean;
  plan: string | null;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | null;
  expiresAt: string | null;
}

const INITIAL_STATUS: SubscriptionStatus = {
  hasActiveSubscription: false,
  plan: null,
  status: null,
  expiresAt: null,
};

export function useSubscription() {
  const [subscription, setSubscription] = useState<SubscriptionStatus>(INITIAL_STATUS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchSubscription() {
      try {
        // Source 1: user_metadata.subscription (fastest path, no network round-trip)
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          // Not authenticated — remain at default (false)
          return;
        }

        const meta = user.user_metadata?.subscription as
          | {
              status?: string;
              plan?: string;
              expires_at?: string;
            }
          | undefined;

        if (meta?.status) {
          const activeStatuses = ['active', 'trialing'];
          if (!cancelled) {
            setSubscription({
              hasActiveSubscription: activeStatuses.includes(meta.status),
              plan: meta.plan ?? null,
              status: (meta.status as SubscriptionStatus['status']) ?? null,
              expiresAt: meta.expires_at ?? null,
            });
          }
          return;
        }

        // Source 2: API endpoint (Express backend — may be unavailable in dev/staging)
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData.session?.access_token;

          if (!accessToken) return;

          const res = await fetch('/api/payments/subscription/status', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });

          if (res.ok) {
            const data = (await res.json()) as {
              hasActiveSubscription?: boolean;
              plan?: string;
              status?: string;
              expiresAt?: string;
            };

            if (!cancelled) {
              setSubscription({
                hasActiveSubscription: data.hasActiveSubscription ?? false,
                plan: data.plan ?? null,
                status: (data.status as SubscriptionStatus['status']) ?? null,
                expiresAt: data.expiresAt ?? null,
              });
            }
          }
          // Non-OK responses → stay at default (graceful degradation)
        } catch {
          // Network/backend unavailable — stay at default
        }
      } catch {
        // Supabase auth error — stay at default
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchSubscription();

    return () => {
      cancelled = true;
    };
  }, []);

  return { subscription, isLoading };
}
