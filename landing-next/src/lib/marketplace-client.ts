/**
 * Marketplace API Client
 *
 * Utility types and fetch helpers for the NFT marketplace.
 * Task: 3.13 Create NFT marketplace page
 *
 * Requirements: 8.1–8.12
 */

// ── Types ─────────────────────────────────────────────────────────────────

export type NFTType = 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit';
export type NFTRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type SortOption = 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'rarity';

export interface MarketplaceNFT {
  id: string;
  nft_id: string;
  name: string;
  description: string;
  image_url: string | null;
  nft_type: NFTType;
  rarity: NFTRarity;
  price_eco_points: number;
  seller_member_id: string;
  listed_at: string;
  is_tradeable: boolean;
}

export interface MarketplacePage {
  listings: MarketplaceNFT[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface EcoPointsBalance {
  member_id: string;
  balance: number;
  earned_today: number;
  earned_this_week: number;
  total_earned: number;
}

export interface MarketplaceFilters {
  category: NFTType | 'all';
  rarity: NFTRarity | 'all';
  sort: SortOption;
  page: number;
  limit: number;
}

// ── Rarity metadata ───────────────────────────────────────────────────────

export const RARITY_STYLES: Record<NFTRarity, { label: string; className: string }> = {
  common: {
    label: 'Common',
    className:
      'bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600',
  },
  rare: {
    label: 'Rare',
    className:
      'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700',
  },
  epic: {
    label: 'Epic',
    className:
      'bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-700',
  },
  legendary: {
    label: 'Legendary',
    className:
      'bg-yellow-100 text-yellow-700 border-yellow-400 dark:bg-yellow-900/40 dark:text-yellow-300 dark:border-yellow-600',
  },
};

export const NFT_TYPE_LABELS: Record<NFTType, string> = {
  achievement_badge: 'Achievement Badge',
  premium_skin: 'Premium Skin',
  power_up: 'Power-Up',
  carbon_credit: 'Carbon Credit',
};

// ── API helpers ───────────────────────────────────────────────────────────

/**
 * Fetch paginated marketplace listings.
 * Returns null when the API is unavailable (graceful fallback).
 */
export async function fetchMarketplaceListings(
  filters: MarketplaceFilters
): Promise<MarketplacePage | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;

  try {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit),
      sort: filters.sort,
      ...(filters.category !== 'all' && { category: filters.category }),
      ...(filters.rarity !== 'all' && { rarity: filters.rarity }),
    });

    const res = await fetch(`${apiUrl}/api/marketplace/nfts?${params.toString()}`, {
      next: { revalidate: 0 }, // Always fresh in marketplace
    });
    if (!res.ok) return null;
    return res.json() as Promise<MarketplacePage>;
  } catch {
    return null;
  }
}

/**
 * Fetch eco_points balance for a member.
 * Returns null when the API is unavailable.
 */
export async function fetchEcoPointsBalance(memberId: string): Promise<EcoPointsBalance | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;

  try {
    const res = await fetch(
      `${apiUrl}/api/eco-points/balance?member_id=${encodeURIComponent(memberId)}`,
      { next: { revalidate: 0 } }
    );
    if (!res.ok) return null;
    return res.json() as Promise<EcoPointsBalance>;
  } catch {
    return null;
  }
}

/**
 * Submit a purchase request.
 * Returns true on success, throws on error.
 */
export async function purchaseNFT(
  listingId: string,
  buyerMemberId: string
): Promise<{ success: boolean; message?: string }> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) throw new Error('API not configured');

  const res = await fetch(`${apiUrl}/api/marketplace/purchase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listing_id: listingId, buyer_member_id: buyerMemberId }),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({ error: 'Unknown error' }))) as {
      error?: string;
    };
    throw new Error(body.error ?? `Purchase failed (${res.status})`);
  }

  return res.json() as Promise<{ success: boolean; message?: string }>;
}
