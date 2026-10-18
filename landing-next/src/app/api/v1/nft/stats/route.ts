import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const IEA_CO2_PER_KWH = 0.42;

interface ScreenTimeStatsRow {
  duration_seconds: number | string | null;
  co2_grams_saved: number | string | null;
  energy_saved_wh: number | string | null;
}

interface SoldListingStatsRow {
  price_usd: number | string | null;
}

/**
 * GET /api/v1/nft/stats
 * Protocol-wide stats for Carbon NFT ecosystem.
 * Data: screen_time_sessions aggregate (real telemetry) + carbon_nfts (minted)
 */
export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ success: false, error: 'NFT_STATS_UNAVAILABLE' }, { status: 503 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [sessionsResult, devicesResult, nftCountResult, verifiedNftCountResult, listingsResult] =
      await Promise.all([
        supabase
          .from('screen_time_sessions')
          .select('duration_seconds, co2_grams_saved, energy_saved_wh', { count: 'exact' }),
        supabase.from('devices_unified').select('id', { count: 'exact', head: true }),
        supabase.from('carbon_nfts').select('id', { count: 'exact', head: true }),
        supabase
          .from('carbon_nfts')
          .select('id', { count: 'exact', head: true })
          .not('blockchain_tx_hash', 'is', null),
        supabase
          .from('carbon_nft_listings')
          .select('price_usd', { count: 'exact' })
          .not('sold_at', 'is', null),
      ]);

    const queryError =
      sessionsResult.error ||
      devicesResult.error ||
      nftCountResult.error ||
      verifiedNftCountResult.error ||
      listingsResult.error;
    if (queryError) {
      console.error('[NFT Stats] Required data unavailable', { code: queryError.code });
      return NextResponse.json({ success: false, error: 'NFT_STATS_UNAVAILABLE' }, { status: 503 });
    }

    const sessions = (sessionsResult.data || []) as unknown as ScreenTimeStatsRow[];
    const soldListings = (listingsResult.data || []) as unknown as SoldListingStatsRow[];
    const totalSessionCount = sessionsResult.count ?? sessions.length;
    const soldListingCount = listingsResult.count ?? soldListings.length;

    // PostgREST may cap returned rows. Do not publish partial aggregate totals as complete.
    if (sessions.length !== totalSessionCount || soldListings.length !== soldListingCount) {
      return NextResponse.json(
        { success: false, error: 'NFT_STATS_AGGREGATION_REQUIRED' },
        { status: 503 }
      );
    }

    const totalMinutes =
      sessions.reduce((sum, row) => sum + Number(row.duration_seconds || 0), 0) / 60;
    const totalWh = sessions.reduce((sum, row) => sum + Number(row.energy_saved_wh || 0), 0);
    const totalCo2Grams = sessions.reduce((sum, row) => sum + Number(row.co2_grams_saved || 0), 0);
    const totalHours = totalMinutes / 60;
    const activeDevices = devicesResult.count ?? 0;
    const mintedCount = nftCountResult.count ?? 0;
    const verifiedOnChainCount = verifiedNftCountResult.count ?? 0;
    const totalVolumeUSD = soldListings.reduce(
      (sum, listing) => sum + Number(listing.price_usd || 0),
      0
    );

    // Calculate CO₂ avoided from recorded telemetry only.
    const co2FromSessions = (totalWh / 1000) * IEA_CO2_PER_KWH + totalCo2Grams / 1000;
    const co2AvoidedKg = Number(co2FromSessions.toFixed(2));
    const equivalentTrees = Math.floor(co2AvoidedKg / 21.77);
    const minersMinted = mintedCount;
    const dailyAvgYieldUSD = Number(
      ((co2AvoidedKg * 0.0015 * 0.5) / Math.max(minersMinted, 1)).toFixed(4)
    );

    return NextResponse.json({
      success: true,
      stats: {
        totalCO2AvoidedKg: co2AvoidedKg,
        totalMinersMinted: minersMinted,
        totalVolumeUSD: Number(totalVolumeUSD.toFixed(2)),
        dailyAvgYieldUSD,
        equivalentTreesPlanted: equivalentTrees,
        hoursDisconnectedTotal: Math.round(totalHours),
        verifiedOnChainCount,
        avgDailyHoursPerUser:
          totalSessionCount > 0 && activeDevices > 0
            ? Number((totalHours / activeDevices / 30).toFixed(1))
            : 0,
        activeDevicesTracked: activeDevices,
        totalSessionsRecorded: totalSessionCount,
        protocolFeeRevenueUSD: Number((totalVolumeUSD * 0.05).toFixed(2)),
        creatorRoyaltiesDistributedUSD: Number((totalVolumeUSD * 0.025).toFixed(2)),
        lastTelemetrySync: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('[NFT Stats] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error fetching NFT stats' },
      { status: 500 }
    );
  }
}
