/**
 * FeedbackLoopMonitor Component
 *
 * Monitors feedback loop between agents with real-time metrics
 */

'use client';

import React from 'react';
import type { FeedbackLoopStats, CoordinatorStats } from '@/types/swarmIntelligence';

interface FeedbackLoopMonitorProps {
  feedbackStats: FeedbackLoopStats | null;
  coordinatorStats: CoordinatorStats | null;
  loading: boolean;
}

export function FeedbackLoopMonitor({
  feedbackStats,
  coordinatorStats,
  loading,
}: FeedbackLoopMonitorProps) {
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

  if (!feedbackStats || !coordinatorStats) {
    return (
      <div className="p-6 bg-white rounded-lg shadow">
        <p className="text-gray-500">No feedback data available</p>
      </div>
    );
  }

  const successRate =
    feedbackStats.total_feedback > 0
      ? (feedbackStats.successful_feedback / feedbackStats.total_feedback) * 100
      : 0;

  return (
    <div className="p-6 bg-white rounded-lg shadow">
      <h3 className="text-lg font-semibold mb-4">Feedback Loop Monitor</h3>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="p-4 bg-blue-50 rounded-lg">
          <p className="text-sm text-gray-600">Total Feedback</p>
          <p className="text-2xl font-bold text-blue-600">{feedbackStats.total_feedback}</p>
        </div>
        <div className="p-4 bg-green-50 rounded-lg">
          <p className="text-sm text-gray-600">Success Rate</p>
          <p className="text-2xl font-bold text-green-600">{successRate.toFixed(1)}%</p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-600">Successful</span>
            <span className="font-medium">{feedbackStats.successful_feedback}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-green-500 h-2 rounded-full"
              style={{ width: `${successRate}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-gray-600">Failed</span>
            <span className="font-medium">
              {feedbackStats.total_feedback - feedbackStats.successful_feedback}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-red-500 h-2 rounded-full"
              style={{ width: `${100 - successRate}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 pt-4 border-t">
        <h4 className="text-sm font-medium text-gray-700 mb-3">Coordinator Stats</h4>
        <div className="grid grid-cols-2 gap-3">
          <div className="text-sm">
            <span className="text-gray-600">Queued Tasks:</span>
            <span className="ml-2 font-medium">{coordinatorStats.queued_tasks}</span>
          </div>
          <div className="text-sm">
            <span className="text-gray-600">Active Conflicts:</span>
            <span className="ml-2 font-medium">{coordinatorStats.active_conflicts}</span>
          </div>
          <div className="text-sm">
            <span className="text-gray-600">Pending Approvals:</span>
            <span className="ml-2 font-medium">{coordinatorStats.pending_approvals}</span>
          </div>
          <div className="text-sm">
            <span className="text-gray-600">Active Agents:</span>
            <span className="ml-2 font-medium">{coordinatorStats.active_agents}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
