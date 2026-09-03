/**
 * NFT Collection Page
 *
 * Displays the user's NFT collection in a grid with equip/unequip controls
 * and a rarity breakdown stats sidebar.
 *
 * Task: 3.14 Create NFT collection page
 * Requirements: 8.1, 8.8, 8.9
 * Design: §4.1 Component Architecture (marketplace/collection/)
 *
 * RSC: this file is a server component. Interactive logic lives in CollectionGrid.
 */

import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, ShoppingBag } from 'lucide-react';
import { CollectionGrid } from '@/components/marketplace/CollectionGrid';

export const metadata: Metadata = {
  title: 'My Collection | Marketplace | ByeBut',
  description: 'View and manage your NFT collection — equip badges, skins, and power-ups.',
};

// ---------------------------------------------------------------------------
// Breadcrumb (RSC, no client state)
// ---------------------------------------------------------------------------

function Breadcrumb() {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-muted-foreground">
      <Link
        href="/dashboard/marketplace"
        className="flex items-center gap-1 hover:text-foreground transition-colors"
      >
        <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
        Marketplace
      </Link>
      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="text-foreground font-medium">My Collection</span>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Placeholder IDs are used here while the auth context integration (task 2.x)
 * is pending — matching the pattern used in the carbon dashboard page.
 * Once an auth-aware session provider is wired into the layout, replace these
 * with real values from the server-side session.
 */
const PLACEHOLDER_ACCOUNT_ID = '00000000-0000-0000-0000-000000000000';
const PLACEHOLDER_MEMBER_ID = '00000000-0000-0000-0000-000000000000';

export default function CollectionPage() {
  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb />

      {/* Page header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">My Collection</h1>
        <p className="text-muted-foreground">
          Manage your NFTs — equip badges, skins, and power-ups to show them off.
        </p>
      </div>

      {/* Interactive collection grid (client component) */}
      <CollectionGrid
        accountId={PLACEHOLDER_ACCOUNT_ID}
        memberId={PLACEHOLDER_MEMBER_ID}
      />
    </div>
  );
}
