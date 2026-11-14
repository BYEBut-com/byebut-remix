/**
 * useSwarmIntelligence Hook
 *
 * Hook for fetching and managing Swarm Intelligence data from the backend
 */

import { useState, useEffect, useCallback } from 'react';
import type {
  NexusMeshReport,
  AutoRouterStatus,
  AutoRouterMetrics,
  CoordinatorStats,
  AgentPerformanceMetrics,
  ExecutionFeedback,
} from '../../../server/types/swarmIntelligence';

export function useSwarmIntelligence() {
  const [meshStatus, setMeshStatus] = useState<NexusMeshReport | null>(null);
  const [routerStatus, setRouterStatus] = useState<AutoRouterStatus | null>(null);
  const [routerMetrics, setRouterMetrics] = useState<AutoRouterMetrics | null>(null);
  const [coordinatorStats, setCoordinatorStats] = useState<CoordinatorStats | null>(null);
  const [agentMetrics, setAgentMetrics] = useState<AgentPerformanceMetrics[]>([]);
  const [recentFeedback, setRecentFeedback] = useState<ExecutionFeedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMeshStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/autorouter/decisions');
      if (!response.ok) throw new Error('Failed to fetch mesh status');
      const data = await response.json();
      setMeshStatus(data.decisions);
    } catch (err) {
      console.error('Error fetching mesh status:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, []);

  const fetchRouterStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/autorouter/status');
      if (!response.ok) throw new Error('Failed to fetch router status');
      const data = await response.json();
      setRouterStatus(data.status);
    } catch (err) {
      console.error('Error fetching router status:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, []);

  const fetchRouterMetrics = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/autorouter/metrics');
      if (!response.ok) throw new Error('Failed to fetch router metrics');
      const data = await response.json();
      setRouterMetrics(data.metrics);
    } catch (err) {
      console.error('Error fetching router metrics:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, []);

  const fetchCoordinatorStats = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/ai/coordinator/status');
      if (!response.ok) throw new Error('Failed to fetch coordinator stats');
      const data = await response.json();
      setCoordinatorStats(data.stats);
    } catch (err) {
      console.error('Error fetching coordinator stats:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, []);

  const fetchAgentMetrics = useCallback(async () => {
    try {
      // For now, extract from mesh status
      if (meshStatus) {
        const metrics = meshStatus.active_nodes.map((node) => ({
          agent_id: node.agent_id,
          total_tasks: 0,
          successful_tasks: 0,
          failed_tasks: 0,
          avg_execution_time_ms: node.avg_latency_ms,
          success_rate: 1.0,
          last_updated_ms: node.last_heartbeat_epoch_ms,
        }));
        setAgentMetrics(metrics);
      }
    } catch (err) {
      console.error('Error fetching agent metrics:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [meshStatus]);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      await Promise.all([
        fetchMeshStatus(),
        fetchRouterStatus(),
        fetchRouterMetrics(),
        fetchCoordinatorStats(),
      ]);

      await fetchAgentMetrics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [
    fetchMeshStatus,
    fetchRouterStatus,
    fetchRouterMetrics,
    fetchCoordinatorStats,
    fetchAgentMetrics,
  ]);

  useEffect(() => {
    fetchAllData();

    // Refresh every 30 seconds
    const interval = setInterval(fetchAllData, 30000);

    return () => clearInterval(interval);
  }, [fetchAllData]);

  const recordFeedback = useCallback(
    async (feedback: ExecutionFeedback) => {
      try {
        const response = await fetch('/api/v1/autorouter/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(feedback),
        });

        if (!response.ok) throw new Error('Failed to record feedback');

        // Refresh data after recording feedback
        await fetchAllData();
        return true;
      } catch (err) {
        console.error('Error recording feedback:', err);
        return false;
      }
    },
    [fetchAllData]
  );

  const applyLearning = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/autorouter/learning', {
        method: 'POST',
      });

      if (!response.ok) throw new Error('Failed to apply learning');

      const data = await response.json();
      await fetchAllData();
      return data.adjustments;
    } catch (err) {
      console.error('Error applying learning:', err);
      return {};
    }
  }, [fetchAllData]);

  return {
    meshStatus,
    routerStatus,
    routerMetrics,
    coordinatorStats,
    agentMetrics,
    recentFeedback,
    loading,
    error,
    refresh: fetchAllData,
    recordFeedback,
    applyLearning,
  };
}
