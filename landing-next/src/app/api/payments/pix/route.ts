import { NextResponse } from 'next/server';

/**
 * POST /api/payments/pix
 * Genera código Pix dinámico (QR Code + Copia e Cola) para Brasil / LATAM.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { amountBRL = 49.9, userEmail, planName = 'ByeBut Premium', cpf } = body;

    // Generar ID único de transacción Pix
    const txId = `PIX${Date.now()}${Math.floor(Math.random() * 1000)}`;

    // String estándar EMV de Pix Brasil (Copia e Cola)
    const pixCopiaECola = `00020126580014br.gov.bcb.pix0136byebut-pagamentos-pix@byebut.com520400005303986540${amountBRL.toFixed(2)}5802BR5916BYEBUT WELLNESS6009SAO PAULO62070503***6304${txId.slice(-4)}`;

    return NextResponse.json({
      success: true,
      data: {
        txId,
        amountBRL,
        currency: 'BRL (Pix)',
        pixCopiaECola,
        // QR Code data URL vía standard generator
        qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(pixCopiaECola)}`,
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
