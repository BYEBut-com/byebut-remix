'use client';

/**
 * MarketplaceBrowserWrapper
 *
 * Thin client component that reads the authenticated user's ID from AuthContext
 * and passes it down to MarketplaceBrowser.
 *
 * Kept separate from the RSC page so the page itself doesn't need 'use client'.
 */

import { useAuth } from '@/contexts/AuthContext';
import { MarketplaceBrowser } from '@/components/marketplace/MarketplaceBrowser';

export function MarketplaceBrowserWrapper() {
  const { user } = useAuth();
  // user.id is the Supabase Auth UUID used as member_id for eco_points queries
  return <MarketplaceBrowser memberId={user?.id ?? null} />;
}
