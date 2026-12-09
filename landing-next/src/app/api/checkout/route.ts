import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { recordCheckoutIntent } from '@/lib/metrics';

const BACKEND_URL = getBackendBaseUrl();
const FAMILY_PLAN_IDS = new Set(['family-basic', 'family-premium']);
const SUPPORTED_BILLING_CYCLES = new Set(['monthly', 'annual']);

/**
 * POST /api/checkout
 * Creates Mercado Pago checkout preference for authenticated users or corporate guests.
 *
 * Returns: { checkout_url, preference_id, external_reference }
 */
export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    // Read payload body early
    const body = await request.json().catch(() => ({}));
    const { billingCycle, currency = 'UYU', planId } = body;

    if (!planId || !FAMILY_PLAN_IDS.has(planId)) {
      return NextResponse.json(
        {
          error: 'CHECKOUT_NOT_AVAILABLE',
          message: 'Solo los planes Familiar Básico y Premium pueden iniciar checkout.',
        },
        { status: 400 }
      );
    }

    if (!SUPPORTED_BILLING_CYCLES.has(billingCycle)) {
      return NextResponse.json(
        {
          error: 'INVALID_BILLING_CYCLE',
          message: 'billingCycle debe ser monthly o annual.',
        },
        { status: 400 }
      );
    }

    // 1. Check for authenticated user token
    const authHeader = request.headers.get('authorization');
    let accessToken = authHeader?.replace('Bearer ', '');

    if (!accessToken) {
      const cookieHeader = request.headers.get('cookie');
      if (cookieHeader) {
        const cookies = cookieHeader.split(';').map((c) => c.trim());
        const byebutCookie = cookies.find((c) => c.startsWith('byebut_session='));
        if (byebutCookie) {
          accessToken = byebutCookie.split('=')[1];
        } else {
          const sbCookie = cookies.find((c) => c.startsWith('sb-') && c.includes('-auth-token'));
          if (sbCookie) {
            try {
              const parsed = JSON.parse(decodeURIComponent(sbCookie.split('=')[1]));
              accessToken = parsed.access_token || parsed;
            } catch {
              // ignore
            }
          }
        }
      }
    }

    let userEmail: string | null = null;
    let userId: string | null = null;

    if (accessToken && supabaseUrl && supabaseAnonKey) {
      const supabase = createClient(supabaseUrl, supabaseAnonKey);
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser(accessToken);
      if (!authError && user?.email) {
        userEmail = user.email;
        userId = user.id;
      }
    }

    // 2. Fallback to guest email for corporate / enterprise self-service
    if (!userEmail && body.payerEmail && String(body.payerEmail).includes('@')) {
      userEmail = String(body.payerEmail).trim().toLowerCase();
    }

    if (!userEmail) {
      recordCheckoutIntent('failure', 'mercadopago');
      return NextResponse.json(
        { error: 'Unauthorized - Inicia sesión o ingresa un email válido para continuar el pago' },
        { status: 401 }
      );
    }

    // Generate unique external reference for idempotency
    const prefix = userId
      ? `BB-FAM-${userId.slice(0, 8)}`
      : `BB-FAM-${Date.now().toString().slice(-8)}`;
    const externalReference = `${prefix}-${Date.now().toString().slice(-6)}`;

    // 3. Create only the supported recurring family subscription. The backend
    // derives the amount from its pricing catalog; client price fields are ignored.
    const backendResponse = await fetch(`${BACKEND_URL}/api/payments/family-subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: JSON.stringify({
        planId,
        payerEmail: userEmail,
        billingCycle,
        currency,
        externalReference,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!backendResponse.ok) {
      recordCheckoutIntent('failure', 'mercadopago');
      const errorData = await backendResponse.json().catch(() => ({
        error: 'BACKEND_ERROR',
        message: 'Backend request failed',
      }));

      console.error('[Checkout] Backend error:', {
        status: backendResponse.status,
        error: errorData,
      });

      return NextResponse.json(
        {
          error: errorData.error || 'Payment service error',
          message: errorData.message || 'Failed to create checkout preference',
        },
        { status: backendResponse.status }
      );
    }

    const data = await backendResponse.json();
    const checkoutUrl =
      data.order?.init_point ||
      data.order?.initPoint ||
      data.plan?.initPoint ||
      data.plan?.init_point ||
      data.checkout_url ||
      data.initPoint;
    const preferenceId = data.order?.id || data.plan?.id || data.preference_id;

    if (!checkoutUrl) {
      recordCheckoutIntent('failure', 'mercadopago');
      console.error('[Checkout] Invalid backend response:', data);
      return NextResponse.json({ error: 'Invalid response from payment service' }, { status: 500 });
    }

    recordCheckoutIntent('success', 'mercadopago');

    return NextResponse.json({
      checkout_url: checkoutUrl,
      preference_id: preferenceId,
      external_reference: externalReference,
    });
  } catch (error) {
    recordCheckoutIntent('failure', 'mercadopago');
    console.error('[Checkout] Unexpected error:', error);

    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json({ error: 'Request timeout - Please try again' }, { status: 504 });
    }

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'An unexpected error occurred',
      },
      { status: 500 }
    );
  }
}
