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
  title: 'Mi colección | Marketplace | ByeBut',
  description: 'Ver y administrar tu colección NFT — equipá insignias, skins y power-ups.',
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

export default function CollectionPage() {
  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <Breadcrumb />

      {/* Page header */}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight text-white">Mi colección</h1>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
            Sector: Marketplace
          </span>
        </div>
        <p className="text-muted-foreground">
          Administrá tus NFTs — equipá insignias, skins y power-ups para mostrarlos.
        </p>
      </div>

      {/*
        CollectionGrid resuelve account_id/member_id reales desde la sesión
        (account_members del usuario autenticado). Sin sesión muestra un estado
        vacío honesto — nunca IDs placeholder.
      */}
      <CollectionGrid />
    </div>
  );
}
