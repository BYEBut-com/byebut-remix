/**
 * AgentMeshVisualizer Component
 *
 * Visualizes the agent mesh network with real-time status
 */

'use client';

import React from 'react';
import type { NexusMeshReport } from '@/types/swarmIntelligence';

interface AgentMeshVisualizerProps {
  meshStatus: NexusMeshReport | null;
  loading: boolean;
}

export function AgentMeshVisualizer({ meshStatus, loading }: AgentMeshVisualizerProps) {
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

  if (!meshStatus) {
    return (
      <div className="p-6 bg-zinc-900 rounded-lg shadow">
        <p className="text-zinc-400">No hay datos de la malla Nexus</p>
      </div>
    );
  }

  const healthyNodes = meshStatus.active_nodes.filter(
    (node) => node.status === 'Healthy' || node.status === 'Busy'
  );
  const degradedNodes = meshStatus.active_nodes.filter((node) => node.status === 'Degraded');
  const offlineNodes = meshStatus.active_nodes.filter((node) => node.status === 'Offline');

  return (
    <div className="p-6 bg-zinc-900 rounded-lg shadow">
      <h3 className="text-lg font-semibold mb-4">Malla de agentes Nexus</h3>

      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="p-4 bg-green-50 rounded-lg">
          <p className="text-sm text-zinc-400">Operativos u ocupados</p>
          <p className="text-2xl font-bold text-green-600">{healthyNodes.length}</p>
        </div>
        <div className="p-4 bg-yellow-50 rounded-lg">
          <p className="text-sm text-zinc-400">Degradados</p>
          <p className="text-2xl font-bold text-yellow-600">{degradedNodes.length}</p>
        </div>
        <div className="p-4 bg-red-50 rounded-lg">
          <p className="text-sm text-zinc-400">Sin conexión</p>
          <p className="text-2xl font-bold text-red-600">{offlineNodes.length}</p>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-medium text-gray-700">Nodos informados por Nexus</h4>
        {meshStatus.active_nodes.map((node) => (
          <div
            key={node.agent_id}
            className="flex items-center justify-between p-3 bg-zinc-950 rounded-lg"
          >
            <div className="flex items-center space-x-3">
              <div
                className={`w-3 h-3 rounded-full ${
                  node.status === 'Healthy' || node.status === 'Busy'
                    ? 'bg-green-500'
                    : node.status === 'Degraded'
                      ? 'bg-yellow-500'
                      : 'bg-red-500'
                }`}
              />
              <div>
                <p className="font-medium text-sm">{node.name}</p>
                <p className="text-xs text-zinc-400">{node.agent_id}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-zinc-400">{meshNodeStatus(node.status)}</p>
              <p className="text-sm font-medium">{node.current_load_pct.toFixed(1)}% de carga</p>
              <p className="text-xs text-zinc-400">{node.avg_latency_ms} ms de latencia del nodo</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 pt-4 border-t">
        <div className="flex justify-between text-sm">
          <span className="text-zinc-400">Versión del motor:</span>
          <span className="font-medium">{meshStatus.engine_version}</span>
        </div>
        <div className="flex justify-between text-sm mt-2">
          <span className="text-zinc-400">Total de nodos:</span>
          <span className="font-medium">{meshStatus.total_agents}</span>
        </div>
        <div className="flex justify-between text-sm mt-2">
          <span className="text-zinc-400">Rebalanceo recomendado:</span>
          <span
            className={`font-medium ${
              meshStatus.load_summary.is_rebalance_recommended ? 'text-red-600' : 'text-green-600'
            }`}
          >
            {meshStatus.load_summary.is_rebalance_recommended ? 'Sí' : 'No'}
          </span>
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-zinc-400">
        La latencia de Nexus describe al nodo; no equivale al tiempo de ejecución de una tarea. Ese
        tiempo se muestra arriba por agente.
      </p>
    </div>
  );
}

function meshNodeStatus(status: string): string {
  switch (status) {
    case 'Healthy':
      return 'Saludable';
    case 'Busy':
      return 'Ocupado';
    case 'Degraded':
      return 'Degradado';
    case 'Offline':
      return 'Desconectado';
    default:
      return 'Estado sin traducir';
  }
}
