'use client';

import { useState, useEffect, useCallback } from 'react';

export interface InactiveRewardsTransaction {
  id: string;
  amount_bye: number;
  created_at: string;
  reference_id?: string;
}

export interface InactiveRewardsData {
  user_id: string;
  period_type: 'daily' | 'weekly' | 'monthly';
  total_bye_earned: number;
  total_inactive_seconds: number;
  total_inactive_hours: number;
  estimated_discount_usd: number;
  transaction_count: number;
  recent_transactions: InactiveRewardsTransaction[];
}

interface UseInactiveRewardsReturn {
  data: InactiveRewardsData | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  period: 'daily' | 'weekly' | 'monthly';
  setPeriod: (period: 'daily' | 'weekly' | 'monthly') => void;
}

export function useInactiveRewards(): UseInactiveRewardsReturn {
  const [data, setData] = useState<InactiveRewardsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // '' = same-origin: Next rewrites proxyan /api/* al backend.
      const backendUrl =
        process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || '';

      const res = await fetch(`${backendUrl}/api/dashboard/inactive-rewards?period=${period}`, {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: No se pudo obtener los datos de inactive rewards`);
      }

      const result: InactiveRewardsData = await res.json();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    data,
    loading,
    error,
    refetch: fetchData,
    period,
    setPeriod,
  };
}
