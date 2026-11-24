import { randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { NextResponse } from 'next/server';
import { resolvePlan, type BillingCycle } from '@/lib/plan-pricing';

/**
 * POST /api/payments/pix
 * Genera código Pix dinámico (QR Code + Copia e Cola) para Brasil / LATAM.
 *
 * El monto SIEMPRE se resuelve server-side desde planId/billingCycle.
 * El cliente no puede enviar amountBRL.
 *
 * NOTA: los precios BRL son provisionales (pendiente integración real de
 * cotización Mercado Pago). Se centralizan acá hasta definir el modelo.
 */
const PIX_PRICE_BRL: Record<string, Record<BillingCycle, number>> = {
  premium: { monthly: 29.9, annual: 249.0 },
  basic: { monthly: 19.9, annual: 199.0 },
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { planId, billingCycle } = body;

    const plan = resolvePlan(planId, billingCycle);
    if (!plan) {
      return NextResponse.json(
        { success: false, error: 'PLAN_NOT_FOUND', message: 'Plan inválido para Pix' },
        { status: 400 }
      );
    }

    const planPrices = PIX_PRICE_BRL[plan.planKey];
    if (!planPrices) {
      return NextResponse.json(
        { success: false, error: 'PLAN_NOT_SUPPORTED', message: 'Plan no disponible para Pix' },
        { status: 400 }
      );
    }

    const amountBRL = planPrices[plan.interval];

    // Generar ID único de transacción Pix
    const txId = `PIX${Date.now()}${randomInt(0, 1000).toString().padStart(3, '0')}`;

    // String estándar EMV de Pix Brasil (Copia e Cola)
    const pixCopiaECola = `00020126580014br.gov.bcb.pix0136byebut-pagamentos-pix@byebut.com520400005303986540${amountBRL.toFixed(2)}5802BR5916BYEBUT WELLNESS6009SAO PAULO62070503***6304${txId.slice(-4)}`;

    return NextResponse.json({
      success: true,
      data: {
        txId,
        amountBRL,
        currency: 'BRL (Pix)',
        pixCopiaECola,
        // QR Code data URL generado localmente (paquete `qrcode`) — antes se
        // delegaba a api.qrserver.com, filtrando el payload Pix a terceros.
        qrCodeUrl: await QRCode.toDataURL(pixCopiaECola, { width: 250, margin: 1 }),
        status: 'pending',
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        instructions:
          'Abre la app de tu banco, selecciona Pix > Pagar con QR o Copia e Cola y confirma el pago instantáneo.',
      },
    });
  } catch (error: any) {
    console.error('[Pix Payment Route] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error generando orden Pix' },
      { status: 500 }
    );
  }
}
