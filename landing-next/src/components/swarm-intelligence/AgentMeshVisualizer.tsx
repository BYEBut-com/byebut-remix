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

interface AgentMeshVisualizerProps {
  meshStatus: NexusMeshReport | null;
  loading: boolean;
}

export function AgentMeshVisualizer({ meshStatus, loading }: AgentMeshVisualizerProps) {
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

  if (!meshStatus) {
    return (
      <div className="p-6 bg-white rounded-lg shadow">
        <p className="text-gray-500">No mesh data available</p>
      </div>
    );
  }

  const healthyNodes = meshStatus.active_nodes.filter(
    node => node.status === 'Healthy' || node.status === 'Busy'
  );
  const degradedNodes = meshStatus.active_nodes.filter(node => node.status === 'Degraded');
  const offlineNodes = meshStatus.active_nodes.filter(node => node.status === 'Offline');

  return (
    <div className="p-6 bg-white rounded-lg shadow">
      <h3 className="text-lg font-semibold mb-4">Agent Mesh Network</h3>

      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="p-4 bg-green-50 rounded-lg">
          <p className="text-sm text-gray-600">Healthy</p>
          <p className="text-2xl font-bold text-green-600">{healthyNodes.length}</p>
        </div>
        <div className="p-4 bg-yellow-50 rounded-lg">
          <p className="text-sm text-gray-600">Degraded</p>
          <p className="text-2xl font-bold text-yellow-600">{degradedNodes.length}</p>
        </div>
        <div className="p-4 bg-red-50 rounded-lg">
          <p className="text-sm text-gray-600">Offline</p>
          <p className="text-2xl font-bold text-red-600">{offlineNodes.length}</p>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-medium text-gray-700">Active Nodes</h4>
        {meshStatus.active_nodes.map(node => (
          <div
            key={node.agent_id}
            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
          >
            <div className="flex items-center space-x-3">
              <div
                className={`w-3 h-3 rounded-full ${
                  node.status === 'Healthy'
                    ? 'bg-green-500'
                    : node.status === 'Degraded'
                    ? 'bg-yellow-500'
                    : 'bg-red-500'
                }`}
              />
              <div>
                <p className="font-medium text-sm">{node.name}</p>
                <p className="text-xs text-gray-500">{node.agent_id}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium">{node.current_load_pct.toFixed(1)}% load</p>
              <p className="text-xs text-gray-500">{node.avg_latency_ms}ms latency</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 pt-4 border-t">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Engine Version:</span>
          <span className="font-medium">{meshStatus.engine_version}</span>
        </div>
        <div className="flex justify-between text-sm mt-2">
          <span className="text-gray-600">Total Agents:</span>
          <span className="font-medium">{meshStatus.total_agents}</span>
        </div>
        <div className="flex justify-between text-sm mt-2">
          <span className="text-gray-600">Rebalance Recommended:</span>
          <span
            className={`font-medium ${
              meshStatus.load_summary.is_rebalance_recommended
                ? 'text-red-600'
                : 'text-green-600'
            }`}
          >
            {meshStatus.load_summary.is_rebalance_recommended ? 'Yes' : 'No'}
          </span>
        </div>
      </div>
    </div>
  );
}
