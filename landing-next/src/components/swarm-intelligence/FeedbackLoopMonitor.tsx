/**
 * FeedbackLoopMonitor Component
 *
 * Monitors feedback loop between agents with real-time metrics
 */

'use client';

import React from 'react';
import type { FeedbackLoopStats } from '@/types/swarmIntelligence';

interface FeedbackLoopMonitorProps {
  feedbackStats: FeedbackLoopStats | null;
  loading: boolean;
}

export function FeedbackLoopMonitor({ feedbackStats, loading }: FeedbackLoopMonitorProps) {
  if (loading) {
    return (
      <div className="p-6 bg-white rounded-lg shadow">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (!feedbackStats || feedbackStats.total_feedback === 0) {
    return (
      <div className="p-6 bg-white rounded-lg shadow">
        <h3 className="text-lg font-semibold mb-2">Resultados enviados al predictor</h3>
        <p className="text-gray-500">Todavía no hay resultados de feedback en este monitor.</p>
      </div>
    );
  }

  const successRate = (feedbackStats.successful_feedback / feedbackStats.total_feedback) * 100;
  const failedFeedback = Math.max(
    0,
    feedbackStats.total_feedback - feedbackStats.successful_feedback
  );

  return (
    <div className="p-6 bg-white rounded-lg shadow">
      <h3 className="text-lg font-semibold mb-4">Resultados enviados al predictor</h3>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="p-4 bg-blue-50 rounded-lg">
          <p className="text-sm text-gray-600">Resultados registrados</p>
          <p className="text-2xl font-bold text-blue-600">{feedbackStats.total_feedback}</p>
        </div>
        <div className="p-4 bg-green-50 rounded-lg">
          <p className="text-sm text-gray-600">Éxito informado</p>
          <p className="text-2xl font-bold text-green-600">{successRate.toFixed(1)}%</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-600">Éxitos</span>
            <span className="font-medium">{feedbackStats.successful_feedback}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div className="bg-green-500 h-2 rounded-full" style={{ width: `${successRate}%` }} />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-600">Fallos</span>
            <span className="font-medium">{failedFeedback}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-red-500 h-2 rounded-full"
              style={{ width: `${(failedFeedback / feedbackStats.total_feedback) * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
