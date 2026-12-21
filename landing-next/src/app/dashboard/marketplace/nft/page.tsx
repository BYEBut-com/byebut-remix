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
  title: 'Puntos Eco · Marketplace | ByeBut',
  description:
    'Canjeá tus puntos eco por insignias de logros, skins premium, power-ups y créditos de carbono. Para los NFT de mineros de carbono con precio en USD, mirá Verdes NFT (/dashboard/nft).',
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
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">
              Puntos Eco <span className="text-primary">· Marketplace</span>
            </h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
              Sector: Marketplace
            </span>
          </div>
          <p className="mt-1 text-muted-foreground">
            Canjeá tus puntos ecológicos por insignias de logros, skins premium del dashboard,
            power-ups y créditos de carbono verificados.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            ¿Buscás los Verdes NFT con precio en USD y yield diario?{' '}
            <a href="/dashboard/nft" className="text-primary underline underline-offset-2">
              Ir a Verdes NFT
            </a>
          </p>
        </div>
      </div>

      {/* ── Browser (client component handles all interactivity) ───────── */}
      <MarketplaceBrowserWrapper />
    </div>
  );
}
