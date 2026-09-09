import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const BACKEND_URL = getBackendBaseUrl();

/**
 * POST /api/checkout
 * Creates Mercado Pago checkout preference for authenticated user
 * 
 * Returns: { checkout_url, preference_id }
 * 
 * Errors:
 * - 401: User not authenticated
 * - 500: Backend API error
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Get authenticated user from Supabase
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[Checkout] Missing Supabase configuration');
      return NextResponse.json(
        { error: 'Service configuration error' },
        { status: 500 }
      );
    }

    // Get authorization token from request headers
    const authHeader = request.headers.get('authorization');
    const accessToken = authHeader?.replace('Bearer ', '');

    if (!accessToken) {
      return NextResponse.json(
        { error: 'Unauthorized - No authentication token provided' },
        { status: 401 }
      );
    }

    // Verify user session with Supabase
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      console.error('[Checkout] Authentication failed:', authError?.message);
      return NextResponse.json(
        { error: 'Unauthorized - Invalid or expired token' },
        { status: 401 }
      );
    }

    // 2. Prepare request body for backend
    const body = await request.json().catch(() => ({}));
    const {
      billingCycle = 'monthly',
      currency = 'USD',
    } = body;

    // Generate unique external reference for idempotency
    const externalReference = `BB-FAM-${user.id.slice(0, 8)}-${Date.now()}`;

    // 3. Call backend to create Mercado Pago preference
    const backendPayload = {
      payerEmail: user.email,
      billingCycle,
      currency,
      externalReference,
    };

    console.log('[Checkout] Creating preference for user:', {
      userId: user.id,
      email: user.email,
      billingCycle,
      externalReference,
    });

    const backendResponse = await fetch(`${BACKEND_URL}/api/payments/family-subscription`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken && { 'Authorization': `Bearer ${accessToken}` }),
      },
      body: JSON.stringify(backendPayload),
      signal: AbortSignal.timeout(30000), // 30 second timeout
    });

    if (!backendResponse.ok) {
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

    // 4. Extract checkout URL and preference ID
    // Backend returns: { success: true, plan: { init_point, id, ... }, pricing: { ... } }
    if (!data.plan?.init_point) {
      console.error('[Checkout] Invalid backend response:', data);
      return NextResponse.json(
        { error: 'Invalid response from payment service' },
        { status: 500 }
      );
    }

    // 5. Log checkout initiation for analytics
    console.log('[Checkout] Preference created successfully:', {
      userId: user.id,
      preferenceId: data.plan.id,
      externalReference,
      checkoutUrl: data.plan.init_point,
    });

    // 6. Return checkout URL and preference ID to frontend
    return NextResponse.json({
      checkout_url: data.plan.init_point,
      preference_id: data.plan.id,
      external_reference: externalReference,
    });

  } catch (error) {
    console.error('[Checkout] Unexpected error:', error);
    
    // Handle timeout errors
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timeout - Please try again' },
        { status: 504 }
      );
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
