import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const NFT_COLUMNS = [
  'id',
  'token_id',
  'name',
  'rarity',
  'certification_level',
  'co2_kg',
  'energy_saved_kwh',
  'hours_disconnected',
  'daily_yield_kg',
  'daily_yield_usd',
  'estimated_roi',
  'purchase_price_usd',
  'current_value_usd',
  'status',
  'token_uri',
  'image_url',
  'blockchain_tx_hash',
  'created_at',
].join(',');

interface CarbonNftRow {
  id: string;
  token_id: string;
  name: string;
  rarity: string;
  certification_level: string;
  co2_kg: number | string;
  energy_saved_kwh: number | string;
  hours_disconnected: number | string;
  daily_yield_kg: number | string;
  daily_yield_usd: number | string;
  estimated_roi: number;
  purchase_price_usd: number | string;
  current_value_usd: number | string;
  status: string;
  token_uri: string;
  image_url: string | null;
  blockchain_tx_hash: string | null;
  created_at: string | null;
}

function getAccessToken(request: Request): string | null {
  const authorization = request.headers.get('authorization');
  const bearerToken = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (bearerToken) return bearerToken;

  const cookieToken = request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)byebut_session=([^;]+)/)?.[1];
  if (!cookieToken) return null;

  try {
    return decodeURIComponent(cookieToken);
  } catch {
    return null;
  }
}

/**
 * Returns Carbon NFT Miners owned by the authenticated Supabase user.
 * The database query also runs with that user's JWT so RLS remains enforced.
 */
export async function GET(request: Request) {
  try {
    const accessToken = getAccessToken(request);
    if (!accessToken) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ success: false, error: 'NFT_DATA_UNAVAILABLE' }, { status: 503 });
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError) {
      const status = authError.status && authError.status < 500 ? 401 : 503;
      return NextResponse.json(
        { success: false, error: status === 401 ? 'UNAUTHORIZED' : 'AUTH_SERVICE_UNAVAILABLE' },
        { status }
      );
    }
    if (!userData.user) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED' }, { status: 401 });
    }

    const { data: nfts, error: queryError } = await supabase
      .from('carbon_nfts')
      .select(NFT_COLUMNS)
      .eq('owner_id', userData.user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (queryError) {
      console.error('[MyMiners] Carbon NFT query unavailable', { code: queryError.code });
      return NextResponse.json({ success: false, error: 'NFT_DATA_UNAVAILABLE' }, { status: 503 });
    }

    const nftRows = (nfts || []) as unknown as CarbonNftRow[];
    const now = Date.now();
    const miners = nftRows.map((nft) => {
      const dailyYieldUSD = Number(nft.daily_yield_usd || 0);
      const issuedAt = nft.created_at;
      const daysElapsed = issuedAt
        ? Math.max(0, (now - new Date(issuedAt).getTime()) / (24 * 60 * 60 * 1000))
        : 0;

      return {
        id: nft.id,
        tokenId: nft.token_id,
        name: nft.name || `PoD Miner #${nft.token_id}`,
        rarity: nft.rarity || 'Standard',
        certificationLevel: nft.certification_level || 'Basic',
        co2Kg: Number(nft.co2_kg || 0),
        energySavedKWh: Number(nft.energy_saved_kwh || 0),
        hoursDisconnected: Number(nft.hours_disconnected || 0),
        dailyYieldKg: Number(nft.daily_yield_kg || 0),
        dailyYieldUSD,
        accruedYieldUSD: Number((dailyYieldUSD * daysElapsed).toFixed(3)),
        estimatedROI: Number(nft.estimated_roi || 0),
        priceUSD: Number(nft.purchase_price_usd || 0),
        currentValueUSD: Number(nft.current_value_usd || 0),
        status: nft.status || 'active',
        imageUrl: nft.image_url || getImageByRarity(nft.rarity),
        issuedAt,
        tokenUri: nft.token_uri,
        txHash: nft.blockchain_tx_hash,
      };
    });

    return NextResponse.json({
      success: true,
      miners,
      totalAccruedYieldUSD: Number(
        miners.reduce((sum, miner) => sum + miner.accruedYieldUSD, 0).toFixed(3)
      ),
      source: 'supabase_live',
    });
  } catch (error) {
    console.error('[MyMiners] Request failed:', error);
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
