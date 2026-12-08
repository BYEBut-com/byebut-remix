import { NextResponse } from 'next/server';
import { createHash, randomInt } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { getAuthenticatedUser } from '@/lib/api-auth';

// IEA Grid Emission Factor: 0.42 kg CO₂ per kWh
const IEA_CO2_PER_KWH = 0.42;
// Energy saved per kg CO₂ avoided (inverse of IEA factor)
const KWH_PER_KG_CO2 = 2.22;

export async function POST(request: Request) {
  try {
    // ─── Auth obligatoria: el userId SIEMPRE sale del JWT, nunca del body ────
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED', message: 'Sesión requerida para mintear' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { walletAddress, customName, deviceId } = body;
    const userId = user.id; // ignorar cualquier userId enviado por el cliente

    // ─── Fase 2.1: Pull REAL telemetry from screen_time_sessions ─────────────
    // forceCo2Kg fue eliminado: el cliente no puede inflar su propia métrica.
    let numCo2Kg = 25;
    let numHours = Math.round(numCo2Kg * 2.4);
    let totalSessionMinutes = 0;
    let sessionCount = 0;
    let dataSource: 'live_telemetry' | 'reference_values' = 'reference_values';

    if (userId) {
      try {
        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        // Aggregate carbon_logs telemetry: measured CO₂/energy/duration per device event.
        // (screen_time_sessions no tiene columnas de energía/CO₂ — la query
        // anterior fallaba en silencio y live_telemetry nunca se activaba.)
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        let query = supabase
          .from('carbon_logs')
          .select('duration_seconds, energy_kwh, co2_grams, created_at')
          .gte('created_at', thirtyDaysAgo.toISOString());

        if (userId) query = query.eq('user_id', userId);
        if (deviceId) query = query.eq('device_id', deviceId);

        const { data: sessions, error: telemetryError } = await query;
        if (telemetryError) throw telemetryError;

        if (sessions && sessions.length > 0) {
          sessionCount = sessions.length;
          totalSessionMinutes =
            sessions.reduce((sum: number, s: any) => sum + (s.duration_seconds || 0), 0) / 60;
          numHours = Math.round(totalSessionMinutes / 60);

          // CO₂ por evento: prefiere co2_grams medido; si el evento solo
          // trae energy_kwh, estima con el factor IEA (0.42 kg CO₂/kWh).
          const co2Kg = sessions.reduce((sum: number, s: any) => {
            const grams = Number(s.co2_grams || 0);
            if (grams > 0) return sum + grams / 1000;
            return sum + Number(s.energy_kwh || 0) * IEA_CO2_PER_KWH;
          }, 0);
          numCo2Kg = co2Kg;
          dataSource = 'live_telemetry';
        }
      } catch (dbErr) {
        console.warn('[NFT Mint] DB query failed, using fallback params:', dbErr);
      }
    }

    // ─── Algorithmic Rarity Tier (based on audited CO₂) ──────────────────────
    const rarity =
      numCo2Kg >= 100
        ? 'Genesis'
        : numCo2Kg >= 50
          ? 'Premium'
          : numCo2Kg >= 10
            ? 'Standard'
            : 'Starter';
    const certificationLevel =
      numHours >= 150 && numCo2Kg >= 50
        ? 'Platinum'
        : numHours >= 80 && numCo2Kg >= 25
          ? 'Gold'
          : numHours >= 30 && numCo2Kg >= 10
            ? 'Silver'
            : 'Basic';

    const tokenId = `${Math.floor(Date.now() / 1000)
      .toString()
      .slice(-4)}${randomInt(100, 1000)}`;

    const energySavedKWh = Number((numCo2Kg * KWH_PER_KG_CO2).toFixed(2));
    const dailyYieldKg = Number((numCo2Kg * 0.0015).toFixed(4));
    const dailyYieldUSD = Number((dailyYieldKg * 0.05 * 10).toFixed(4)); // ~$0.50/kg carbon
    const purchasePriceUSD = Number((numCo2Kg * 5.0).toFixed(2));
    const currentValueUSD = Number((numCo2Kg * 5.5).toFixed(2));
    const estimatedROI = Math.min(
      Math.round(((dailyYieldUSD * 365) / Math.max(purchasePriceUSD, 10)) * 100),
      120
    );

    // ─── Cryptographic SHA-256 Monotonic Proof of Disconnect Hash ────────────
    // HONESTO: esto es un hash de atestación local, NO una transacción on-chain.
    // No hay contrato desplegado ni persistencia en DB — los campos de
    // blockchain van en null y se declara explicitamente.
    const proofPayload = [
      'BYEBUT-POD-V2',
      tokenId,
      walletAddress || 'ANON',
      numCo2Kg.toFixed(4),
      numHours,
      sessionCount,
      dataSource,
      Date.now(),
    ].join(':');
    const verificationHash = `0x${createHash('sha256').update(proofPayload).digest('hex')}`;

    const imageUrl =
      rarity === 'Genesis'
        ? '/assets/nft/genesis.png'
        : rarity === 'Premium'
          ? '/assets/nft/premium.png'
          : rarity === 'Standard'
            ? '/assets/nft/standard.png'
            : '/assets/nft/starter.png';

    return NextResponse.json({
      success: true,
      nft: {
        id: `miner-${Date.now()}`,
        tokenId,
        name: customName || `PoD Miner #${tokenId}`,
        rarity,
        certificationLevel,
        co2Kg: Number(numCo2Kg.toFixed(3)),
        energySavedKWh,
        hoursDisconnected: numHours,
        sessionCount,
        dailyYieldKg,
        dailyYieldUSD,
        accruedYieldUSD: 0,
        estimatedROI,
        priceUSD: purchasePriceUSD,
        currentValueUSD,
        status: 'active',
        imageUrl,
        issuedAt: new Date().toISOString(),
        lastClaimAt: new Date().toISOString(),
        verificationHash,
        tokenUri: null,
        contractAddress: null,
        network: null,
        txHash: null,
        explorerUrl: null,
        on_chain: false,
        persisted: false,
        walletOwner: walletAddress || null,
      },
      proof: {
        dataSource,
        sessionCount,
        totalSessionMinutes: Math.round(totalSessionMinutes),
        verificationHash,
      },
      message:
        dataSource === 'live_telemetry'
          ? `Certificado PoD generado desde ${sessionCount} sesiones reales (${numHours}h de desconexión verificada). NO está minteado on-chain ni persistido.`
          : 'Certificado PoD generado sin telemetría — métricas de referencia, no medidas. NO está minteado on-chain ni persistido.',
    });
  } catch (error) {
    console.error('[NFT Mint] Error:', error);
    return NextResponse.json({ success: false, error: 'Error minting miner' }, { status: 500 });
  }
}
