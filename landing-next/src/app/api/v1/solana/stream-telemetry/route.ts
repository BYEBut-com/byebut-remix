import { NextResponse } from 'next/server';
import { solanaService } from '@/lib/solana/solanaService';

/**
 * POST /api/v1/solana/stream-telemetry
 * Ingesta de telemetría de alta frecuencia (300-350ms slot) desde Smart TVs y dispositivos.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      deviceId = 'tv-main',
      mode = 'eco_dimmed',
      durationSeconds = 60,
      screenWattageSaved = 105,
    } = body;

    const result = await solanaService.processTelemetryStream({
      deviceId,
      mode,
      durationSeconds: Number(durationSeconds),
      screenWattageSaved: Number(screenWattageSaved),
    });

    return NextResponse.json({
      success: true,
      data: result,
      // HONESTO: estimación aritmética local — no hay settlement on-chain,
      // ni programa Solana desplegado, ni token $BYE minteado.
      mode: 'local_estimate',
      on_chain: false,
    });
  } catch (error: any) {
    console.error('[Solana Stream Telemetry] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error procesando telemetría en Solana' },
      { status: 500 }
    );
  }
}
