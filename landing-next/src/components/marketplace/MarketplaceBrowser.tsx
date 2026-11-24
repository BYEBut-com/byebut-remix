'use client';

/**
 * MarketplaceBrowser
 *
 * Client component providing:
 * - Filter bar: category, rarity, sort
 * - NFT grid (2/3/4 columns responsive)
 * - Pagination controls
 * - Loading skeleton state
 * - Purchase flow via PurchaseModal
 *
 * Requirements: 8.1–8.12
 */

import { useState, useEffect, useCallback } from 'react';
import { Filter, ChevronLeft, ChevronRight, ShoppingBag, AlertCircle } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { NFTCard, type NFT } from '@/components/marketplace/NFTCard';
import { PurchaseModal } from '@/components/marketplace/PurchaseModal';
import {
  fetchMarketplaceListings,
  fetchEcoPointsBalance,
  purchaseNFT,
} from '@/lib/marketplace-client';
import type {
  MarketplaceNFT,
  MarketplaceFilters,
  MarketplacePage,
  NFTType,
  NFTRarity,
  SortOption,
} from '@/lib/marketplace-client';
import { NFT_TYPE_LABELS } from '@/lib/marketplace-client';

const PAGE_SIZE = 20;

// ── Demo/fallback data ─────────────────────────────────────────────────────

function buildDemoPage(filters: MarketplaceFilters): MarketplacePage {
  const DEMO: MarketplaceNFT[] = [
    {
      id: 'demo-1',
      nft_id: 'nft-001',
      name: 'Carbon Saver Badge',
      description: 'Awarded for saving 10 kg of CO₂ this month.',
      image_url: null,
      nft_type: 'achievement_badge',
      rarity: 'common',
      price_eco_points: 100,
      seller_member_id: 'member-demo',
      listed_at: new Date().toISOString(),
      is_tradeable: true,
    },
    {
      id: 'demo-2',
      nft_id: 'nft-002',
      name: 'Ocean Guardian',
      description: 'Rare achievement for reducing screen time 30 days in a row.',
      image_url: null,
      nft_type: 'achievement_badge',
      rarity: 'rare',
      price_eco_points: 350,
      seller_member_id: 'member-demo',
      listed_at: new Date().toISOString(),
      is_tradeable: true,
    },
    {
      id: 'demo-3',
      nft_id: 'nft-003',
      name: 'Forest Theme',
      description: 'Apply a calming forest aesthetic to your dashboard.',
      image_url: null,
      nft_type: 'premium_skin',
      rarity: 'epic',
      price_eco_points: 750,
      seller_member_id: 'member-demo',
      listed_at: new Date().toISOString(),
      is_tradeable: true,
    },
    {
      id: 'demo-4',
      nft_id: 'nft-004',
      name: 'Double Points Boost',
      description: 'Doubles eco points earned for the next 7 days.',
      image_url: null,
      nft_type: 'power_up',
      rarity: 'rare',
      price_eco_points: 500,
      seller_member_id: 'member-demo',
      listed_at: new Date().toISOString(),
      is_tradeable: true,
    },
    {
      id: 'demo-5',
      nft_id: 'nft-005',
      name: 'Carbon Credit — 1 tonne',
      description: 'Represents 1 tonne of verified CO₂ offset.',
      image_url: null,
      nft_type: 'carbon_credit',
      rarity: 'legendary',
      price_eco_points: 2000,
      seller_member_id: 'member-demo',
      listed_at: new Date().toISOString(),
      is_tradeable: true,
    },
    {
      id: 'demo-6',
      nft_id: 'nft-006',
      name: 'Sunrise Skin',
      description: 'Warm sunrise gradient theme for your dashboard.',
      image_url: null,
      nft_type: 'premium_skin',
      rarity: 'common',
      price_eco_points: 200,
      seller_member_id: 'member-demo',
      listed_at: new Date().toISOString(),
      is_tradeable: true,
    },
  ];

  let filtered = [...DEMO];
  if (filters.category !== 'all') {
    filtered = filtered.filter((n) => n.nft_type === filters.category);
  }
  if (filters.rarity !== 'all') {
    filtered = filtered.filter((n) => n.rarity === filters.rarity);
  }

  const RARITY_ORDER: NFTRarity[] = ['common', 'rare', 'epic', 'legendary'];
  switch (filters.sort) {
    case 'price_asc':
      filtered.sort((a, b) => a.price_eco_points - b.price_eco_points);
      break;
    case 'price_desc':
      filtered.sort((a, b) => b.price_eco_points - a.price_eco_points);
      break;
    case 'rarity':
      filtered.sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity));
      break;
    case 'oldest':
      filtered.sort((a, b) => a.listed_at.localeCompare(b.listed_at));
      break;
    default: // newest
      filtered.sort((a, b) => b.listed_at.localeCompare(a.listed_at));
  }

  const start = (filters.page - 1) * filters.limit;
  return {
    listings: filtered.slice(start, start + filters.limit),
    total: filtered.length,
    page: filters.page,
    limit: filters.limit,
    total_pages: Math.max(1, Math.ceil(filtered.length / filters.limit)),
  };
}

