/**
 * RarityBreakdown — Stats card showing NFT counts per rarity tier
 * plus total collection value in eco_points.
 *
 * RSC-compatible: accepts data as props, no client state needed.
 *
 * Task: 3.14
 * Requirements: 8.1, 8.9
 */

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { NFTRarity } from './NFTCard';

// ── Rarity display config ─────────────────────────────────────────────────────

interface RarityConfig {
  label: string;
  badgeClass: string;
  dotClass: string;
}

const RARITY_CONFIG: Record<NFTRarity, RarityConfig> = {
  common: {
    label: 'Common',
    badgeClass:
      'bg-gray-100 text-gray-700 border border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600',
    dotClass: 'bg-gray-400',
  },
  rare: {
    label: 'Rare',
    badgeClass:
      'bg-blue-100 text-blue-700 border border-blue-300 dark:bg-blue-900 dark:text-blue-300 dark:border-blue-700',
    dotClass: 'bg-blue-500',
  },
  epic: {
    label: 'Epic',
    badgeClass:
      'bg-purple-100 text-purple-700 border border-purple-300 dark:bg-purple-900 dark:text-purple-300 dark:border-purple-700',
    dotClass: 'bg-purple-500',
  },
  legendary: {
    label: 'Legendary',
    badgeClass:
      'bg-yellow-100 text-yellow-700 border border-yellow-400 dark:bg-yellow-900 dark:text-yellow-300 dark:border-yellow-600',
    dotClass: 'bg-yellow-500',
  },
};

const RARITY_ORDER: NFTRarity[] = ['legendary', 'epic', 'rare', 'common'];

// ── Props ─────────────────────────────────────────────────────────────────────

export interface RarityBreakdownData {
  common: number;
  rare: number;
  epic: number;
  legendary: number;
}

interface RarityBreakdownProps {
  breakdown: RarityBreakdownData;
  totalValueEcoPoints: number;
  className?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function RarityBreakdown({
  breakdown,
  totalValueEcoPoints,
  className,
}: RarityBreakdownProps) {
  const totalNFTs =
    breakdown.common + breakdown.rare + breakdown.epic + breakdown.legendary;

  return (
    <Card className={cn(className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Collection Stats</CardTitle>
        <CardDescription>Rarity breakdown of your NFTs</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Total value */}
        <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
          <span className="text-sm text-muted-foreground">Total collection value</span>
          <span className="font-semibold text-sm">
            {totalValueEcoPoints.toLocaleString()} eco pts
          </span>
        </div>

        {/* Total count */}
        <div className="flex items-center justify-between px-1">
          <span className="text-sm text-muted-foreground">Total NFTs</span>
          <span className="font-semibold text-sm">{totalNFTs}</span>
        </div>

        {/* Per-rarity breakdown */}
        <div className="space-y-2" role="list" aria-label="Rarity breakdown">
          {RARITY_ORDER.map((rarity) => {
            const count = breakdown[rarity];
            const config = RARITY_CONFIG[rarity];
            const pct = totalNFTs > 0 ? Math.round((count / totalNFTs) * 100) : 0;

            return (
              <div
                key={rarity}
                role="listitem"
                className="flex items-center gap-3"
              >
                {/* Dot */}
                <span
                  className={cn('h-2.5 w-2.5 shrink-0 rounded-full', config.dotClass)}
                  aria-hidden="true"
                />

                {/* Rarity badge */}
                <span
                  className={cn(
                    'inline-flex shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
                    config.badgeClass,
                  )}
                >
                  {config.label}
                </span>

                {/* Progress bar */}
                <div
                  className="flex-1 overflow-hidden rounded-full bg-muted h-1.5"
                  role="presentation"
                >
                  <div
                    className={cn('h-full rounded-full', config.dotClass)}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Count */}
                <span className="w-5 shrink-0 text-right text-sm font-medium tabular-nums">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
