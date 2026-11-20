/**
 * Swarm Intelligence Dashboard Page
 *
 * Main dashboard for AI Sovereign Orchestrator with real-time monitoring
 */

'use client';

import React from 'react';
import { useSwarmIntelligence } from '@/hooks/useSwarmIntelligence';
import { AgentMeshVisualizer } from '@/components/swarm-intelligence/AgentMeshVisualizer';
import { DecisionHistory } from '@/components/swarm-intelligence/DecisionHistory';
import { ApprovalQueuePanel } from '@/components/swarm-intelligence/ApprovalQueuePanel';
import { SwarmMetricsOverview } from '@/components/swarm-intelligence/SwarmMetricsOverview';
import { RecentAgentRuns } from '@/components/swarm-intelligence/RecentAgentRuns';
import { SmokeStatusCard } from '@/components/swarm-intelligence/SmokeStatusCard';
import { SwarmArchitectureDiagram } from '@/components/swarm-intelligence/SwarmArchitectureDiagram';

export default function SwarmIntelligenceDashboard() {
  const { meshStatus, routerStatus, agentMetrics, loading, error, refresh } =
    useSwarmIntelligence();

  return (
    <div className="min-h-screen bg-[#0B0F19]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-100">Orquestador de agentes</h1>
          <p className="mt-2 text-slate-400">Actividad, resultados y predicciones del enjambre</p>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800">No se pudieron actualizar todos los datos: {error}</p>
          </div>
        )}

        {/* Action Bar */}
        <div className="mb-6 flex space-x-4">
          <button
            onClick={refresh}
            disabled={loading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
          <p className="self-center text-sm text-slate-400">
            El predictor aprende cuando recibe el resultado de una ejecución.
          </p>
        </div>

        {/* Overview Cards */}
        {routerStatus && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div className="p-4 bg-[#151B2E] rounded-lg shadow">
              <p className="text-sm text-slate-400">Conexión con Nexus</p>
              <p
                className={`text-lg font-semibold ${
                  routerStatus.status === 'healthy'
                    ? 'text-green-600'
                    : routerStatus.status === 'degraded'
                      ? 'text-yellow-600'
                      : 'text-red-600'
                }`}
              >
                {routerStatus.status === 'healthy'
                  ? 'Operativa'
                  : routerStatus.status === 'degraded'
                    ? 'Degradada'
                    : 'Sin conexión'}
              </p>
            </div>
            <div className="p-4 bg-[#151B2E] rounded-lg shadow">
              <p className="text-sm text-slate-400">Nodos informados por Nexus</p>
              <p className="text-lg font-semibold">{routerStatus.total_agents}</p>
            </div>
            <div className="p-4 bg-[#151B2E] rounded-lg shadow">
              <p className="text-sm text-slate-400">Tiempo activo de la API</p>
              <p className="text-lg font-semibold">
                {Math.floor(routerStatus.uptime_ms / 1000 / 60)} min
              </p>
            </div>
          </div>
        )}

        <SwarmMetricsOverview agentMetrics={agentMetrics} loading={loading} />
        <div className="mb-6">
          <SmokeStatusCard />
        </div>
        <SwarmArchitectureDiagram />
        <RecentAgentRuns />

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Agent Mesh Visualizer */}
          <div>
            <AgentMeshVisualizer meshStatus={meshStatus} loading={loading} />
          </div>

          {/* Decision History */}
          <div>
            <DecisionHistory agentMetrics={agentMetrics} loading={loading} />
          </div>

          {/* Approval Queue Panel */}
          <div>
            <ApprovalQueuePanel />
          </div>
        </div>
      </div>
    </div>
  );
}