// ── Skeleton ───────────────────────────────────────────────────────────────

function NFTCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Skeleton className="h-40 w-full" />
      <div className="p-4 space-y-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/3" />
        <div className="flex items-center justify-between pt-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-8 w-16 rounded-md" />
        </div>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

interface MarketplaceBrowserProps {
  /** Buyer's member ID — used for balance fetch and purchase calls. */
  memberId: string | null;
}

export function MarketplaceBrowser({ memberId }: MarketplaceBrowserProps) {
  // Filter / sort state
  const [category, setCategory] = useState<NFTType | 'all'>('all');
  const [rarity, setRarity] = useState<NFTRarity | 'all'>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);

  // Data state
  const [pageData, setPageData] = useState<MarketplacePage | null>(null);
  const [balance, setBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemo, setIsDemo] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Purchase modal state
  const [selectedNFT, setSelectedNFT] = useState<MarketplaceNFT | null>(null);
  const [justPurchased, setJustPurchased] = useState<Set<string>>(new Set());

  // ── Fetch listings ───────────────────────────────────────────────────────

  const loadListings = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);

    const filters: MarketplaceFilters = {
      category,
      rarity,
      sort,
      page,
      limit: PAGE_SIZE,
    };

    try {
      const data = await fetchMarketplaceListings(filters);
      if (data) {
        setPageData(data);
        setIsDemo(false);
      } else {
        // API unavailable — show demo data with visible notice
        setPageData(buildDemoPage(filters));
        setIsDemo(true);
      }
    } catch {
      setFetchError('Failed to load marketplace listings.');
      setPageData(buildDemoPage(filters));
      setIsDemo(true);
    } finally {
      setIsLoading(false);
    }
  }, [category, rarity, sort, page]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  // ── Fetch eco_points balance ─────────────────────────────────────────────

  useEffect(() => {
    if (!memberId) return;

    fetchEcoPointsBalance(memberId)
      .then((b) => {
        if (b) setBalance(b.balance);
      })
      .catch(() => {
        // Balance unavailable — leave at 0
      });
  }, [memberId]);

  // ── Reset page on filter change ──────────────────────────────────────────

  const handleCategoryChange = (v: string) => {
    setCategory(v as NFTType | 'all');
    setPage(1);
  };
  const handleRarityChange = (v: string) => {
    setRarity(v as NFTRarity | 'all');
    setPage(1);
  };
  const handleSortChange = (v: string) => {
    setSort(v as SortOption);
    setPage(1);
  };

  // ── Purchase flow ────────────────────────────────────────────────────────

  const handleConfirmPurchase = async (nft: MarketplaceNFT) => {
    // Los listados demo (IDs demo-*) no existen en el backend: no se puede
    // comprar ni descontar balance de forma real.
    if (isDemo) return;

    const buyer = memberId ?? 'unknown';
    await purchaseNFT(nft.id, buyer);

    // Update balance optimistically
    setBalance((prev) => Math.max(0, prev - nft.price_eco_points));

    // Mark as purchased (removes the card from the grid)
    setJustPurchased((prev) => new Set(prev).add(nft.id));

    // Refresh page data after a short delay
    setTimeout(() => loadListings(), 1000);
  };

  const handleModalClose = () => setSelectedNFT(null);

  // ── Render ───────────────────────────────────────────────────────────────

  const listings = pageData?.listings.filter((n) => !justPurchased.has(n.id)) ?? [];
  const totalPages = pageData?.total_pages ?? 1;

  return (
    <div className="space-y-6">
      {/* ── Balance bar ───────────────────────────────────────────────── */}
      <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-2">
        <span className="text-sm font-medium">Your eco points balance</span>
        <span className="flex items-center gap-1 text-sm font-bold text-green-700 dark:text-green-400">
          <span aria-label="Eco points balance">{memberId ? balance.toLocaleString() : '—'}</span>
          <span className="font-normal text-muted-foreground">pts</span>
        </span>
      </div>

      {/* ── Demo notice ───────────────────────────────────────────────── */}
      {isDemo && (
        <div
          className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
          role="status"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Showing demo listings — marketplace API is not yet connected. Purchases are disabled
            for demo items.
          </span>
        </div>
      )}

      {/* ── Fetch error ───────────────────────────────────────────────── */}
      {fetchError && (
        <div
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{fetchError}</span>
        </div>
      )}

      {/* ── Filter bar ────────────────────────────────────────────────── */}
      <div
        className="flex flex-wrap items-center gap-3"
        role="search"
        aria-label="Marketplace filters"
      >
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Filter className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Filters</span>
        </div>

        {/* Category */}
        <Select value={category} onValueChange={handleCategoryChange}>
          <SelectTrigger className="w-44" aria-label="Filter by category">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {(Object.keys(NFT_TYPE_LABELS) as NFTType[]).map((type) => (
              <SelectItem key={type} value={type}>
                {NFT_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Rarity */}
        <Select value={rarity} onValueChange={handleRarityChange}>
          <SelectTrigger className="w-36" aria-label="Filter by rarity">
            <SelectValue placeholder="All rarities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All rarities</SelectItem>
            <SelectItem value="common">Common</SelectItem>
            <SelectItem value="rare">Rare</SelectItem>
            <SelectItem value="epic">Epic</SelectItem>
            <SelectItem value="legendary">Legendary</SelectItem>
          </SelectContent>
        </Select>

        {/* Sort */}
        <Select value={sort} onValueChange={handleSortChange}>
          <SelectTrigger className="w-40" aria-label="Sort listings">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
            <SelectItem value="price_asc">Price: low → high</SelectItem>
            <SelectItem value="price_desc">Price: high → low</SelectItem>
            <SelectItem value="rarity">Rarity</SelectItem>
          </SelectContent>
        </Select>

        {/* Result count */}
        {!isLoading && pageData && (
          <span className="ml-auto text-xs text-muted-foreground">
            {pageData.total} listing{pageData.total !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* ── NFT grid ──────────────────────────────────────────────────── */}
      {isLoading ? (
        <div
          className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
          aria-busy="true"
          aria-label="Loading marketplace listings"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <NFTCardSkeleton key={i} />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <ShoppingBag className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No listings found</p>
            <p className="text-sm text-muted-foreground">
              Try adjusting your filters to see more results.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div
          className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
          aria-label="Marketplace listings"
        >
          {listings.map((listing) => {
            // Convert MarketplaceNFT → NFT shape expected by NFTCard
            const cardNft: NFT = {
              id: listing.id,
              nft_id: listing.nft_id,
              name: listing.name,
              description: listing.description,
              image_url: listing.image_url,
              rarity: listing.rarity,
              nft_type: listing.nft_type,
              purchase_price_eco_points: listing.price_eco_points,
            };
            return (
              <NFTCard
                key={listing.id}
                nft={cardNft}
                onBuy={(nft) => {
                  // Resolve back to full MarketplaceNFT by id
                  const full = listings.find((l) => l.id === nft.id);
                  if (full) setSelectedNFT(full);
                }}
                disabled={!memberId || !listing.is_tradeable || isDemo}
              />
            );
          })}
        </div>
      )}

      {/* ── Pagination ────────────────────────────────────────────────── */}
      {!isLoading && totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label="Pagination">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            aria-label="Previous page"
            className={[
              'inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
              'hover:bg-accent hover:text-accent-foreground',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            ].join(' ')}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Prev
          </button>

          <span className="text-sm text-muted-foreground" aria-live="polite">
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            aria-label="Next page"
            className={[
              'inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
              'hover:bg-accent hover:text-accent-foreground',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            ].join(' ')}
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      )}

      {/* ── Purchase modal ─────────────────────────────────────────────── */}
      <PurchaseModal
        nft={selectedNFT}
        balance={balance}
        onConfirm={handleConfirmPurchase}
        onClose={handleModalClose}
      />
    </div>
  );
}
