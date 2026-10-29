/**
 * useInnovationPredictor - Hook de recomendaciones predictivas para Innovation Hub
 *
 * Este hook delega al predictor Rust (rust-prediction-sidecar) para:
 * - Analizar el contexto actual del código
 * - Recomendar qué motor de innovación usar
 * - Calcular confianza y prioridad
 * - Detectar patrones de uso del usuario
 * - Aprender de feedback loops
 *
 * Integration with: rust-prediction-sidecar (puerto 8087)
 * Endpoints:
 * - POST /api/v1/predictions/recommendations
 * - POST /api/v1/predictions/feedback
 * - GET /api/v1/predictions/metrics/domain/{domain}
 */

'use client';

import { useState, useCallback, useEffect } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import type { InnovationEngine } from '@/components/dashboard/InnovationHubPanel';

/**
 * Fetch anónimo para rutas públicas del predictor — no requiere sesión.
 * Usa la misma baseUrl que authenticatedFetch pero sin Authorization header.
 */
async function anonFetch(path: string, options: RequestInit = {}): Promise<Response> {
  return fetch(buildApiUrl(path), {
    ...options,
    credentials: 'include',
  });
}

export interface PredictionContext {
  codebase_path?: string;
  file_changes?: number;
  error_count?: number;
  performance_degraded?: boolean;
  security_issues?: number;
  test_coverage?: number;
  last_engine_run?: InnovationEngine;
  user_pattern?: string;
}

export interface InnovationRecommendation {
  engine: InnovationEngine;
  reason: string;
  confidence: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  estimated_impact: string;
  auto_execute: boolean;
  context?: PredictionContext;
}

export interface PredictorMetrics {
  domain: string;
  samples: number;
  avg_accuracy: number;
  avg_error: number;
  last_updated: string;
}

export function useInnovationPredictor() {
  const [recommendations, setRecommendations] = useState<InnovationRecommendation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<Record<string, PredictorMetrics>>({});
  const [userPatterns, setUserPatterns] = useState<Record<string, number>>({});

  /**
   * Obtener recomendaciones del predictor Rust
   */
  const fetchRecommendations = useCallback(
    async (context?: PredictionContext) => {
      setIsLoading(true);
      setError(null);

      try {
        const res = await anonFetch('/api/v1/predictions/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            context: context || {},
            domain: 'innovation_hub',
            user_patterns: userPatterns,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        setRecommendations(data.recommendations || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch recommendations');
        console.error('[InnovationPredictor] Error:', err);
      } finally {
        setIsLoading(false);
      }
    },
    [userPatterns]
  );

  /**
   * Enviar feedback al predictor (aprendizaje continuo)
   */
  const sendFeedback = useCallback(
    async (feedback: {
      engine: InnovationEngine;
      was_helpful: boolean;
      actual_impact?: number;
      context?: PredictionContext;
      comment?: string;
    }) => {
      try {
        const res = await authenticatedFetch('/api/v1/predictions/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            domain: 'innovation_hub',
            engine: feedback.engine,
            was_successful: feedback.was_helpful,
            actual_impact: feedback.actual_impact,
            context: feedback.context,
            comment: feedback.comment,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        // Update user patterns based on feedback
        setUserPatterns((prev) => ({
          ...prev,
          [feedback.engine]: (prev[feedback.engine] || 0) + (feedback.was_helpful ? 1 : -1),
        }));

        // Refetch recommendations after feedback
        await fetchRecommendations();
      } catch (err) {
        console.error('[InnovationPredictor] Feedback error:', err);
      }
    },
    [fetchRecommendations]
  );

  /**
   * Obtener métricas del predictor por dominio
   */
  const fetchMetrics = useCallback(async (domain: string = 'innovation_hub') => {
    try {
      const res = await anonFetch(`/api/v1/predictions/metrics/domain/${domain}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      setMetrics((prev) => ({
        ...prev,
        [domain]: data,
      }));
    } catch (err) {
      console.error('[InnovationPredictor] Metrics error:', err);
    }
  }, []);

  /**
   * Auto-análisis predictivo (se ejecuta en eventos clave)
   */
  const triggerAutoAnalysis = useCallback(
    async (event: {
      type: 'code_change' | 'error_detected' | 'performance_drop' | 'security_issue';
      context: PredictionContext;
    }) => {
      // Enrich context with event type
      const enrichedContext: PredictionContext = {
        ...event.context,
        user_pattern: event.type,
      };

      await fetchRecommendations(enrichedContext);
    },
    [fetchRecommendations]
  );

  /**
   * Cargar métricas iniciales
   */
  useEffect(() => {
    fetchMetrics('innovation_hub');
  }, [fetchMetrics]);

  return {
    recommendations,
    isLoading,
    error,
    metrics,
    userPatterns,
    fetchRecommendations,
    sendFeedback,
    fetchMetrics,
    triggerAutoAnalysis,
  };
}

/**
 * Hook auxiliar para análisis de contexto de código
 */
export function useCodeContextAnalysis() {
  const [context, setContext] = useState<PredictionContext>({});

  const analyzeCodebase = useCallback(async (path: string = '.') => {
    try {
      const res = await authenticatedFetch('/api/v1/predictions/code-analysis/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_path: path }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();

      setContext({
        codebase_path: path,
        file_changes: data.file_count || 0,
        error_count: data.error_count || 0,
        performance_degraded: data.performance_degraded || false,
        security_issues: data.security_issues || 0,
        test_coverage: data.test_coverage || 0,
      });

      return data;
    } catch (err) {
      console.error('[CodeContextAnalysis] Error:', err);
      return null;
    }
  }, []);

  return {
    context,
    analyzeCodebase,
    setContext,
  };
}
