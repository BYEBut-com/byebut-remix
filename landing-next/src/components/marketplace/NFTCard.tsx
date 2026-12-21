/**
 * NFTCard — RSC-compatible display card for a single NFT.
 *
 * Responsibilities:
 * - Render NFT image (or placeholder), name, rarity badge
 * - Show "Equipped" indicator when is_equipped is true
 * - Expose an optional action slot for equip/unequip buttons
 *
 * Task: 3.13 / 3.14
 * Requirements: 8.1, 8.8, 8.9
 */

import { cn } from '@/lib/utils';

export type NFTRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type NFTType = 'achievement_badge' | 'premium_skin' | 'power_up' | 'carbon_credit';

export interface NFT {
  /** UUID PK in nft_collection */
  id: string;
  /** Unique token id (e.g. blockchain token id or internal id) */
  nft_id: string;
  name: string;
  description?: string;
  image_url?: string | null;
  rarity: NFTRarity;
  nft_type: NFTType;
  /** Whether the NFT is currently equipped. Defaults to false when absent. */
  is_equipped?: boolean;
  /** Eco-points value */
  purchase_price_eco_points?: number;
  attributes?: Record<string, unknown>;
}

// ── Rarity colour map ─────────────────────────────────────────────────────────

const RARITY_LABELS: Record<NFTRarity, string> = {
  common: 'Común',
  rare: 'Raro',
  epic: 'Épico',
  legendary: 'Legendario',
};

const RARITY_BADGE_CLASSES: Record<NFTRarity, string> = {
  common: 'bg-zinc-900 text-gray-700 border-zinc-700 dark:bg-gray-800 dark:text-gray-300',
  rare: 'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900 dark:text-blue-300',
  epic: 'bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900 dark:text-purple-300',
  legendary:
    'bg-yellow-100 text-yellow-700 border-yellow-400 dark:bg-yellow-900 dark:text-yellow-300',
};

const RARITY_BORDER_CLASSES: Record<NFTRarity, string> = {
  common: 'border-zinc-800 dark:border-gray-700',
  rare: 'border-blue-300 dark:border-blue-700',
  epic: 'border-purple-300 dark:border-purple-700',
  legendary: 'border-yellow-400 dark:border-yellow-600',
};

// ── Component ─────────────────────────────────────────────────────────────────

interface NFTCardProps {
  nft: NFT;
  /** Slot for action buttons (e.g. equip/unequip) — rendered in the card footer */
  action?: React.ReactNode;
  /**
   * Called when the user clicks "Buy" in marketplace browse context.
   * When provided, a Buy button is rendered instead of the action slot.
   */
  onBuy?: (nft: NFT) => void;
  /** Disables interactive elements (e.g. when not authenticated) */
  disabled?: boolean;
  className?: string;
}

export function NFTCard({ nft, action, onBuy, disabled = false, className }: NFTCardProps) {
  const rarityLabel = RARITY_LABELS[nft.rarity];

  return (
    <article
      className={cn(
        'relative flex flex-col rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden',
        RARITY_BORDER_CLASSES[nft.rarity],
        className
      )}
      aria-label={`NFT: ${nft.name}`}
    >
      {/* Equipped badge */}
      {nft.is_equipped === true && (
        <div
          className="absolute top-2 right-2 z-10 flex items-center gap-1 rounded-full bg-green-600 px-2 py-0.5 text-xs font-semibold text-white shadow"
          aria-label="Equipado"
        >
          <span aria-hidden="true">✓</span>
          Equipado
        </div>
      )}

      {/* Image area */}
      <div className="aspect-square w-full overflow-hidden bg-muted">
        {nft.image_url ? (
          <img
            src={nft.image_url}
            alt={nft.name}
            className="h-full w-full object-cover transition-transform"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-4xl select-none"
            aria-hidden="true"
          >
            {nft.nft_type === 'achievement_badge' ? '🏆' : ''}
            {nft.nft_type === 'premium_skin' ? '🎨' : ''}
            {nft.nft_type === 'power_up' ? '⚡' : ''}
            {nft.nft_type === 'carbon_credit' ? '🌱' : ''}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-1">
          <h3 className="text-sm font-semibold leading-tight line-clamp-2">{nft.name}</h3>
          <span
            className={cn(
              'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
              RARITY_BADGE_CLASSES[nft.rarity]
            )}
          >
            {rarityLabel}
          </span>
        </div>

        {nft.purchase_price_eco_points !== undefined && (
          <p className="text-xs text-muted-foreground">
            {nft.purchase_price_eco_points.toLocaleString()} puntos eco
          </p>
        )}

        {/* Action slot — onBuy takes priority over action */}
        {onBuy ? (
          <button
            type="button"
            onClick={() => onBuy(nft)}
            disabled={disabled}
            className="mt-1 w-full rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`Comprar ${nft.name}`}
          >
            Comprar
          </button>
        ) : action ? (
          <div className="mt-1">{action}</div>
        ) : null}
      </div>
    </article>
  );
}
