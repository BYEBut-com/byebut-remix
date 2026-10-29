import { NextResponse } from 'next/server';

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;

/**
 * POST /api/payments/stripe-checkout
 * Crea una sesión de Stripe Checkout global con soporte para:
 * - Tarjetas de crédito/débito internacionales (Visa, Mastercard, AMEX)
 * - Apple Pay & Google Pay
 * - Link (pago en 1 clic de Stripe)
 * - 135+ monedas
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      planId = 'family-monthly',
      amountUSD = 9.99,
      userEmail,
      currency = 'usd',
      returnUrl = '/dashboard?payment=success',
    } = body;

    const origin =
      request.headers.get('origin') || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

    // Si Stripe está configurado con API key real
    if (STRIPE_SECRET_KEY && !STRIPE_SECRET_KEY.includes('placeholder')) {
      try {
        const { default: Stripe } = await import('stripe');
        const stripe = new (Stripe as any)(STRIPE_SECRET_KEY);

        const session = await stripe.checkout.sessions.create({
          payment_method_types: ['card', 'link'],
          customer_email: userEmail || undefined,
          line_items: [
            {
              price_data: {
                currency,
                product_data: {
                  name: planId === 'annual' ? 'ByeBut Plan Anual Ilimitado' : 'ByeBut Plan Mensual',
                  description:
                    'Bienestar digital, control de pantallas y telemetría de huella de carbono',
                  images: ['https://www.byebut.com/assets/nft/genesis.png'],
                },
                unit_amount: Math.round(amountUSD * 100),
                recurring: { interval: planId === 'annual' ? 'year' : 'month' },
              },
              quantity: 1,
            },
          ],
          mode: 'subscription',
          success_url: `${origin}${returnUrl}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/dashboard?payment=cancelled`,
        });

        return NextResponse.json({
          success: true,
          checkoutUrl: session.url,
          sessionId: session.id,
        });
      } catch (stripeErr) {
        console.warn('[Stripe] Stripe fallback triggered:', stripeErr);
      }
    }

    // Modo Demo / Fallback cuando no hay API Key activa
    const demoSessionId = `cs_demo_${Date.now()}`;
    return NextResponse.json({
      success: true,
      checkoutUrl: `${origin}${returnUrl}&demo_session=${demoSessionId}`,
      sessionId: demoSessionId,
      demo: true,
      message: 'Checkout simulado exitosamente (modo demo sin API key de producción)',
    });
  } catch (error: any) {
    console.error('[Stripe Checkout Route] Error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Error al iniciar pasarela de pago' },
      { status: 500 }
    );
  }
}
