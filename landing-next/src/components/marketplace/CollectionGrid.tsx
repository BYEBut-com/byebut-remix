'use client';

/**
 * CollectionGrid — interactive client component for My NFT Collection.
 *
 * Fetches the user's NFTs from GET /api/marketplace/collection,
 * allows equip/unequip via POST /api/marketplace/equip,
 * and surfaces a RarityBreakdown summary.
 *
 * Task: 3.14
 * Requirements: 8.1, 8.8, 8.9
 */

import { useState, useEffect, useCallback } from 'react';
import { ShoppingBag, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/skeleton';
import { NFTCard, type NFT } from './NFTCard';
import { RarityBreakdown, type RarityBreakdownData } from './RarityBreakdown';

// ── API types ─────────────────────────────────────────────────────────────────

interface CollectionResponse {
  nfts: NFT[];
  total_value_eco_points: number;
  rarity_breakdown: RarityBreakdownData;
}

interface EquipResponse {
  success: boolean;
  equipped_nft: NFT;
  previous_nft?: NFT;
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface CollectionGridProps {
  accountId: string;
  memberId: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getApiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';
}

// ── Skeleton grid ─────────────────────────────────────────────────────────────

function CollectionSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex flex-col rounded-lg border overflow-hidden">
          <Skeleton className="aspect-square w-full" />
          <div className="p-3 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-8 w-full mt-2" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyCollection() {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
      <ShoppingBag className="h-12 w-12 text-muted-foreground mb-4" aria-hidden="true" />
      <h3 className="text-lg font-semibold">No NFTs yet</h3>
      <p className="mt-1 text-sm text-muted-foreground max-w-xs">
        Visit the marketplace to discover and collect achievement badges, premium skins, and more!
      </p>
      <Button asChild variant="outline" className="mt-4">
        <a href="/dashboard/marketplace">Browse Marketplace</a>
      </Button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function CollectionGrid({ accountId, memberId }: CollectionGridProps) {
  const [nfts, setNfts] = useState<NFT[]>([]);
  const [rarityBreakdown, setRarityBreakdown] = useState<RarityBreakdownData>({
    common: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
  });
  const [totalValueEcoPoints, setTotalValueEcoPoints] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** nft_id of the NFT currently being equipped/unequipped */
  const [equippingId, setEquippingId] = useState<string | null>(null);
  /** Toast message shown briefly after equip actions */
  const [toast, setToast] = useState<string | null>(null);

  // ── Data fetching ────────────────────────────────────────────────────────

  const fetchCollection = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const base = getApiBase();
      const url = `${base}/api/marketplace/collection?account_id=${encodeURIComponent(accountId)}&member_id=${encodeURIComponent(memberId)}`;
      const res = await fetch(url);

      if (!res.ok) {
        throw new Error(`Failed to load collection (${res.status})`);
      }

      const data: CollectionResponse = await res.json();
      setNfts(data.nfts ?? []);
      setRarityBreakdown(
        data.rarity_breakdown ?? { common: 0, rare: 0, epic: 0, legendary: 0 },
      );
      setTotalValueEcoPoints(data.total_value_eco_points ?? 0);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      // Keep stale data visible if any
    } finally {
      setIsLoading(false);
    }
  }, [accountId, memberId]);

  useEffect(() => {
    fetchCollection();
  }, [fetchCollection]);

  // ── Equip / unequip ──────────────────────────────────────────────────────

  const handleEquip = useCallback(
    async (nft: NFT) => {
      if (equippingId !== null) return; // already processing
      setEquippingId(nft.nft_id);

      try {
        const base = getApiBase();
        const res = await fetch(`${base}/api/marketplace/equip`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ member_id: memberId, nft_id: nft.nft_id }),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? `Request failed (${res.status})`);
        }

        const data: EquipResponse = await res.json();

        // Optimistically update local state instead of a full re-fetch.
        // The server enforces the one-equipped-per-type rule, so we reflect
        // what the response tells us.
        setNfts((prev) => {
          const equippedId = data.equipped_nft.nft_id;
          const prevId = data.previous_nft?.nft_id;

          return prev.map((n) => {
            if (n.nft_id === equippedId) return { ...n, is_equipped: true };
            // Unequip the previous NFT of this type (server may have done so)
            if (prevId && n.nft_id === prevId) return { ...n, is_equipped: false };
            return n;
          });
        });

        showToast('NFT equipped!');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Equip failed';
        showToast(`Error: ${msg}`);
      } finally {
        setEquippingId(null);
      }
    },
    [equippingId, memberId],
  );

  const handleUnequip = useCallback(
    async (nft: NFT) => {
      if (equippingId !== null) return;
      setEquippingId(nft.nft_id);

      try {
        const base = getApiBase();
        const res = await fetch(`${base}/api/marketplace/equip`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ member_id: memberId, nft_id: null }),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? `Request failed (${res.status})`);
        }

        // Mark the unequipped NFT locally
        setNfts((prev) =>
          prev.map((n) => (n.nft_id === nft.nft_id ? { ...n, is_equipped: false } : n)),
        );

        showToast('NFT unequipped');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unequip failed';
        showToast(`Error: ${msg}`);
      } finally {
        setEquippingId(null);
      }
    },
    [equippingId, memberId],
  );

  // ── Toast helper ─────────────────────────────────────────────────────────

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 rounded-md bg-foreground px-4 py-2 text-sm text-background shadow-lg"
        >
          {toast}
        </div>
      )}

      {/* Stats + refresh row */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          {!isLoading && !error && (
            <span>
              {nfts.length} NFT{nfts.length !== 1 ? 's' : ''} in your collection
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchCollection()}
          disabled={isLoading}
          aria-label="Refresh collection"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="ml-1.5">Refresh</span>
        </Button>
      </div>

      {/* Error banner */}
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error} —{' '}
          <button
            className="underline hover:no-underline focus:outline-none"
            onClick={() => fetchCollection()}
          >
            retry
          </button>
        </div>
      )}

      {/* Loading */}
      {isLoading && <CollectionSkeleton />}

      {/* Loaded */}
      {!isLoading && !error && (
        <>
          {nfts.length === 0 ? (
            <EmptyCollection />
          ) : (
            <div className="grid gap-6 xl:grid-cols-4">
              {/* NFT grid — takes 3/4 on xl */}
              <div className="xl:col-span-3">
                <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                  {nfts.map((nft) => (
                    <NFTCard
                      key={nft.id}
                      nft={nft}
                      action={
                        nft.is_equipped ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            disabled={equippingId === nft.nft_id}
                            onClick={() => handleUnequip(nft)}
                            aria-label={`Unequip ${nft.name}`}
                          >
                            {equippingId === nft.nft_id ? 'Unequipping…' : 'Unequip'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            className="w-full"
                            disabled={equippingId === nft.nft_id}
                            onClick={() => handleEquip(nft)}
                            aria-label={`Equip ${nft.name}`}
                          >
                            {equippingId === nft.nft_id ? 'Equipping…' : 'Equip'}
                          </Button>
                        )
                      }
                    />
                  ))}
                </div>
              </div>

              {/* Rarity breakdown sidebar */}
              <aside className="xl:col-span-1">
                <RarityBreakdown
                  breakdown={rarityBreakdown}
                  totalValueEcoPoints={totalValueEcoPoints}
                  className="sticky top-4"
                />
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}
