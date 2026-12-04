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
  const [filter, setFilter] = useState<'all' | 'high' | 'low' | 'no_data'>('all');

  if (loading) {
    return (
      <div className="p-6 bg-zinc-900 rounded-lg shadow">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  const filteredMetrics = agentMetrics.filter((metric) => {
    if (filter === 'high') return metric.success_rate !== null && metric.success_rate >= 0.8;
    if (filter === 'low') return metric.success_rate !== null && metric.success_rate < 0.8;
    if (filter === 'no_data') return metric.success_rate === null;
    return true;
  });

  return (
    <div className="p-6 bg-zinc-900 rounded-lg shadow">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-lg font-semibold">Métricas observadas por agente</h3>
          <p className="mt-1 text-xs text-zinc-400">
            Bus de eventos del sidecar · acumuladas entre repositorios · actualización cada 30 s
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as 'all' | 'high' | 'low' | 'no_data')}
          className="px-3 py-1 border rounded-lg text-sm"
        >
          <option value="all">Todos los agentes</option>
          <option value="high">Éxito alto</option>
          <option value="low">Éxito bajo</option>
          <option value="no_data">Sin datos suficientes</option>
        </select>
      </div>

      <div className="space-y-2">
        {filteredMetrics.length === 0 ? (
          <p className="text-zinc-400 text-sm">Ningún agente coincide con este filtro</p>
        ) : (
          filteredMetrics.map((metric) => (
            <div
              key={metric.agent_id}
              className="flex items-center justify-between p-3 bg-zinc-950 rounded-lg"
            >
              <div>
                <p className="font-medium text-sm">{metric.agent_id}</p>
                <p className="text-xs text-zinc-400">
                  {metric.total_tasks} ejecuciones · {metric.successful_tasks} éxitos /{' '}
                  {metric.failed_tasks} fallidas
                  {metric.undecided_tasks ? ` / ${metric.undecided_tasks} sin resultado` : ''}
                  {' · '}
                  {metric.avg_execution_time_ms === null
                    ? 'latencia sin datos'
                    : `${metric.avg_execution_time_ms.toFixed(0)}ms promedio`}
                  {metric.p95_execution_time_ms !== null &&
                  metric.p95_execution_time_ms !== undefined
                    ? ` · p95 ${metric.p95_execution_time_ms.toFixed(0)}ms`
                    : ''}
                </p>
              </div>
              <div className="text-right">
                <p
                  className={`text-sm font-medium ${
                    metric.success_rate === null
                      ? 'text-zinc-400'
                      : metric.success_rate >= 0.8
                        ? 'text-green-600'
                        : 'text-red-600'
                  }`}
                >
                  {metric.success_rate === null
                    ? metric.metrics_status === 'awaiting_outcome'
                      ? 'Esperando resultado'
                      : 'Sin datos'
                    : `${(metric.success_rate * 100).toFixed(1)}%`}
                </p>
                <p className="text-xs text-zinc-400">
                  {metric.success_rate === null ? 'tasa no calculable' : 'tasa de éxito observada'}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
