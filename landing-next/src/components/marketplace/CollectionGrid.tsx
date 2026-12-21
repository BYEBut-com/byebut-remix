'use client';

/**
 * CollectionGrid — interactive client component for My NFT Collection.
 *
 * Fetches the user's NFTs from GET /api/v1/marketplace/collection,
 * allows equip/unequip via POST /api/v1/marketplace/equip,
 * and surfaces a RarityBreakdown summary.
 *
 * Task: 3.14
 * Requirements: 8.1, 8.8, 8.9
 */

import { useState, useEffect, useCallback } from 'react';
import { ShoppingBag, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { authenticatedFetch } from '@/lib/api';
import { NFTCard, type NFT, type NFTRarity, type NFTType } from './NFTCard';
import { RarityBreakdown, type RarityBreakdownData } from './RarityBreakdown';
import { useAuth } from '@/contexts/AuthContext';

// ── API types ─────────────────────────────────────────────────────────────────

interface CollectionResponse {
  nfts: BackendCollectionNFT[];
  total_value_eco_points: number;
  rarity_breakdown: RarityBreakdownData;
}

interface EquipResponse {
  success: boolean;
  /** Fila cruda de nft_collection devuelta por POST /api/v1/marketplace/equip */
  equipped_nft?: BackendCollectionNFT;
  previous_nft?: BackendCollectionNFT;
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface CollectionGridProps {
  /**
   * Opcionales: si no se proveen, el componente resuelve account_id/member_id
   * reales desde la sesión (account_members del usuario autenticado).
   */
  accountId?: string;
  memberId?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Fila cruda que devuelve GET /api/v1/marketplace/collection (nft_collection). */
interface BackendCollectionNFT {
  id: string;
  nft_id?: string | null;
  name?: string | null;
  /** nft_collection.title — awardAchievementBadge guarda el nombre acá. */
  title?: string | null;
  description?: string | null;
  image_url?: string | null;
  rarity?: string | null;
  nft_type?: string | null;
  is_equipped?: boolean | null;
  purchase_price_eco_points?: number | null;
  attributes?: Record<string, unknown> | null;
}

const NFT_TYPES = new Set<NFTType>([
  'achievement_badge',
  'premium_skin',
  'power_up',
  'carbon_credit',
]);
const NFT_RARITIES = new Set<NFTRarity>(['common', 'rare', 'epic', 'legendary']);

/** nft_collection no tiene columna image_url: la imagen vive en attributes. */
function nftImageFromAttributes(attributes: Record<string, unknown> | null | undefined) {
  if (!attributes) return null;
  const candidate =
    attributes.image_url ?? attributes.imageUrl ?? attributes.image ?? attributes.thumbnail;
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
}

function toCardNFT(row: BackendCollectionNFT): NFT {
  return {
    id: row.id,
    // El backend /equip acepta tanto el PK `id` como el token `nft_id`.
    nft_id: row.nft_id ?? row.id,
    name: row.name ?? row.title ?? 'NFT sin título',
    description: row.description ?? undefined,
    image_url: row.image_url ?? nftImageFromAttributes(row.attributes),
    rarity: NFT_RARITIES.has(row.rarity as NFTRarity) ? (row.rarity as NFTRarity) : 'common',
    nft_type: NFT_TYPES.has(row.nft_type as NFTType)
      ? (row.nft_type as NFTType)
      : 'achievement_badge',
    is_equipped: row.is_equipped ?? false,
    purchase_price_eco_points: row.purchase_price_eco_points ?? undefined,
    attributes: row.attributes ?? undefined,
  };
}

/**
 * Resuelve account_id + member_id reales del usuario autenticado:
 *   GET /api/v1/dashboard/accounts?limit=1 → accounts[0].id
 *   GET /api/v1/dashboard/accounts/:id     → members[] → fila con user_id = user.id
 * Devuelve nulls si no hay sesión o membresía (estado vacío honesto).
 */
async function resolveMarketplaceIdentity(
  authUserId: string
): Promise<{ accountId: string | null; memberId: string | null }> {
  const accountsRes = await authenticatedFetch('/api/v1/dashboard/accounts?limit=1');
  if (!accountsRes.ok) return { accountId: null, memberId: null };
  const accountsData = (await accountsRes.json()) as { accounts?: { id?: string }[] };
  const accountId = accountsData.accounts?.[0]?.id ?? null;
  if (!accountId) return { accountId: null, memberId: null };

  const accountRes = await authenticatedFetch(`/api/v1/dashboard/accounts/${accountId}`);
  if (!accountRes.ok) return { accountId, memberId: null };
  const accountData = (await accountRes.json()) as {
    members?: { id?: string; user_id?: string; status?: string }[];
  };
  // account_members.user_id es el UUID de Supabase Auth del usuario.
  const myMember = (accountData.members ?? []).find(
    (m) => m.user_id === authUserId && m.status !== 'suspended'
  );
  return { accountId, memberId: myMember?.id ?? null };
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
      <h3 className="text-lg font-semibold">Todavía no tenés NFTs</h3>
      <p className="mt-1 text-sm text-muted-foreground max-w-xs">
        Visitá el marketplace para descubrir y coleccionar insignias de logros, skins premium y
        mucho más.
      </p>
      <Button asChild variant="outline" className="mt-4">
        <a href="/dashboard/marketplace/nft">Explorar marketplace</a>
      </Button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function CollectionGrid({
  accountId: accountIdProp,
  memberId: memberIdProp,
}: CollectionGridProps) {
  const { user } = useAuth();

  // Identidad resuelta: props explícitas ganan; si no, se resuelve vía API.
  const [resolved, setResolved] = useState<{ accountId: string | null; memberId: string | null }>({
    accountId: accountIdProp ?? null,
    memberId: memberIdProp ?? null,
  });
  const [identityLoading, setIdentityLoading] = useState(!accountIdProp || !memberIdProp);
  const [identityError, setIdentityError] = useState(false);

  const accountId = accountIdProp ?? resolved.accountId;
  const memberId = memberIdProp ?? resolved.memberId;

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

  // ── Identity resolution (solo si no vinieron por props) ────────────────

  useEffect(() => {
    if (accountIdProp && memberIdProp) {
      setIdentityLoading(false);
      return;
    }
    if (!user?.id) {
      setIdentityLoading(false);
      setIdentityError(true);
      return;
    }

    let cancelled = false;
    setIdentityLoading(true);
    setIdentityError(false);

    resolveMarketplaceIdentity(user.id)
      .then((ids) => {
        if (cancelled) return;
        setResolved(ids);
        if (!ids.accountId || !ids.memberId) setIdentityError(true);
      })
      .catch(() => {
        if (!cancelled) setIdentityError(true);
      })
      .finally(() => {
        if (!cancelled) setIdentityLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accountIdProp, memberIdProp, user?.id]);

  // ── Data fetching ────────────────────────────────────────────────────────

  const fetchCollection = useCallback(async () => {
    if (!accountId || !memberId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        account_id: accountId,
        member_id: memberId,
      });
      const res = await authenticatedFetch(`/api/v1/marketplace/collection?${params.toString()}`);

      if (!res.ok) {
        throw new Error(`No se pudo cargar la colección (${res.status})`);
      }

      const data: CollectionResponse = await res.json();
      setNfts((data.nfts ?? []).map(toCardNFT));
      setRarityBreakdown(data.rarity_breakdown ?? { common: 0, rare: 0, epic: 0, legendary: 0 });
      setTotalValueEcoPoints(data.total_value_eco_points ?? 0);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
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
      if (equippingId !== null || !memberId) return; // already processing / sin membresía
      setEquippingId(nft.nft_id);

      try {
        const res = await authenticatedFetch('/api/v1/marketplace/equip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ member_id: memberId, nft_id: nft.nft_id }),
        });

        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
          throw new Error(body.message ?? body.error ?? `Request failed (${res.status})`);
        }

        const data: EquipResponse = await res.json();

        // Optimistically update local state instead of a full re-fetch.
        // nft_id puede ser null en la fila → fallback al PK `id` (ambos los
        // acepta el backend /equip y toCardNFT usa el mismo fallback).
        const equippedRow = data.equipped_nft;
        const equippedId = equippedRow ? (equippedRow.nft_id ?? equippedRow.id) : null;
        const prevRow = data.previous_nft;
        const prevId = prevRow ? (prevRow.nft_id ?? prevRow.id) : null;

        if (equippedId) {
          setNfts((prev) =>
            prev.map((n) => {
              if (n.nft_id === equippedId || n.id === equippedId) {
                return { ...n, is_equipped: true };
              }
              // Unequip the previous NFT of this type (server may have done so)
              if (prevId && (n.nft_id === prevId || n.id === prevId)) {
                return { ...n, is_equipped: false };
              }
              return n;
            })
          );
        }

        showToast('¡NFT equipado!');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo equipar';
        showToast(`Error: ${msg}`);
      } finally {
        setEquippingId(null);
      }
    },
    [equippingId, memberId]
  );

  const handleUnequip = useCallback(
    async (nft: NFT) => {
      if (equippingId !== null || !memberId) return;
      setEquippingId(nft.nft_id);

      try {
        // nft_id: null → el backend des-equipa TODOS los NFTs del member.
        const res = await authenticatedFetch('/api/v1/marketplace/equip', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ member_id: memberId, nft_id: null }),
        });

        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
          throw new Error(body.message ?? body.error ?? `Request failed (${res.status})`);
        }

        // Refrescar: el unequip es global por member, no solo esta card.
        await fetchCollection();

        showToast('NFT desequipado');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo desequipar';
        showToast(`Error: ${msg}`);
      } finally {
        setEquippingId(null);
      }
    },
    [equippingId, memberId, fetchCollection]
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
              {nfts.length} NFT{nfts.length !== 1 ? 's' : ''} en tu colección
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchCollection()}
          disabled={isLoading}
          aria-label="Actualizar colección"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="ml-1.5">Actualizar</span>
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
            reintentar
          </button>
        </div>
      )}

      {/* Loading */}
      {(isLoading || identityLoading) && <CollectionSkeleton />}

      {/* Sin sesión / sin membresía: estado honesto, nunca IDs falsos */}
      {!identityLoading && !isLoading && (identityError || !accountId || !memberId) && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
          <ShoppingBag className="h-12 w-12 text-muted-foreground mb-4" aria-hidden="true" />
          <h3 className="text-lg font-semibold">No se pudo cargar tu colección</h3>
          <p className="mt-1 text-sm text-muted-foreground max-w-xs">
            Iniciá sesión y completá el onboarding para ver tus NFTs. Tu cuenta necesita una
            membresía activa.
          </p>
        </div>
      )}

      {/* Loaded */}
      {!isLoading && !identityLoading && !identityError && !error && accountId && memberId && (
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
                            aria-label={`Desequipar ${nft.name}`}
                          >
                            {equippingId === nft.nft_id ? 'Desequipando…' : 'Desequipar'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            className="w-full"
                            disabled={equippingId === nft.nft_id}
                            onClick={() => handleEquip(nft)}
                            aria-label={`Equipar ${nft.name}`}
                          >
                            {equippingId === nft.nft_id ? 'Equipando…' : 'Equipar'}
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
