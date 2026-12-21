/**
 * Marketplace API Client
 *
 * Utility types and fetch helpers for the NFT marketplace.
 * Task: 3.13 Create NFT marketplace page
 *
 * Backend real: Express `server/routes/dashboard/marketplace.ts` montado en
 * `/api/v1/marketplace` (loader.ts). Todos los calls usan `authenticatedFetch`
 * para adjuntar el Bearer token de Supabase + cookies de sesión.
 *
 * Requirements: 8.1–8.12
 */

import { authenticatedFetch } from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────────────────

export type NFTType = 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit';
export type NFTRarity = 'common' | 'rare' | 'epic' | 'legendary';
/** Valores aceptados por BrowseNFTsSchema del backend. */
export type SortOption = 'newest' | 'popular' | 'price_low' | 'price_high';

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

/** Respuesta real de GET /api/v1/eco-points/balance. */
export interface EcoPointsBalance {
  member_id: string;
  account_id: string;
  balance: number;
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
    label: 'Común',
    className:
      'bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600',
  },
  rare: {
    label: 'Raro',
    className:
      'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700',
  },
  epic: {
    label: 'Épico',
    className:
      'bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-700',
  },
  legendary: {
    label: 'Legendario',
    className:
      'bg-yellow-100 text-yellow-700 border-yellow-400 dark:bg-yellow-900/40 dark:text-yellow-300 dark:border-yellow-600',
  },
};

export const NFT_TYPE_LABELS: Record<NFTType, string> = {
  achievement_badge: 'Insignia de logro',
  premium_skin: 'Skin premium',
  power_up: 'Power-up',
  carbon_credit: 'Crédito de carbono',
};

// ── API helpers ───────────────────────────────────────────────────────────

/**
 * Shape crudo que devuelve GET /api/v1/marketplace/nfts
 * (server/routes/dashboard/marketplace.ts).
 */
interface BackendNFTRow {
  id: string;
  account_id: string | null;
  owner_member_id: string | null;
  nft_type: string | null;
  nft_id: string | null;
  name: string | null;
  /** nft_collection.title — filas creadas por awardAchievementBadge guardan
   *  el nombre acá (no hay columna image_url; la imagen vive en attributes). */
  title?: string | null;
  description: string | null;
  image_url?: string | null;
  rarity: string | null;
  attributes?: Record<string, unknown> | null;
  acquisition_type?: string | null;
  acquisition_date?: string | null;
  purchase_price_eco_points?: number | null;
  price_eco_points?: number | null;
  is_equipped?: boolean | null;
  is_tradeable: boolean | null;
  created_at?: string | null;
}

interface BackendNFTsResponse {
  nfts?: BackendNFTRow[];
  total?: number;
  page?: number;
  total_pages?: number;
}

const NFT_TYPES = new Set<NFTType>([
  'achievement_badge',
  'premium_skin',
  'power_up',
  'carbon_credit',
]);
const NFT_RARITIES = new Set<NFTRarity>(['common', 'rare', 'epic', 'legendary']);

function nftImageFromAttributes(attributes: Record<string, unknown> | null | undefined) {
  if (!attributes) return null;
  const candidate =
    attributes.image_url ?? attributes.imageUrl ?? attributes.image ?? attributes.thumbnail;
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
}

function toMarketplaceNFT(row: BackendNFTRow): MarketplaceNFT {
  return {
    id: row.id,
    nft_id: row.nft_id ?? row.id,
    name: row.name ?? row.title ?? 'Untitled NFT',
    description: row.description ?? '',
    // nft_collection NO tiene columna image_url: la imagen, si existe,
    // vive dentro del jsonb `attributes` (ya viene en el select del backend).
    image_url: row.image_url ?? nftImageFromAttributes(row.attributes),
    nft_type: NFT_TYPES.has(row.nft_type as NFTType)
      ? (row.nft_type as NFTType)
      : 'achievement_badge',
    rarity: NFT_RARITIES.has(row.rarity as NFTRarity) ? (row.rarity as NFTRarity) : 'common',
    price_eco_points: row.purchase_price_eco_points ?? row.price_eco_points ?? 0,
    seller_member_id: row.owner_member_id ?? '',
    listed_at: row.created_at ?? row.acquisition_date ?? '',
    is_tradeable: row.is_tradeable ?? false,
  };
}

/**
 * Fetch paginated marketplace listings.
 * Devuelve null cuando la API no responde OK (el caller muestra estado
 * vacío/error honesto — no hay fallback a datos demo).
 */
export async function fetchMarketplaceListings(
  filters: MarketplaceFilters
): Promise<MarketplacePage | null> {
  try {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit),
      sort: filters.sort,
      ...(filters.category !== 'all' && { category: filters.category }),
      ...(filters.rarity !== 'all' && { rarity: filters.rarity }),
    });

    const res = await authenticatedFetch(`/api/v1/marketplace/nfts?${params.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const data = (await res.json()) as BackendNFTsResponse;
    const listings = (data.nfts ?? []).map(toMarketplaceNFT);

    return {
      listings,
      total: data.total ?? listings.length,
      page: data.page ?? filters.page,
      limit: filters.limit,
      total_pages: data.total_pages ?? 1,
    };
  } catch {
    return null;
  }
}

/**
 * Fetch eco_points balance for a member.
 * El backend exige member_id + account_id (UUIDs de account_members).
 * Devuelve null cuando la API no responde OK.
 */
export async function fetchEcoPointsBalance(
  memberId: string,
  accountId: string
): Promise<EcoPointsBalance | null> {
  try {
    const params = new URLSearchParams({ member_id: memberId, account_id: accountId });
    const res = await authenticatedFetch(`/api/v1/eco-points/balance?${params.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as EcoPointsBalance;
  } catch {
    return null;
  }
}

/**
 * Submit a purchase request.
 * Backend: POST /api/v1/marketplace/purchase con PurchaseNFTSchema
 * { nft_id, buyer_member_id, account_id } — nft_id es el PK `id` de
 * nft_collection (lo que el browse endpoint expone como `id`).
 */
export async function purchaseNFT(
  nftId: string,
  buyerMemberId: string,
  buyerAccountId: string
): Promise<{ success: boolean; message?: string }> {
  const res = await authenticatedFetch('/api/v1/marketplace/purchase', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nft_id: nftId,
      buyer_member_id: buyerMemberId,
      account_id: buyerAccountId,
    }),
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({ error: 'Unknown error' }))) as {
      error?: string;
      message?: string;
    };
    throw new Error(body.message ?? body.error ?? `Purchase failed (${res.status})`);
  }

  return res.json() as Promise<{ success: boolean; message?: string }>;
}
