import { NextRequest, NextResponse } from 'next/server';
import { getBackendBaseUrl } from '@/lib/backendUrl';

// Normalised shape expected by useSubscription hook (landing-next/src/hooks/useSubscription.ts)
interface NormalisedSubscriptionStatus {
  hasActiveSubscription: boolean;
  plan: string | null;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | null;
  expiresAt: string | null;
  trialEndsAt: string | null;
}

// Raw shape returned by Express GET /api/payments/subscription/status
interface ExpressSubscriptionResponse {
  exists?: boolean;
  subscription?: {
    status?: string;
    planType?: string;
    currentPeriodEndsAt?: string | null;
    trialEndsAt?: string | null;
  } | null;
}

// 'trial' cuenta como acceso: el trial de 7 días DEBE desbloquear los módulos
// pagos durante su vigencia (si no, el usuario ve paywall el día 0).
const ACTIVE_STATUSES = new Set(['active', 'trialing', 'trial']);

function normalise(raw: ExpressSubscriptionResponse): NormalisedSubscriptionStatus {
  const sub = raw.subscription;
  if (!raw.exists || !sub) {
    return {
      hasActiveSubscription: false,
      plan: null,
      status: null,
      expiresAt: null,
      trialEndsAt: null,
    };
  }

  // Map Express status values → the union expected by the hook
  const statusMap: Record<string, NormalisedSubscriptionStatus['status']> = {
    active: 'active',
    trialing: 'trialing',
    trial: 'trialing',
    past_due: 'past_due',
    canceled: 'canceled',
    cancelled: 'canceled',
  };
  const mappedStatus = statusMap[sub.status ?? ''] ?? null;

  return {
    hasActiveSubscription: ACTIVE_STATUSES.has(sub.status ?? ''),
    plan: sub.planType ?? null,
    status: mappedStatus,
    expiresAt: sub.currentPeriodEndsAt ?? sub.trialEndsAt ?? null,
    trialEndsAt: sub.trialEndsAt ?? null,
  };
}

export async function GET(request: NextRequest) {
  try {
    const accessToken = request.headers.get('authorization')?.replace('Bearer ', '');

    if (!accessToken) {
      return NextResponse.json(
        { hasActiveSubscription: false, plan: null, status: null, expiresAt: null },
        { status: 401 }
      );
    }

    // Resolve backend URL server-side (avoids window reference on Node runtime)
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

    const response = await fetch(`${backendUrl}/api/payments/subscription/status`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      // Preserve authentication errors, graceful degradation for other errors
      if (response.status === 401) {
        const errorData = await response.json().catch(() => ({ error: 'Unauthorized' }));
        return NextResponse.json(errorData, { status: 401 });
      }
      // Graceful degradation — treat other non-2xx as "no subscription"
      return NextResponse.json({
        hasActiveSubscription: false,
        plan: null,
        status: null,
        expiresAt: null,
      });
    }

    const raw = (await response.json().catch(() => ({}))) as ExpressSubscriptionResponse;
    return NextResponse.json(normalise(raw));
  } catch {
    // Network or parse error — graceful degradation
    return NextResponse.json({
      hasActiveSubscription: false,
      plan: null,
      status: null,
      expiresAt: null,
    });
  }
}
