'use client';

import { useCallback, useEffect, useState } from 'react';
import { Leaf, TrendingUp } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtime } from '@/hooks/useRealtime';
import { useAuth } from '@/contexts/AuthContext';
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
  const [loadError, setLoadError] = useState(false);
  const { session } = useAuth();
  const accessToken = session?.access_token;

  const refreshCarbonData = useCallback(async () => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl || !accountId || !accessToken) {
      setLoadError(true);
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${apiUrl}/api/dashboard/config/stats?account_id=${encodeURIComponent(accountId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!response.ok) {
        setLoadError(true);
        return;
      }

      const result = await response.json();
      if (
        typeof result?.carbon?.weekKg === 'number' &&
        Number.isFinite(result.carbon.weekKg) &&
        typeof result.carbon.monthKg === 'number' &&
        Number.isFinite(result.carbon.monthKg)
      ) {
        setData(result.carbon);
        setLoadError(false);
      } else {
        setLoadError(true);
      }
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [accountId, accessToken]);

  // Subscribe to real-time carbon update events (Requirement 7.5)
  const { isConnected } = useRealtime({
    accountId: accountId || '',
    onEvent: (event: RealtimeEvent) => {
      if (event.type === 'carbon_update' || (event.type as string) === 'CarbonUpdate') {
        void refreshCarbonData();
      }
    },
  });

  // Initial fetch of carbon data (Requirement 6.9: Initial load)
  useEffect(() => {
    void refreshCarbonData();
  }, [refreshCarbonData]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-[#10B981]/10 p-2">
          <Leaf className="h-5 w-5 text-[#10B981]" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <p className="text-2xl font-bold text-[#0D1117]">
            {data?.weekKg?.toFixed(2) ?? '—'}{' '}
            <span className="text-base font-normal text-[#6B7280]">kg</span>
          </p>
          <p className="text-xs text-[#6B7280]">CO₂ ahorrado esta semana</p>
        </div>
        <span
          className={`text-xs px-2 py-1 rounded-full ${isConnected ? 'bg-[#10B981]/10 text-[#10B981]' : 'bg-[#C9A227]/10 text-[#C9A227]'}`}
        >
          {isConnected ? '● En vivo' : '● Actualizando...'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md bg-[#F3F4F6] p-3 text-center border border-[#E2E8F0]">
          <p className="text-lg font-bold text-[#0D1117]">
            {data ? (data.weekKg * 48).toFixed(1) : '—'}
          </p>
          <p className="text-xs text-[#6B7280]">días·árbol equiv.</p>
        </div>
        <div className="rounded-md bg-[#F3F4F6] p-3 text-center border border-[#E2E8F0]">
          <p className="text-lg font-bold text-[#0D1117]">
            {data ? (data.weekKg * 6.3).toFixed(1) : '—'}
          </p>
          <p className="text-xs text-[#6B7280]">km no conducidos</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-[#6B7280]">
        <TrendingUp className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
        <span>
          Total mensual:{' '}
          <span className="font-medium text-[#0D1117]">{data?.monthKg?.toFixed(2) ?? '—'} kg</span>
        </span>
      </div>
      {!loading && loadError && (
        <p role="status" className="text-xs text-[#6B7280]">
          Métricas no disponibles
        </p>
      )}
    </div>
  );
}
