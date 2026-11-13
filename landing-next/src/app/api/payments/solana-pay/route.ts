import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { resolvePlan } from '@/lib/plan-pricing';
import { getAuthenticatedUser } from '@/lib/api-auth';

// Dirección corporativa / tesorería de ByeBut en Solana (Mainnet / Devnet)
const BYEBUT_SOLANA_TREASURY =
  process.env.SOLANA_TREASURY_ADDRESS || '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const USDC_SOLANA_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

/**
 * POST /api/payments/solana-pay
 * Genera una solicitud de pago estándar Solana Pay (300-350ms settlement).
 * Soporta cobro en USDC (stablecoin) o SOL con 0% de comisiones bancarias.
 *
 * El monto SIEMPRE se resuelve server-side desde planId/billingCycle
 * (ver @byebut/pricing). El cliente no puede enviar amountUSD.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { planId, billingCycle, userEmail, payerWallet } = body;

    const plan = resolvePlan(planId, billingCycle);
    if (!plan) {
      return NextResponse.json(
        { success: false, error: 'PLAN_NOT_FOUND', message: 'Plan inválido para Solana Pay' },
        { status: 400 }
      );
    }

    const amountUSD = plan.amountUSD;
    const planName = plan.displayName;

    const user = await getAuthenticatedUser(request);
    const payerLabel = user?.email || userEmail || 'ANON';

    // Generar referencia criptográfica única para tracking on-chain
    const reference = `0x${createHash('sha256')
      .update(`BYEBUT-SOLPAY:${payerLabel}:${Date.now()}`)
      .digest('hex')
      .slice(0, 32)}`;

    // Solana Pay URL Spec (BIP-21 style for Solana)
    const label = encodeURIComponent('ByeBut Digital Wellness');
    const message = encodeURIComponent(`Suscripción ${planName}`);
    const memo = encodeURIComponent(
      `BB-${String(plan.planKey)}-${Date.now().toString().slice(-6)}`
    );

    // Formato estándar Solana Pay URL
    const solanaPayUrl = `solana:${BYEBUT_SOLANA_TREASURY}?amount=${amountUSD}&spl-token=${USDC_SOLANA_MINT}&reference=${reference}&label=${label}&message=${message}&memo=${memo}`;

    // Fallback SOL transfer url
    const solEquivalent = Number((amountUSD / 180).toFixed(4)); // Precio de referencia SOL ~$180
    const solPayUrl = `solana:${BYEBUT_SOLANA_TREASURY}?amount=${solEquivalent}&reference=${reference}&label=${label}&message=${message}&memo=${memo}`;

    return NextResponse.json({
      success: true,
      data: {
        solanaPayUrl,
        solPayUrl,
        reference,
        amountUSD,
        amountSOL: solEquivalent,
        currency: 'USDC (Solana SPL)',
        treasuryAddress: BYEBUT_SOLANA_TREASURY,
        network: 'Solana (300ms Block Time)',
        expectedSettlementTime: '300 - 350 ms',
        networkFeeUSD: 0.00025,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      },
    });
  } catch (error: any) {
    console.error('[Solana Pay Route] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error generando orden de Solana Pay' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/payments/solana-pay?reference=...
 * Consulta el estado de una referencia de pago.
 *
 * NOTA: esta ruta NO verifica on-chain — devuelve `pending` hasta que exista
 * un verificador real contra la RPC de Solana. Nunca reportar `confirmed: true`
 * sin evidencia de la transacción.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reference = searchParams.get('reference');

    if (!reference) {
      return NextResponse.json({ success: false, error: 'Referencia requerida' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      confirmed: false,
      reference,
      status: 'pending_onchain_verification',
      network: 'Solana',
      note: 'La verificación on-chain aún no está implementada; el estado es tentativo.',
    });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Error verificando transacción' },
      { status: 500 }
    );
  }
}
