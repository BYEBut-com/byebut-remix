/**
 * useSwarmIntelligence Hook
 *
 * Hook for fetching and managing Swarm Intelligence data from the backend
 */

import { useState, useEffect, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';
import type {
  NexusMeshReport,
  AutoRouterStatus,
  AgentPerformanceMetrics,
  ExecutionFeedback,
} from '../../../server/types/swarmIntelligence';
import { mapAgentCapacity } from './swarmCapacity';

export function useSwarmIntelligence() {
  const [meshStatus, setMeshStatus] = useState<NexusMeshReport | null>(null);
  const [routerStatus, setRouterStatus] = useState<AutoRouterStatus | null>(null);
  const [agentMetrics, setAgentMetrics] = useState<AgentPerformanceMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMeshStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/autorouter/decisions');
      if (!response.ok) throw new Error('No se pudo consultar el estado de Nexus.');
      const data = await response.json();
      setMeshStatus(data.mesh_status ?? data.decisions);
    } catch (err) {
      console.error('Error fetching mesh status:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido al consultar Nexus.');
    }
  }, []);

  const fetchRouterStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/autorouter/status');
      if (!response.ok) throw new Error('No se pudo consultar la conexión con Nexus.');
      const data = await response.json();
      setRouterStatus(data.status);
    } catch (err) {
      console.error('Error fetching router status:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido al consultar la conexión.');
    }
  }, []);

  const fetchAgentMetrics = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/v1/autonomous-rust/capacity');
      if (!response.ok) throw new Error('No se pudo consultar la actividad de los agentes.');
      setAgentMetrics(mapAgentCapacity(await response.json()));
    } catch (err) {
      console.error('Error fetching agent metrics:', err);
      setError(err instanceof Error ? err.message : 'Error desconocido al consultar la actividad.');
    }
  }, []);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      await Promise.all([fetchMeshStatus(), fetchRouterStatus(), fetchAgentMetrics()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido al actualizar el panel.');
    } finally {
      setLoading(false);
    }
  }, [fetchMeshStatus, fetchRouterStatus, fetchAgentMetrics]);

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
    agentMetrics,
    loading,
    error,
    refresh: fetchAllData,
    recordFeedback,
    applyLearning,
  };
}
