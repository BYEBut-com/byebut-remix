/**
 * Feedback Loop Implementation Hook
 *
 * Implements a feedback loop system that collects user feedback,
        learns from it, and improves predictions and suggestions over time.
 *
 * Persistencia: historial en localStorage (solo este browser) + sync
 * best-effort a la battery canónica vía learningBatterySync.ts
 * (POST /api/v1/system/battery/record → :8087). Si el usuario no es
 * admin o el sidecar está caído, queda solo local — degradación honesta.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';
import { syncLearningEventToBattery } from './learningBatterySync';

export interface FeedbackItem {
  id: string;
  timestamp: number;
  type:
    | 'suggestion_accepted'
    | 'suggestion_rejected'
    | 'prediction_correct'
    | 'prediction_incorrect'
    | 'helpful'
    | 'not_helpful';
  context: {
    feature: string;
    file?: string;
    code?: string;
    prediction?: any;
    actual?: any;
  };
  userComment?: string;
  severity?: 'positive' | 'negative' | 'neutral';
}

export interface FeedbackStats {
  total: number;
  accepted: number;
  rejected: number;
  accuracy: number;
  helpfulness: number;
  byFeature: Record<
    string,
    {
      total: number;
      accuracy: number;
      helpfulness: number;
    }
  >;
}

export function calculateFeedbackStats(history: FeedbackItem[]): FeedbackStats {
  const stats: FeedbackStats = {
    total: history.length,
    accepted: 0,
    rejected: 0,
    accuracy: 0,
    helpfulness: 0,
    byFeature: {},
  };
  const predictionCounts = { correct: 0, incorrect: 0 };
  const helpfulnessCounts = { helpful: 0, notHelpful: 0 };
  const predictionCountByFeature = new Map<string, number>();
  const helpfulnessCountByFeature = new Map<string, number>();

  history.forEach((item) => {
    const feature = item.context.feature;
    const featureStats = (stats.byFeature[feature] ??= {
      total: 0,
      accuracy: 0,
      helpfulness: 0,
    });
    featureStats.total++;

    if (item.type === 'suggestion_accepted') stats.accepted++;
    if (item.type === 'suggestion_rejected') stats.rejected++;

    if (item.type === 'prediction_correct') {
      predictionCounts.correct++;
      featureStats.accuracy++;
      predictionCountByFeature.set(feature, (predictionCountByFeature.get(feature) ?? 0) + 1);
    } else if (item.type === 'prediction_incorrect') {
      predictionCounts.incorrect++;
      predictionCountByFeature.set(feature, (predictionCountByFeature.get(feature) ?? 0) + 1);
    }

    if (item.type === 'helpful') {
      helpfulnessCounts.helpful++;
      featureStats.helpfulness++;
      helpfulnessCountByFeature.set(feature, (helpfulnessCountByFeature.get(feature) ?? 0) + 1);
    } else if (item.type === 'not_helpful') {
      helpfulnessCounts.notHelpful++;
      featureStats.helpfulness--;
      helpfulnessCountByFeature.set(feature, (helpfulnessCountByFeature.get(feature) ?? 0) + 1);
    }
  });

  const predictionTotal = predictionCounts.correct + predictionCounts.incorrect;
  const helpfulnessTotal = helpfulnessCounts.helpful + helpfulnessCounts.notHelpful;
  stats.accuracy = predictionTotal > 0 ? predictionCounts.correct / predictionTotal : 0;
  stats.helpfulness =
    helpfulnessTotal > 0
      ? (helpfulnessCounts.helpful - helpfulnessCounts.notHelpful) / helpfulnessTotal
      : 0;

  Object.entries(stats.byFeature).forEach(([feature, featureStats]) => {
    const featurePredictions = predictionCountByFeature.get(feature) ?? 0;
    const featureHelpfulnessVotes = helpfulnessCountByFeature.get(feature) ?? 0;

    featureStats.accuracy = featurePredictions > 0 ? featureStats.accuracy / featurePredictions : 0;
    featureStats.helpfulness =
      featureHelpfulnessVotes > 0 ? featureStats.helpfulness / featureHelpfulnessVotes : 0;
  });

  return stats;
}

interface UseFeedbackLoopOptions {
  enabled?: boolean;
  autoSubmit?: boolean;
  persistenceKey?: string;
  onFeedback?: (feedback: FeedbackItem) => void;
}

export function useFeedbackLoop(
  context: {
    currentFile?: string;
    currentFeature?: string;
  } = {},
  options: UseFeedbackLoopOptions = {}
) {
  const {
    enabled = true,
    autoSubmit = true,
    persistenceKey = 'feedback-loop-data',
    onFeedback,
  } = options;

  const [feedbackHistory, setFeedbackHistory] = useState<FeedbackItem[]>([]);
  const [stats, setStats] = useState<FeedbackStats>({
    total: 0,
    accepted: 0,
    rejected: 0,
    accuracy: 0,
    helpfulness: 0,
    byFeature: {},
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load feedback history from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const stored = localStorage.getItem(persistenceKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        setFeedbackHistory(parsed);
        calculateStats(parsed);
      }
    } catch (error) {
      console.error('Failed to load feedback history:', error);
    }
  }, [persistenceKey]);

  // Save feedback history to localStorage
  const saveFeedbackHistory = useCallback(
    (history: FeedbackItem[]) => {
      if (typeof window === 'undefined') return;

      try {
        localStorage.setItem(persistenceKey, JSON.stringify(history));
      } catch (error) {
        console.error('Failed to save feedback history:', error);
      }
    },
    [persistenceKey]
  );

  const calculateStats = useCallback((history: FeedbackItem[]) => {
    setStats(calculateFeedbackStats(history));
  }, []);

  // Submit feedback to Rust subagent
  const submitFeedback = useCallback(
    async (feedback: Omit<FeedbackItem, 'id' | 'timestamp'>): Promise<boolean> => {
      if (!isFeatureEnabled('FEEDBACK_LOOP')) {
        return false;
      }
      if (!(await hasAuthSession())) {
        return false;
      }

      setIsSubmitting(true);

      try {
        // Endpoint dedicado /feedback → rag_feedback.jsonl (:8084).
        // Antes pegaba a /execute con required_capability
        // 'feedback_collection' — capability inexistente en el registry
        // del autonomous sidecar → 404 silencioso y el feedback nunca
        // llegaba (auditoría 2026-12-20). El digest del swarm ahora
        // consume ese archivo.
        const POSITIVE = new Set(['helpful', 'prediction_correct', 'suggestion_accepted']);
        const NEGATIVE = new Set(['not_helpful', 'prediction_incorrect', 'suggestion_rejected']);
        const rating = POSITIVE.has(feedback.type) ? 5 : NEGATIVE.has(feedback.type) ? 1 : 3;
        const response = await authenticatedFetch('/api/v1/subagents/feedback', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            rating,
            agent: 'ide-feedback',
            domain: feedback.context?.feature ?? null,
            query: feedback.context?.file ?? feedback.context?.feature ?? null,
            note: [feedback.type, feedback.userComment].filter(Boolean).join(' — ') || null,
          }),
        });

        if (!response.ok) {
          throw new Error(`Feedback submission failed: ${response.statusText}`);
        }

        const result = await response.json();
        return result.success === true;
      } catch (error) {
        console.error('Feedback submission error:', error);
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    []
  );

  // Record feedback
  const recordFeedback = useCallback(
    (type: FeedbackItem['type'], context: FeedbackItem['context'], userComment?: string) => {
      if (!enabled) return;

      const feedback: FeedbackItem = {
        id: `feedback-${Date.now()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 9)}`,
        timestamp: Date.now(),
        type,
        context: {
          ...context,
          feature: context.feature || 'unknown',
        },
        userComment,
        severity:
          type.includes('accepted') || type.includes('correct') || type === 'helpful'
            ? 'positive'
            : type.includes('rejected') || type.includes('incorrect') || type === 'not_helpful'
              ? 'negative'
              : 'neutral',
      };

      // Add to local history (localStorage — solo este browser/dispositivo)
      const newHistory = [...feedbackHistory, feedback];
      setFeedbackHistory(newHistory);
      saveFeedbackHistory(newHistory);
      calculateStats(newHistory);

      // Sync best-effort a la battery canónica (POST /api/v1/system/battery/record
      // → :8087 /api/v1/battery/record → self_generated/ide_learning.jsonl).
      // Sin sesión admin el endpoint da 403 y el sync se saltea en silencio.
      void syncLearningEventToBattery({
        hook: 'useFeedbackLoop',
        event: 'feedback_recorded',
        query: `IDE feedback: ${feedback.type} en ${feedback.context.feature}`,
        output: {
          type: feedback.type,
          severity: feedback.severity,
          feature: feedback.context.feature,
          file: feedback.context.file,
          has_comment: Boolean(feedback.userComment),
        },
        confidence: 0.7,
        dedupKey: `feedback:${feedback.id}`,
        metadata: { timestamp: feedback.timestamp },
      });

      // Submit to subagent if auto-submit is enabled
      if (autoSubmit) {
        submitFeedback(feedback);
      }

      // Notify callback
      onFeedback?.(feedback);
    },
    [
      enabled,
      autoSubmit,
      feedbackHistory,
      saveFeedbackHistory,
      calculateStats,
      submitFeedback,
      onFeedback,
    ]
  );

  // Quick feedback helpers
  const acceptSuggestion = useCallback(
    (context: FeedbackItem['context'], comment?: string) => {
      recordFeedback('suggestion_accepted', context, comment);
    },
    [recordFeedback]
  );

  const rejectSuggestion = useCallback(
    (context: FeedbackItem['context'], comment?: string) => {
      recordFeedback('suggestion_rejected', context, comment);
    },
    [recordFeedback]
  );

  const markAsHelpful = useCallback(
    (context: FeedbackItem['context'], comment?: string) => {
      recordFeedback('helpful', context, comment);
    },
    [recordFeedback]
  );

  const markAsNotHelpful = useCallback(
    (context: FeedbackItem['context'], comment?: string) => {
      recordFeedback('not_helpful', context, comment);
    },
    [recordFeedback]
  );

  // Clear feedback history
  const clearHistory = useCallback(() => {
    setFeedbackHistory([]);
    setStats({
      total: 0,
      accepted: 0,
      rejected: 0,
      accuracy: 0,
      helpfulness: 0,
      byFeature: {},
    });
    saveFeedbackHistory([]);
  }, [saveFeedbackHistory]);

  // Get feedback for a specific feature
  const getFeatureFeedback = useCallback(
    (feature: string) => {
      return (
        stats.byFeature[feature] || {
          total: 0,
          accuracy: 0,
          helpfulness: 0,
        }
      );
    },
    [stats]
  );

  return {
    feedbackHistory,
    stats,
    isSubmitting,
    recordFeedback,
    acceptSuggestion,
    rejectSuggestion,
    markAsHelpful,
    markAsNotHelpful,
    clearHistory,
    getFeatureFeedback,
    isEnabled: enabled && isFeatureEnabled('FEEDBACK_LOOP'),
  };
}
