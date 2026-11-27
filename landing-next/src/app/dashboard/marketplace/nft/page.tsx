/**
 * NFT Marketplace Page
 *
 * Server component shell — renders the static header and delegates
 * interactive browsing/purchasing to MarketplaceBrowser (client component).
 *
 * Task: 3.13 Create NFT marketplace page
 * Requirements: 8.1–8.12
 * Design: §4.1 Component Architecture (marketplace/)
 *
 * RSC rationale:
 *   - No user-specific auth state needed at render time (memberId is handled
 *     client-side to avoid SSR session complexity).
 *   - Static page header is rendered on the server for fast initial paint.
 *   - MarketplaceBrowser fetches data client-side to support interactive
 *     filters, pagination, and purchase flow.
 */

import type { Metadata } from 'next';
import { ShoppingBag } from 'lucide-react';
import { MarketplaceBrowserWrapper } from '@/components/marketplace/MarketplaceBrowserWrapper';

export const metadata: Metadata = {
  title: 'NFT Marketplace — Eco Points | ByeBut',
  description:
    'Browse and purchase achievement badges, premium skins, power-ups, and carbon credits using your eco points. For carbon-miner NFTs priced in USD, see the Carbon NFT Marketplace.',
};

export default function MarketplacePage() {
  return (
    <div className="space-y-6">
      {/* ── Page Header ────────────────────────────────────────────────── */}
      <div className="flex items-start gap-3">
        <div className="rounded-md bg-primary/10 p-2">
          <ShoppingBag className="h-6 w-6 text-primary" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            NFT Marketplace <span className="text-primary">· Eco Points</span>
          </h1>
          <p className="mt-1 text-muted-foreground">
            Spend your eco points on achievement badges, premium dashboard skins, power-ups, and
            verified carbon credits.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            ¿Buscás los Carbon NFTs con precio en USD y yield diario?{' '}
            <a href="/dashboard/nft" className="text-primary underline underline-offset-2">
              Ir al Carbon NFT Marketplace
            </a>
          </p>
        </div>
      </div>

      {/* ── Browser (client component handles all interactivity) ───────── */}
      <MarketplaceBrowserWrapper />
    </div>
  );
}
