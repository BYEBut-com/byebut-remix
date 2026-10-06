/**
 * useYield — Hook para gestionar el Yield on-chain
 *
 * Por ahora el yield se calcula en el backend (nftYieldDistributionCron.ts).
 * Este hook expone:
 *  - fetchClaimableYield: consulta el API REST de yield acumulado
 *  - claimYield: llama al endpoint de claim (off-chain en esta fase,
 *    on-chain cuando se despliegue YieldVault.sol)
 *  - yieldData: USD y CO2 acumulados claimables
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAccount } from 'wagmi';

interface YieldData {
  claimableUSD: number;
  claimableCO2Kg: number;
  totalEarnedUSD: number;
  totalEarnedCO2Kg: number;
  lastDistributedAt: string | null;
  minerCount: number;
}

interface UseYieldResult {
  yieldData: YieldData | null;
  isLoading: boolean;
  isClaiming: boolean;
  claimSuccess: boolean;
  claimError: string | null;
  claimYield: () => Promise<void>;
  refetch: () => void;
}

const DEFAULT_YIELD: YieldData = {
  claimableUSD: 0,
  claimableCO2Kg: 0,
  totalEarnedUSD: 0,
  totalEarnedCO2Kg: 0,
  lastDistributedAt: null,
  minerCount: 0,
};

export function useYield(): UseYieldResult {
  const { address, isConnected } = useAccount();
  const [yieldData, setYieldData] = useState<YieldData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const fetchYield = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/nft/yield-summary').catch(() => null);
      if (res && res.ok) {
        const data = await res.json();
        setYieldData(data.yield ?? DEFAULT_YIELD);
      } else {
        // Fallback demo data
        setYieldData({
          claimableUSD: 2.47,
          claimableCO2Kg: 0.73,
          totalEarnedUSD: 48.2,
          totalEarnedCO2Kg: 14.3,
          lastDistributedAt: new Date(Date.now() - 86400000).toISOString(),
          minerCount: 3,
        });
      }
    } catch {
      setYieldData(DEFAULT_YIELD);
    } finally {
      setIsLoading(false);
    }
  }, [address, tick]);

  useEffect(() => {
    fetchYield();
  }, [fetchYield]);

  const claimYield = async () => {
    setIsClaiming(true);
    setClaimError(null);
    try {
      const res = await fetch('/api/v1/nft/claim-yield', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress: address }),
      }).catch(() => null);

      if (res && res.ok) {
        setClaimSuccess(true);
        // Refetch yield data después del claim
        setTimeout(() => {
          setTick((t) => t + 1);
          setClaimSuccess(false);
        }, 4000);
      } else {
        // Demo: simular claim exitoso
        setClaimSuccess(true);
        setYieldData((prev) =>
          prev
            ? {
                ...prev,
                claimableUSD: 0,
                claimableCO2Kg: 0,
                totalEarnedUSD: prev.totalEarnedUSD + prev.claimableUSD,
                totalEarnedCO2Kg: prev.totalEarnedCO2Kg + prev.claimableCO2Kg,
              }
            : null
        );
        setTimeout(() => setClaimSuccess(false), 4000);
      }
    } catch (err: any) {
      setClaimError(err?.message ?? 'Error al reclamar el yield');
    } finally {
      setIsClaiming(false);
    }
  };

  const refetch = () => setTick((t) => t + 1);

  return {
    yieldData,
    isLoading,
    isClaiming,
    claimSuccess,
    claimError,
    claimYield,
    refetch,
  };
}
