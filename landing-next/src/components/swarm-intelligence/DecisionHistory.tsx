/**
 * DecisionHistory Component
 *
 * Displays history of routing decisions with filters
 */

'use client';

import React, { useState } from 'react';
import type { AgentPerformanceMetrics } from '@/types/swarmIntelligence';

interface DecisionHistoryProps {
  agentMetrics: AgentPerformanceMetrics[];
  loading: boolean;
}

export function DecisionHistory({ agentMetrics, loading }: DecisionHistoryProps) {
  const [filter, setFilter] = useState<'all' | 'high' | 'low'>('all');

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

  const filteredMetrics = agentMetrics.filter((metric) => {
    if (filter === 'high') return metric.success_rate >= 0.8;
    if (filter === 'low') return metric.success_rate < 0.8;
    return true;
  });

  return (
    <div className="p-6 bg-white rounded-lg shadow">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold">Agent Performance History</h3>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as 'all' | 'high' | 'low')}
          className="px-3 py-1 border rounded-lg text-sm"
        >
          <option value="all">All Agents</option>
          <option value="high">High Success Rate</option>
          <option value="low">Low Success Rate</option>
        </select>
      </div>

      <div className="space-y-2">
        {filteredMetrics.length === 0 ? (
          <p className="text-gray-500 text-sm">No agents match the filter</p>
        ) : (
          filteredMetrics.map((metric) => (
            <div
              key={metric.agent_id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
            >
              <div>
                <p className="font-medium text-sm">{metric.agent_id}</p>
                <p className="text-xs text-gray-500">
                  {metric.total_tasks} tasks · {metric.avg_execution_time_ms.toFixed(0)}ms avg
                </p>
              </div>
              <div className="text-right">
                <p
                  className={`text-sm font-medium ${
                    metric.success_rate >= 0.8 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {(metric.success_rate * 100).toFixed(1)}%
                </p>
                <p className="text-xs text-gray-500">success rate</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
