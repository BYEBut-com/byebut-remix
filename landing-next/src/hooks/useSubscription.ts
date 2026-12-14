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
import { supabase } from '@/lib/supabase';

export interface SubscriptionStatus {
  hasActiveSubscription: boolean;
  plan: string | null;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | null;
  expiresAt: string | null;
  /** Fecha de fin del trial (solo trials). null para suscripciones pagas. */
  trialEndsAt: string | null;
}

const INITIAL_STATUS: SubscriptionStatus = {
  hasActiveSubscription: false,
  plan: null,
  status: null,
  expiresAt: null,
  trialEndsAt: null,
};

/** Status values ByeBut considers "active" for access gating.
 *  'trial' (Express) cuenta: el trial debe desbloquear módulos pagos. */
const ACTIVE_STATUSES = new Set(['active', 'trialing', 'trial']);

/**
 * Validates a raw status string against the allowed union.
 * Payment providers (MercadoPago) use variants like 'trial', 'authorized',
 * 'expired', 'cancelled' (British spelling) that are not in our union — treat them
 * as null rather than letting an invalid value silently pass the type system.
 */
const VALID_STATUSES = new Set<NonNullable<SubscriptionStatus['status']>>([
  'active',
  'trialing',
  'past_due',
  'canceled',
]);

function safeStatus(raw: string | undefined): SubscriptionStatus['status'] {
  if (!raw) return null;
  return VALID_STATUSES.has(raw as NonNullable<SubscriptionStatus['status']>)
    ? (raw as NonNullable<SubscriptionStatus['status']>)
    : null;
}

export function useSubscription() {
  const [subscription, setSubscription] = useState<SubscriptionStatus>(INITIAL_STATUS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchSubscription() {
      try {
        if (!supabase) return;
        // Source 1: user_metadata.subscription (fastest path, no network round-trip)
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          // Not authenticated — remain at default (false)
          return;
        }

        // Admin bypass: roles admin/super_admin ven todos los módulos sin
        // paywall (mismo criterio que isInternalIDEUser en lib/ide-access.ts).
        const role = user.app_metadata?.role;
        if (role === 'admin' || role === 'super_admin') {
          if (!cancelled) {
            setSubscription({
              hasActiveSubscription: true,
              plan: 'admin',
              status: 'active',
              expiresAt: null,
              trialEndsAt: null,
            });
          }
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
          if (!cancelled) {
            setSubscription({
              hasActiveSubscription: ACTIVE_STATUSES.has(meta.status),
              plan: meta.plan ?? null,
              status: safeStatus(meta.status),
              expiresAt: meta.expires_at ?? null,
              trialEndsAt: null,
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
              trialEndsAt?: string;
            };

            if (!cancelled) {
              setSubscription({
                hasActiveSubscription: data.hasActiveSubscription ?? false,
                plan: data.plan ?? null,
                status: safeStatus(data.status),
                expiresAt: data.expiresAt ?? null,
                trialEndsAt: data.trialEndsAt ?? null,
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
