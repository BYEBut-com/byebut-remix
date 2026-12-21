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
  /** account_id real (accounts.id) resuelto desde account_members del usuario. */
  accountId: string | null;
  /** member_id real (account_members.id) — NO el UUID de Supabase Auth. */
  memberId: string | null;
  /** true mientras se resuelve la membresía del usuario. */
  identityLoading?: boolean;
}

export function MarketplaceBrowser({
  accountId,
  memberId,
  identityLoading = false,
}: MarketplaceBrowserProps) {
  // Filter / sort state
  const [category, setCategory] = useState<NFTType | 'all'>('all');
  const [rarity, setRarity] = useState<NFTRarity | 'all'>('all');
  const [sort, setSort] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);

  // Data state
  const [pageData, setPageData] = useState<MarketplacePage | null>(null);
  const [balance, setBalance] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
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
        setFetchError(null);
      } else {
        // API no responde OK: estado vacío honesto, sin datos fabricados.
        setPageData(null);
        setFetchError('No se pudieron cargar los listados del marketplace.');
      }
    } catch {
      setPageData(null);
      setFetchError('No se pudieron cargar los listados del marketplace.');
    } finally {
      setIsLoading(false);
    }
  }, [category, rarity, sort, page]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  // ── Fetch eco_points balance ─────────────────────────────────────────────

  useEffect(() => {
    if (!memberId || !accountId) return;

    fetchEcoPointsBalance(memberId, accountId)
      .then((b) => {
        if (b) setBalance(b.balance);
      })
      .catch(() => {
        // Balance unavailable — leave at 0
      });
  }, [memberId, accountId]);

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
    if (!memberId || !accountId) {
      throw new Error('No se pudo resolver tu membresía. Recargá la página e intentá de nuevo.');
    }

    await purchaseNFT(nft.id, memberId, accountId);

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
        <span className="text-sm font-medium">Tu balance de puntos eco</span>
        <span className="flex items-center gap-1 text-sm font-bold text-green-700 dark:text-green-400">
          <span aria-label="Balance de puntos eco">
            {memberId ? balance.toLocaleString() : '—'}
          </span>
          <span className="font-normal text-muted-foreground">pts</span>
        </span>
      </div>

      {/* ── Identity notice ──────────────────────────────────────────── */}
      {!identityLoading && (!memberId || !accountId) && (
        <div
          className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
          role="status"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            No pudimos resolver tu cuenta o membresía. Iniciá sesión (o creá una cuenta desde el
            onboarding) para ver tu balance y comprar NFTs.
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
        aria-label="Filtros del marketplace"
      >
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Filter className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Filtros</span>
        </div>

        {/* Category */}
        <Select value={category} onValueChange={handleCategoryChange}>
          <SelectTrigger className="w-44" aria-label="Filtrar por categoría">
            <SelectValue placeholder="Todas las categorías" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las categorías</SelectItem>
            {(Object.keys(NFT_TYPE_LABELS) as NFTType[]).map((type) => (
              <SelectItem key={type} value={type}>
                {NFT_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Rarity */}
        <Select value={rarity} onValueChange={handleRarityChange}>
          <SelectTrigger className="w-36" aria-label="Filtrar por rareza">
            <SelectValue placeholder="Todas las rarezas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las rarezas</SelectItem>
            <SelectItem value="common">Común</SelectItem>
            <SelectItem value="rare">Raro</SelectItem>
            <SelectItem value="epic">Épico</SelectItem>
            <SelectItem value="legendary">Legendario</SelectItem>
          </SelectContent>
        </Select>

        {/* Sort */}
        <Select value={sort} onValueChange={handleSortChange}>
          <SelectTrigger className="w-40" aria-label="Ordenar listados">
            <SelectValue placeholder="Ordenar por" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Más nuevos primero</SelectItem>
            <SelectItem value="popular">Más populares</SelectItem>
            <SelectItem value="price_low">Precio: menor → mayor</SelectItem>
            <SelectItem value="price_high">Precio: mayor → menor</SelectItem>
          </SelectContent>
        </Select>

        {/* Result count */}
        {!isLoading && pageData && (
          <span className="ml-auto text-xs text-muted-foreground">
            {pageData.total} listado{pageData.total !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* ── NFT grid ──────────────────────────────────────────────────── */}
      {isLoading ? (
        <div
          className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
          aria-busy="true"
          aria-label="Cargando listados del marketplace"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <NFTCardSkeleton key={i} />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 gap-3 text-center">
            <ShoppingBag className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No se encontraron listados</p>
            <p className="text-sm text-muted-foreground">
              Probá ajustar los filtros para ver más resultados.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div
          className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
          aria-label="Listados del marketplace"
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
                disabled={!memberId || !accountId || !listing.is_tradeable}
              />
            );
          })}
        </div>
      )}

      {/* ── Pagination ────────────────────────────────────────────────── */}
      {!isLoading && totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label="Paginación">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            aria-label="Página anterior"
            className={[
              'inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
              'hover:bg-accent hover:text-accent-foreground',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            ].join(' ')}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Anterior
          </button>

          <span className="text-sm text-muted-foreground" aria-live="polite">
            Página <strong>{page}</strong> de <strong>{totalPages}</strong>
          </span>

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            aria-label="Página siguiente"
            className={[
              'inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
              'hover:bg-accent hover:text-accent-foreground',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            ].join(' ')}
          >
            Siguiente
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
