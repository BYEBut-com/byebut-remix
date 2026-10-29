/**
 * Hook for interacting with Imperial Intelligence Engine
 *
 * This is the interface to the Imperial Intelligence System that:
 * - Scans codebase for vulnerabilities and opportunities
 * - Researches market and competitors
 * - Generates predictions with impact data
 * - Executes batch optimizations
 */

import { useState, useCallback } from 'react';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:3002';

export interface CodeScanResult {
  scan_id: string;
  timestamp: string;
  files_scanned: number;
  vulnerabilities_found: number;
  opportunities_found: number;
  tech_debt_score: number;
  security_score: number;
  performance_score: number;
  maintainability_score: number;
}

export interface OptimizationPrediction {
  id: string;
  timestamp: string;
  title: string;
  description: string;
  category: string;
  impact_score: number;
  risk_score: number;
  effort_score: number;
  priority_score: number;
  estimated_cost_usd: number;
  estimated_time_hours: number;
  roi_months: number;
  confidence_pct: number;
  source: string;
  implementation_steps: string[];
}

export interface PredictionBatch {
  batch_id: string;
  timestamp: string;
  predictions: OptimizationPrediction[];
  total_estimated_cost_usd: number;
  total_estimated_time_hours: number;
  average_confidence_pct: number;
}

export function useImperialIntelligence() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Scan codebase for vulnerabilities and opportunities
   */
  const scanCodebase = useCallback(async (forceRescan = false): Promise<CodeScanResult | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/agent/imperial-intelligence/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force_rescan: forceRescan }), // Use snake_case for Rust
      });

      if (!response.ok) {
        throw new Error(`Failed to scan codebase: ${response.statusText}`);
      }

      const data = await response.json();
      return data.scan_result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scan codebase');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Get recent vulnerabilities
   */
  const getRecentVulnerabilities = useCallback(async (limit = 10): Promise<any[] | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/agent/imperial-intelligence/vulnerabilities?limit=${limit}`
      );

      if (!response.ok) {
        throw new Error(`Failed to get vulnerabilities: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get vulnerabilities');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Get recent opportunities
   */
  const getRecentOpportunities = useCallback(async (limit = 10): Promise<any[] | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/agent/imperial-intelligence/opportunities?limit=${limit}`
      );

      if (!response.ok) {
        throw new Error(`Failed to get opportunities: ${response.statusText}`);
      }

      const data = await response.json();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get opportunities');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Research market niche
   */
  const researchNiche = useCallback(async (niche: string): Promise<any | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/agent/imperial-intelligence/market/research`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ niche }),
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to research niche: ${response.statusText}`);
      }

      const data = await response.json();
      return data.research_result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to research niche');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Analyze competitor
   */
  const analyzeCompetitor = useCallback(async (competitorName: string): Promise<any | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/agent/imperial-intelligence/market/competitor`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ competitor_name: competitorName }),
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to analyze competitor: ${response.statusText}`);
      }

      const data = await response.json();
      return data.analysis;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze competitor');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Generate predictions from code analysis
   */
  const generatePredictions = useCallback(
    async (source: 'code' | 'market', limit = 20): Promise<OptimizationPrediction[] | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/agent/imperial-intelligence/predictions/generate`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source, limit }),
          }
        );

        if (!response.ok) {
          throw new Error(`Failed to generate predictions: ${response.statusText}`);
        }

        const data = await response.json();
        return data.predictions;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate predictions');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Create batch of predictions for execution
   */
  const createBatch = useCallback(
    async (predictionIds: string[]): Promise<PredictionBatch | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/agent/imperial-intelligence/predictions/batch`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prediction_ids: predictionIds }),
          }
        );

        if (!response.ok) {
          throw new Error(`Failed to create batch: ${response.statusText}`);
        }

        const data = await response.json();
        return data.batch;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create batch');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Execute a single prediction
   */
  const executePrediction = useCallback(async (predictionId: string): Promise<any | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/agent/imperial-intelligence/predictions/execute`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prediction_id: predictionId }),
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to execute prediction: ${response.statusText}`);
      }

      const data = await response.json();
      return data.execution_result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute prediction');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Get predictions sorted by priority
   */
  const getPredictionsByPriority = useCallback(
    async (limit = 20): Promise<OptimizationPrediction[] | null> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `${API_BASE_URL}/api/agent/imperial-intelligence/predictions/priority?limit=${limit}`
        );

        if (!response.ok) {
          throw new Error(`Failed to get predictions: ${response.statusText}`);
        }

        const data = await response.json();
        return data;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to get predictions');
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return {
    isLoading,
    error,
    scanCodebase,
    getRecentVulnerabilities,
    getRecentOpportunities,
    researchNiche,
    analyzeCompetitor,
    generatePredictions,
    createBatch,
    executePrediction,
    getPredictionsByPriority,
    clearError: () => setError(null),
  };
}
