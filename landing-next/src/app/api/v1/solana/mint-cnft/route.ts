import { NextResponse } from 'next/server';

/**
 * POST /api/v1/solana/mint-cnft
 *
 * HONESTO: no existe un programa Solana desplegado ni conexión web3 real en
 * este servicio — la implementación anterior fabricaba txHash/explorerUrl.
 * Devuelve 503 hasta que haya un backend on-chain real.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'SOLANA_NOT_IMPLEMENTED',
      message:
        'El mint de cNFTs en Solana no está implementado: no hay programa desplegado ni RPC configurado. No se devuelven transacciones simuladas.',
    },
    { status: 503 }
  );
}
