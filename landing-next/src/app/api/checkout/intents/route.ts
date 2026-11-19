import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { recordCheckoutIntent, incCheckoutSuccess, incCheckoutFailure } from '@/lib/metrics';

export const dynamic = 'force-dynamic';

/**
 * POST /api/checkout/intents
 * Records and initializes a checkout intent for observability and funnel tracking.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { planId = 'enterprise', amountUSD = 299.99, provider = 'mercadopago', email } = body;

    if (!planId) {
      incCheckoutFailure();
      return NextResponse.json({ success: false, error: 'planId is required' }, { status: 400 });
    }

    const intentId = `intent_${Date.now()}_${randomUUID().replace(/-/g, '').slice(0, 9)}`;

    recordCheckoutIntent('success', String(provider));
    incCheckoutSuccess();

    return NextResponse.json({
      success: true,
      intent_id: intentId,
      plan_id: planId,
      amount_usd: amountUSD,
      provider,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    incCheckoutFailure();
    console.error('[Checkout Intent] Error generating intent:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate checkout intent' },
      { status: 500 }
    );
  }
}
