'use client';

import { useState, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface PredictionAccuracyMetrics {
  prediction_accuracy_pct: number;
  cost_estimate_accuracy_pct: number;
  time_estimate_accuracy_pct: number;
  impact_estimate_accuracy_pct: number;
  confidence_calibration: number;
  total_predictions_made: number;
  total_predictions_executed: number;
}

interface PredictionMetricsResponse {
  accuracy_metrics: PredictionAccuracyMetrics;
  has_sufficient_data: boolean;
  last_updated: string;
}

interface AllDomainsResponse {
  domains: Record<string, PredictionAccuracyMetrics>;
  total_domains: number;
  last_updated: string;
}

interface ThresholdsResponse {
  // El sidecar devuelve un mapa dinámico de thresholds (confidence_min,
  // risk_tolerance_max, cost_threshold_usd, latency_budget_ms, ...).
  thresholds: Record<string, number>;
  updated?: boolean;
  weighted_accuracy?: number;
  sample_count?: number;
}

export function usePredictionData() {
  const [globalMetrics, setGlobalMetrics] = useState<PredictionMetricsResponse | null>(null);
  const [domainMetrics, setDomainMetrics] = useState<AllDomainsResponse | null>(null);
  const [thresholds, setThresholds] = useState<ThresholdsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchGlobalMetrics = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/v1/predictions/metrics', {
        method: 'GET',
      });
      if (!response.ok) throw new Error('Failed to fetch global metrics');
      const data = await response.json();
      setGlobalMetrics(data);
    } catch (err) {
      console.error('Error fetching global metrics:', err);
      setError('Error al cargar métricas globales');
    }
  }, []);

  const fetchDomainMetrics = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/v1/predictions/metrics/all-domains', {
        method: 'GET',
      });
      if (!response.ok) throw new Error('Failed to fetch domain metrics');
      const data = await response.json();
      setDomainMetrics(data);
    } catch (err) {
      console.error('Error fetching domain metrics:', err);
      // No set error for optional data
    }
  }, []);

  const fetchThresholds = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/v1/predictions/thresholds', {
        method: 'GET',
      });
      if (!response.ok) throw new Error('Failed to fetch thresholds');
      const data = await response.json();
      setThresholds(data);
    } catch (err) {
      console.error('Error fetching thresholds:', err);
      // No set error for optional data
    }
  }, []);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    await Promise.all([fetchGlobalMetrics(), fetchDomainMetrics(), fetchThresholds()]);
    setLoading(false);
  }, [fetchGlobalMetrics, fetchDomainMetrics, fetchThresholds]);

  const autoTune = useCallback(async () => {
    const response = await authenticatedFetch('/api/v1/predictions/tune', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Failed to auto-tune');
    }
    const data = await response.json();
    setThresholds(data);
    return data;
  }, []);

  // Initial fetch
  const initialFetch = useCallback(async () => {
    setLoading(true);
    await refetch();
    setLoading(false);
  }, [refetch]);

  return {
    globalMetrics,
    domainMetrics,
    thresholds,
    loading,
    error,
    refetch,
    autoTune,
    initialFetch,
  };
}
