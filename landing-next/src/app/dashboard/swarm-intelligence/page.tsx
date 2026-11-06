/**
 * Swarm Intelligence Dashboard Page
 *
 * Main dashboard for AI Sovereign Orchestrator with real-time monitoring
 */

'use client';

import React from 'react';
import { useSwarmIntelligence } from '../../../hooks/useSwarmIntelligence';
import { AgentMeshVisualizer } from '../../../components/swarm-intelligence/AgentMeshVisualizer';
import { FeedbackLoopMonitor } from '../../../components/swarm-intelligence/FeedbackLoopMonitor';
import { DecisionHistory } from '../../../components/swarm-intelligence/DecisionHistory';
import { ApprovalQueuePanel } from '../../../components/swarm-intelligence/ApprovalQueuePanel';

export default function SwarmIntelligenceDashboard() {
  const {
    meshStatus,
    routerStatus,
    routerMetrics,
    coordinatorStats,
    agentMetrics,
    loading,
    error,
    refresh,
    recordFeedback,
    applyLearning,
  } = useSwarmIntelligence();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">
            AI Sovereign Orchestrator
          </h1>
          <p className="mt-2 text-gray-600">
            Multi-Agent Swarm Intelligence Dashboard
          </p>
        </div>

        {/* Error State */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Action Bar */}
        <div className="mb-6 flex space-x-4">
          <button
            onClick={refresh}
            disabled={loading}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            onClick={async () => {
              await applyLearning();
            }}
            disabled={loading}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            Apply Learning Loop
          </button>
        </div>

        {/* Overview Cards */}
        {routerStatus && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="p-4 bg-white rounded-lg shadow">
              <p className="text-sm text-gray-600">Router Status</p>
              <p
                className={`text-lg font-semibold ${
                  routerStatus.status === 'healthy'
                    ? 'text-green-600'
                    : routerStatus.status === 'degraded'
                    ? 'text-yellow-600'
                    : 'text-red-600'
                }`}
              >
                {routerStatus.status.toUpperCase()}
              </p>
            </div>
            <div className="p-4 bg-white rounded-lg shadow">
              <p className="text-sm text-gray-600">Total Agents</p>
              <p className="text-lg font-semibold">{routerStatus.total_agents}</p>
            </div>
            <div className="p-4 bg-white rounded-lg shadow">
              <p className="text-sm text-gray-600">Queued Tasks</p>
              <p className="text-lg font-semibold">{routerStatus.queued_tasks}</p>
            </div>
            <div className="p-4 bg-white rounded-lg shadow">
              <p className="text-sm text-gray-600">Uptime</p>
              <p className="text-lg font-semibold">
                {Math.floor(routerStatus.uptime_ms / 1000 / 60)}m
              </p>
            </div>
          </div>
        )}

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Agent Mesh Visualizer */}
          <div>
            <AgentMeshVisualizer meshStatus={meshStatus} loading={loading} />
          </div>

          {/* Feedback Loop Monitor */}
          <div>
            <FeedbackLoopMonitor
              feedbackStats={meshStatus?.feedback_stats || null}
              coordinatorStats={coordinatorStats}
              loading={loading}
            />
          </div>

          {/* Decision History */}
          <div>
            <DecisionHistory agentMetrics={agentMetrics} loading={loading} />
          </div>

          {/* Approval Queue Panel */}
          <div>
            <ApprovalQueuePanel
              pendingApprovals={coordinatorStats?.pending_approvals || 0}
              loading={loading}
            />
          </div>
        </div>

        {/* Metrics Section */}
        {routerMetrics && (
          <div className="mt-6 p-6 bg-white rounded-lg shadow">
            <h3 className="text-lg font-semibold mb-4">Routing Metrics</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-gray-600">Total Routed</p>
                <p className="text-xl font-semibold">{routerMetrics.total_routed}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Successful Routes</p>
                <p className="text-xl font-semibold text-green-600">
                  {routerMetrics.successful_routes}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Failed Routes</p>
                <p className="text-xl font-semibold text-red-600">
                  {routerMetrics.failed_routes}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Avg Latency</p>
                <p className="text-xl font-semibold">
                  {routerMetrics.avg_routing_latency_ms.toFixed(2)}ms
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Feedback Received</p>
                <p className="text-xl font-semibold">{routerMetrics.feedback_received}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Learning Adjustments</p>
                <p className="text-xl font-semibold">
                  {routerMetrics.learning_adjustments}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
