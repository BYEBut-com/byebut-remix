/**
 * ByeBut Solana Service — estimador local de métricas PoD.
 *
 * ⚠️ ESTADO REAL (2026-12-24): NO existe integración on-chain.
 *  - No hay programa Anchor desplegado, ni mint de $BYE, ni staking,
 *    ni cNFTs, ni firma Ed25519/notario en este servicio.
 *  - Las rutas mutantes /api/v1/solana/{mint-cnft,stake,claim-micro-yield,
 *    wallet-miners} devuelven 503 SOLANA_NOT_IMPLEMENTED — no fabrican
 *    transacciones.
 *  - Este módulo SOLO calcula estimaciones aritméticas locales
 *    (energía/CO₂/yield potencial) a partir de datos reportados.
 *    Nada de lo que devuelve se asienta en Solana ni representa un
 *    activo on-chain.
 */

export class SolanaService {
  /**
   * Estimador local de telemetría de dispositivos/Smart TVs.
   * Devuelve proyecciones de energía/CO₂/yield — NO es un stream
   * on-chain ni un settlement. `acknowledged` significa "cálculo
   * realizado", no "transacción confirmada".
   */
  public async processTelemetryStream(data: {
    deviceId: string;
    mode: 'active' | 'ambient' | 'eco_dimmed' | 'locked';
    durationSeconds: number;
    screenWattageSaved: number;
  }): Promise<{
    acknowledged: boolean;
    estimated: true;
    energySavedWh: number;
    co2AvoidedKg: number;
    microYieldUSD: number;
    microYieldBYE: number;
    blockSlot: number;
  }> {
    const hours = data.durationSeconds / 3600;
    const energySavedWh = Number((data.screenWattageSaved * hours).toFixed(3));
    const co2AvoidedKg = Number(((energySavedWh / 1000) * 0.42).toFixed(4));
    const microYieldUSD = Number((co2AvoidedKg * 0.05).toFixed(5));
    const microYieldBYE = Number((microYieldUSD * 10).toFixed(4));

    return {
      acknowledged: true,
      estimated: true,
      energySavedWh,
      co2AvoidedKg,
      microYieldUSD,
      microYieldBYE,
      // Slot estimado por tiempo transcurrido — NO es un slot real de
      // la red (no hay conexión RPC configurada).
      blockSlot: Math.floor(Date.now() / 350),
    };
  }
}

export const solanaService = new SolanaService();
