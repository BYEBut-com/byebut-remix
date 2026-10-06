import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const IEA_CO2_PER_KWH = 0.42;

/**
 * GET /api/v1/nft/my-miners
 * Returns Carbon NFT Miners for the requesting user.
 *
 * Query params:
 *   - walletAddress (optional)
 *   - userId (optional)
 *
 * Data source priority:
 *   1. Supabase carbon_nfts table (real mined NFTs)
 *   2. Derived from screen_time_sessions (telemetry preview)
 *   3. Demo miner fallback
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const walletAddress = searchParams.get('walletAddress') || searchParams.get('address');
    const userId = searchParams.get('userId');

    // ─── 1. Try to read real minted NFTs from Supabase ───────────────────────
    if (
      (userId || walletAddress) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      try {
        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        let query = supabase
          .from('carbon_nfts')
          .select('*')
          .order('created_at', { ascending: false });

        if (userId) query = query.eq('user_id', userId);
        if (walletAddress) query = query.eq('wallet_address', walletAddress);

        const { data: nfts } = await query.limit(20);

        if (nfts && nfts.length > 0) {
          // Enrich with accrued yield calculation
          const miners = nfts.map((nft: any) => {
            const daysElapsed =
              (Date.now() - new Date(nft.created_at).getTime()) / (24 * 3600 * 1000);
            const dailyYieldUSD = Number((nft.co2_kg * 0.0015 * 0.5).toFixed(4));
            const accruedYieldUSD = Number((dailyYieldUSD * daysElapsed).toFixed(3));

            return {
              id: nft.id,
              tokenId: nft.token_id,
              name: nft.name || `PoD Miner #${nft.token_id}`,
              rarity: nft.rarity || 'Standard',
              certificationLevel: nft.certification_level || 'Basic',
              co2Kg: Number(nft.co2_kg || 0),
              energySavedKWh: Number((nft.co2_kg * 2.22).toFixed(2)),
              hoursDisconnected: nft.hours_disconnected || 0,
              dailyYieldKg: Number((nft.co2_kg * 0.0015).toFixed(4)),
              dailyYieldUSD,
              accruedYieldUSD,
              estimatedROI: nft.estimated_roi || 0,
              priceUSD: nft.price_usd || Number((nft.co2_kg * 5).toFixed(2)),
              currentValueUSD: Number((nft.co2_kg * 5.5).toFixed(2)),
              status: nft.status || 'active',
              imageUrl: nft.image_url || getImageByRarity(nft.rarity),
              issuedAt: nft.created_at,
              lastClaimAt: nft.last_claim_at || nft.created_at,
              verificationHash: nft.verification_hash,
              tokenUri: nft.token_uri,
              contractAddress: nft.contract_address || '0x3B6C908eA488092f3dCd2dF31317Bf1C41249767',
              network: nft.network || 'Polygon Amoy (80002)',
              walletOwner: nft.wallet_address || walletAddress,
            };
          });

          const totalAccruedYieldUSD = miners.reduce((s, m) => s + m.accruedYieldUSD, 0);

          return NextResponse.json({
            success: true,
            miners,
            totalAccruedYieldUSD: Number(totalAccruedYieldUSD.toFixed(3)),
            walletAddress: walletAddress || null,
            userId: userId || null,
            source: 'supabase_live',
          });
        }

        // ─── 2. No minted NFTs yet — derive preview from session telemetry ──
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        let sessionQuery = supabase
          .from('screen_time_sessions')
          .select('duration_seconds, co2_grams_saved, energy_saved_wh, created_at')
          .gte('created_at', thirtyDaysAgo.toISOString());

        if (userId) sessionQuery = sessionQuery.eq('user_id', userId);

        const { data: sessions } = await sessionQuery;

        if (sessions && sessions.length > 0) {
          const totalWh = sessions.reduce((s: number, r: any) => s + (r.energy_saved_wh || 0), 0);
          const totalCo2Grams = sessions.reduce(
            (s: number, r: any) => s + (r.co2_grams_saved || 0),
            0
          );
          const totalMinutes =
            sessions.reduce((s: number, r: any) => s + (r.duration_seconds || 0), 0) / 60;
          const co2Kg = Math.max((totalWh / 1000) * IEA_CO2_PER_KWH + totalCo2Grams / 1000, 1);
          const hours = Math.round(totalMinutes / 60);
          const rarity =
            co2Kg >= 100
              ? 'Genesis'
              : co2Kg >= 50
                ? 'Premium'
                : co2Kg >= 10
                  ? 'Standard'
                  : 'Starter';
          const dailyYieldUSD = Number((co2Kg * 0.0015 * 0.5).toFixed(4));

          return NextResponse.json({
            success: true,
            miners: [
              {
                id: 'preview-miner',
                tokenId: 'PREVIEW',
                name: `PoD Preview Miner (${sessions.length} sesiones)`,
                rarity,
                certificationLevel: hours >= 80 ? 'Gold' : hours >= 30 ? 'Silver' : 'Basic',
                co2Kg: Number(co2Kg.toFixed(2)),
                energySavedKWh: Number((totalWh / 1000).toFixed(2)),
                hoursDisconnected: hours,
                dailyYieldKg: Number((co2Kg * 0.0015).toFixed(4)),
                dailyYieldUSD,
                accruedYieldUSD: 0,
                estimatedROI: 0,
                priceUSD: Number((co2Kg * 5).toFixed(2)),
                currentValueUSD: Number((co2Kg * 5.5).toFixed(2)),
                status: 'preview',
                imageUrl: getImageByRarity(rarity),
                issuedAt: null,
                lastClaimAt: null,
                verificationHash: null,
                tokenUri: null,
                contractAddress: '0x3B6C908eA488092f3dCd2dF31317Bf1C41249767',
                network: 'Polygon Amoy (80002)',
                walletOwner: walletAddress || null,
                isPreview: true,
                sessionCount: sessions.length,
              },
            ],
            totalAccruedYieldUSD: 0,
            source: 'telemetry_preview',
            message: `Tenés ${sessions.length} sesiones reales. Minteá tu primer Carbon NFT Miner.`,
          });
        }
      } catch (dbErr) {
        console.warn('[MyMiners] DB error, using demo fallback:', dbErr);
      }
    }

    // ─── 3. Demo fallback ─────────────────────────────────────────────────────
    const baseIssuedTimestamp = Date.now() - 7 * 24 * 3600 * 1000;
    const daysElapsed = 7;
    const dailyYieldUSD = 0.24;
    const accruedYieldUSD = Number((dailyYieldUSD * daysElapsed).toFixed(3));

    return NextResponse.json({
      success: true,
      miners: [
        {
          id: 'demo-miner-01',
          tokenId: '7721',
          name: 'Family Wellness Miner #7721',
          rarity: 'Premium',
          certificationLevel: 'Gold',
          co2Kg: 45.8,
          energySavedKWh: 101.6,
          hoursDisconnected: 114,
          dailyYieldKg: 0.0687,
          dailyYieldUSD,
          accruedYieldUSD,
          estimatedROI: 52,
          priceUSD: 229,
          currentValueUSD: 252,
          status: 'active',
          imageUrl: '/assets/nft/premium.png',
          issuedAt: new Date(baseIssuedTimestamp).toISOString(),
          lastClaimAt: new Date(baseIssuedTimestamp).toISOString(),
          verificationHash: '0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
          tokenUri: 'ipfs://bafybeid7721wellnessminer/metadata.json',
          contractAddress: '0x3B6C908eA488092f3dCd2dF31317Bf1C41249767',
          network: 'Polygon Amoy (80002)',
          walletOwner: walletAddress || '0x71C...392A',
        },
      ],
      totalAccruedYieldUSD: accruedYieldUSD,
      walletAddress: walletAddress || null,
      userId: userId || null,
      source: 'demo',
    });
  } catch (error) {
    console.error('[MyMiners] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Error fetching user miners' },
      { status: 500 }
    );
  }
}

function getImageByRarity(rarity: string): string {
  const map: Record<string, string> = {
    Genesis: '/assets/nft/genesis.png',
    Premium: '/assets/nft/premium.png',
    Standard: '/assets/nft/standard.png',
    Starter: '/assets/nft/starter.png',
  };
  return map[rarity] || '/assets/nft/starter.png';
}
