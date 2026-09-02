'use client';

import { useEffect, useState } from 'react';
import { Leaf, TrendingUp } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtime } from '@/hooks/useRealtime';
import type { RealtimeEvent } from '@/types/realtime';

interface CarbonData {
  weekKg: number;
  monthKg: number;
}

/**
 * CarbonFootprintWidget - Real-time Carbon Footprint Tracking
 *
 * Displays CO₂ savings for the current week and month with environmental equivalents.
 * Subscribes to WebSocket carbon_update events for real-time CO₂ calculations.
 *
 * **Requirements Implemented:**
 * - Requirement 6.9: Display total CO₂ saved and breakdown
 * - Requirement 7.5: Subscribe to carbon_update events
 * - Requirement 7.8: Automatic WebSocket reconnection
 *
 * **Event Flow:**
 * 1. Component mounts → initial fetch from API
 * 2. useRealtime connects to WebSocket
 * 3. WebSocket server broadcasts carbon_update events when logs are created
 * 4. onEvent callback updates carbon stats in state without re-fetching
 */
export function CarbonFootprintWidget({ accountId }: { accountId?: string }) {
  const [data, setData] = useState<CarbonData | null>(null);
  const [loading, setLoading] = useState(true);

  // Subscribe to real-time carbon update events (Requirement 7.5)
  const { isConnected } = useRealtime({
    accountId: accountId || '',
    onEvent: (event: RealtimeEvent) => {
      // Handle carbon_update events
      if (event.type === 'carbon_update') {
        const { weekKg, monthKg } = event.data;
        
        // Update carbon data in local state immediately
        if (typeof weekKg === 'number' && typeof monthKg === 'number') {
          setData({ weekKg, monthKg });
        }
      }
    },
  });

  // Initial fetch of carbon data (Requirement 6.9: Initial load)
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl || !accountId) {
      setLoading(false);
      return;
    }
    fetch(`${apiUrl}/api/dashboard/stats?account_id=${accountId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.carbon) setData(d.carbon);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [accountId]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-green-100 p-2 dark:bg-green-900">
          <Leaf
            className="h-5 w-5 text-green-600 dark:text-green-400"
            aria-hidden="true"
          />
        </div>
        <div className="flex-1">
          <p className="text-2xl font-bold">
            {data?.weekKg?.toFixed(2) ?? 0}{' '}
            <span className="text-base font-normal text-muted-foreground">
              kg
            </span>
          </p>
          <p className="text-xs text-muted-foreground">CO₂ saved this week</p>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full ${isConnected ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'}`}>
          {isConnected ? '● Live' : '● Updating...'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md bg-secondary p-3 text-center">
          <p className="text-lg font-bold">{((data?.weekKg ?? 0) * 48).toFixed(1)}</p>
          <p className="text-xs text-muted-foreground">tree·days equiv.</p>
        </div>
        <div className="rounded-md bg-secondary p-3 text-center">
          <p className="text-lg font-bold">{((data?.weekKg ?? 0) * 6.3).toFixed(1)}</p>
          <p className="text-xs text-muted-foreground">km not driven</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Monthly total:{' '}
          <span className="font-medium text-foreground">
            {data?.monthKg?.toFixed(2) ?? 0} kg
          </span>
        </span>
      </div>
    </div>
  );
}
