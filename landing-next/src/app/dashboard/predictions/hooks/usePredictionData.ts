'use client';

import { useState, useCallback } from 'react';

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

interface LearnedThresholds {
  confidence_adjustment_factor: number;
  impact_weight_adjustment: number;
  risk_weight_adjustment: number;
  effort_weight_adjustment: number;
  last_updated: string;
}

interface ThresholdsResponse {
  thresholds: LearnedThresholds;
  can_auto_tune: boolean;
}

export function usePredictionData() {
  const [globalMetrics, setGlobalMetrics] = useState<PredictionMetricsResponse | null>(null);
  const [domainMetrics, setDomainMetrics] = useState<AllDomainsResponse | null>(null);
  const [thresholds, setThresholds] = useState<ThresholdsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002/api/v1';

  const fetchGlobalMetrics = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/predictions/metrics`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to fetch global metrics');
      const data = await response.json();
      setGlobalMetrics(data);
    } catch (err) {
      console.error('Error fetching global metrics:', err);
      setError('Error al cargar métricas globales');
    }
  }, [API_BASE]);

  const fetchDomainMetrics = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/predictions/metrics/all-domains`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to fetch domain metrics');
      const data = await response.json();
      setDomainMetrics(data);
    } catch (err) {
      console.error('Error fetching domain metrics:', err);
      // No set error for optional data
    }
  }, [API_BASE]);

  const fetchThresholds = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/predictions/thresholds`, {
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Failed to fetch thresholds');
      const data = await response.json();
      setThresholds(data);
    } catch (err) {
      console.error('Error fetching thresholds:', err);
      // No set error for optional data
    }
  }, [API_BASE]);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    await Promise.all([fetchGlobalMetrics(), fetchDomainMetrics(), fetchThresholds()]);
    setLoading(false);
  }, [fetchGlobalMetrics, fetchDomainMetrics, fetchThresholds]);

  const autoTune = useCallback(async () => {
    const response = await fetch(`${API_BASE}/predictions/tune`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.message || 'Failed to auto-tune');
    }
    const data = await response.json();
    setThresholds(data);
    return data;
  }, [API_BASE]);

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
