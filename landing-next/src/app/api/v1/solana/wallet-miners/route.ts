import { NextResponse } from 'next/server';

/**
 * GET /api/v1/solana/wallet-miners?wallet=...
 *
 * HONESTO: no hay indexación on-chain real de cNFTs — la implementación
 * anterior devolvía una lista hardcodeada de assets ficticios. 503 honesto.
 */
export async function GET() {
  return NextResponse.json(
    {
      success: false,
      error: 'SOLANA_NOT_IMPLEMENTED',
      message:
        'No hay indexación on-chain de cNFTs implementada. No se devuelven assets simulados.',
    },
    { status: 503 }
  );
}
