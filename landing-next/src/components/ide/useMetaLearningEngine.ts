/**
 * MetaLearningEngine Hook
 *
 * Integrates with Rust subagents for meta-learning capabilities,
 * allowing the IDE to learn from its own predictions and improve over time.
 *
 * Persistencia: métricas/insights en memoria del componente (no hay
 * localStorage) + cada recordFeedback se sincroniza best-effort a la
 * battery canónica vía learningBatterySync.ts (POST
 * /api/v1/system/battery/record → :8087 /api/v1/battery/record →
 * self_generated/ide_learning.jsonl). Si el usuario no es admin o el
 * sidecar está caído, el evento queda solo en el subagent :8084.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';
import { syncLearningEventToBattery } from './learningBatterySync';

export interface LearningMetric {
  id: string;
  timestamp: number;
  domain: string;
  accuracy: number;
  confidence: number;
  predictionCount: number;
  lastUpdate: number;
}

export interface LearningInsight {
  type: 'improvement' | 'degradation' | 'stable' | 'anomaly';
  message: string;
  confidence: number;
  suggestedAction?: string;
}

export interface MetaLearningState {
  metrics: LearningMetric[];
  insights: LearningInsight[];
  isLearning: boolean;
  lastSync: number | null;
}

interface UseMetaLearningEngineOptions {
  enabled?: boolean;
  syncIntervalMs?: number;
  onInsight?: (insight: LearningInsight) => void;
}

export function useMetaLearningEngine(
  context: {
    currentFile?: string;
    currentLanguage?: string;
    recentActions?: string[];
  } = {},
  options: UseMetaLearningEngineOptions = {}
) {
  const {
    enabled = true,
    syncIntervalMs = 30000, // 30 seconds
    onInsight,
  } = options;

  const [state, setState] = useState<MetaLearningState>({
    metrics: [],
    insights: [],
    isLearning: false,
    lastSync: null,
  });

  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const errorCountRef = useRef(0);

  // Fetch learning metrics from Rust subagent
  const fetchLearningMetrics = useCallback(async (): Promise<LearningMetric[]> => {
    if (!isFeatureEnabled('META_LEARNING_INTEGRATION')) {
      return [];
    }
    if (!(await hasAuthSession())) {
      return [];
    }

    try {
      const response = await authenticatedFetch('/api/v1/subagents/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description: 'Fetch meta-learning metrics',
          parameters: {
            context,
          },
          required_capability: 'meta_learning',
        }),
      });

      if (!response.ok) {
        // Reset error count on successful response (even if 404/500)
        errorCountRef.current = 0;
        return [];
      }

      const result = await response.json();
      errorCountRef.current = 0; // Reset on success
      return result.success && result.result?.metrics ? result.result.metrics : [];
    } catch (error) {
      errorCountRef.current += 1;
      // Only log error every 5 attempts to reduce console spam
      if (errorCountRef.current % 5 === 1) {
        console.error('Meta-learning metrics error:', error);
      }
      return [];
    }
  }, [context]);

  // Generate insights from metrics
  const generateInsights = useCallback((metrics: LearningMetric[]): LearningInsight[] => {
    const insights: LearningInsight[] = [];

    if (metrics.length < 2) {
      return insights;
    }

    // Sort by timestamp
    const sorted = [...metrics].sort((a, b) => a.timestamp - b.timestamp);

    // Analyze trends per domain
    const domainMap = new Map<string, LearningMetric[]>();
    sorted.forEach((metric) => {
      const existing = domainMap.get(metric.domain) || [];
      existing.push(metric);
      domainMap.set(metric.domain, existing);
    });

    // Check for improvements or degradations
    domainMap.forEach((domainMetrics, domain) => {
      if (domainMetrics.length < 2) return;

      const latest = domainMetrics[domainMetrics.length - 1];
      const previous = domainMetrics[domainMetrics.length - 2];

      const accuracyChange = latest.accuracy - previous.accuracy;
      const confidenceChange = latest.confidence - previous.confidence;

      if (accuracyChange > 0.1 && confidenceChange > 0.05) {
        insights.push({
          type: 'improvement',
          message: `Accuracy mejoró en ${domain}: ${(accuracyChange * 100).toFixed(1)}%`,
          confidence: 0.8,
          suggestedAction: 'Continuar con el enfoque actual',
        });
      } else if (accuracyChange < -0.1) {
        insights.push({
          type: 'degradation',
          message: `Accuracy degradó en ${domain}: ${(Math.abs(accuracyChange) * 100).toFixed(1)}%`,
          confidence: 0.7,
          suggestedAction: 'Revisar los datos de entrenamiento o el modelo',
        });
      } else if (confidenceChange < -0.05) {
        insights.push({
          type: 'anomaly',
          message: `Confianza bajó significativamente en ${domain}`,
          confidence: 0.6,
          suggestedAction: 'Investigar causas de incertidumbre',
        });
      }
    });

    // Check for anomalies
    sorted.forEach((metric) => {
      if (metric.accuracy < 0.5 && metric.confidence > 0.8) {
        insights.push({
          type: 'anomaly',
          message: `Overconfidence detectado en ${metric.domain}: alta confianza con baja accuracy`,
          confidence: 0.9,
          suggestedAction: 'Ajustar calibración del modelo',
        });
      }
    });

    return insights;
  }, []);

  // Sync learning state
  const syncLearningState = useCallback(async () => {
    if (!enabled) return;

    setState((prev) => ({ ...prev, isLearning: true }));

    try {
      const metrics = await fetchLearningMetrics();
      const insights = generateInsights(metrics);

      setState({
        metrics,
        insights,
        isLearning: false,
        lastSync: Date.now(),
      });

      // Notify callback of new insights
      insights.forEach((insight) => {
        onInsight?.(insight);
      });
    } catch (error) {
      console.error('Meta-learning sync error:', error);
      setState((prev) => ({ ...prev, isLearning: false }));
    }
  }, [enabled, onInsight]);

  // Setup periodic sync
  useEffect(() => {
    if (!enabled) return;

    // Initial sync
    syncLearningState();

    // Periodic sync
    syncTimeoutRef.current = setInterval(() => {
      syncLearningState();
    }, syncIntervalMs);

    return () => {
      if (syncTimeoutRef.current) {
        clearInterval(syncTimeoutRef.current);
      }
    };
  }, [enabled, syncIntervalMs, syncLearningState]);

  // Trigger manual sync
  const triggerSync = useCallback(() => {
    syncLearningState();
  }, [syncLearningState]);

  // Record prediction feedback
  const recordFeedback = useCallback(
    async (domain: string, prediction: any, actual: any, accuracy: number) => {
      if (!isFeatureEnabled('META_LEARNING_INTEGRATION')) {
        return;
      }
      if (!(await hasAuthSession())) {
        return;
      }

      try {
        await authenticatedFetch('/api/v1/subagents/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            description: 'Record prediction feedback for meta-learning',
            parameters: {
              domain,
              prediction,
              actual,
              accuracy,
              context,
            },
            required_capability: 'meta_learning',
          }),
        });

        // Sync best-effort a la battery canónica — aprendizaje durable
        // fuera del proceso del IDE (ver docblock del hook).
        void syncLearningEventToBattery({
          hook: 'useMetaLearningEngine',
          event: 'prediction_feedback',
          query: `Meta-learning feedback en dominio ${domain}: accuracy=${accuracy}`,
          output: {
            domain,
            accuracy,
            has_prediction: prediction != null,
            has_actual: actual != null,
          },
          confidence: typeof accuracy === 'number' ? Math.min(1, Math.max(0, accuracy)) : 0.5,
          metadata: {
            context_file: context.currentFile,
            context_language: context.currentLanguage,
          },
        });
      } catch (error) {
        console.error('Feedback recording error:', error);
      }
    },
    [context]
  );

  return {
    state,
    triggerSync,
    recordFeedback,
    isEnabled: enabled && isFeatureEnabled('META_LEARNING_INTEGRATION'),
  };
}
