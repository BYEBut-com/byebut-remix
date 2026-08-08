import { useCallback, useEffect, useRef, useState } from 'react';
import { swarmApi } from '../../lib/lib/api';
// import type { SwarmAutonomyLevel, SwarmDecision } from '../../types/swarm'; // TODO: types/swarm missing

// Temporary types for missing module
type SwarmAutonomyLevel = 'manual' | 'assisted' | 'autonomous';
type SwarmDecision = {
  id: string;
  timestamp: string;
  autonomyLevel: SwarmAutonomyLevel;
  decision: string;
  confidence: number;
};

const POLL_INTERVAL_MS = 5000;

interface UseSwarmDecisionsResult {
  latestDecision: SwarmDecision | null;
  decisionHistory: SwarmDecision[];
  autonomyLevel: SwarmAutonomyLevel;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  loadHistory: (limit?: number, offset?: number) => Promise<void>;
  approveDecision: (decisionId: string) => Promise<boolean>;
  submitFeedback: (decisionId: string, rating: number) => Promise<boolean>;
  ingestDecisions: (decisions: SwarmDecision[]) => void;
}

export function useSwarmDecisions(tenantId?: string, options?: { disablePolling?: boolean }): UseSwarmDecisionsResult {
  const [decisions, setDecisions] = useState<SwarmDecision[]>([]);
  const [decisionHistory, setDecisionHistory] = useState<SwarmDecision[]>([]);
  const [autonomyLevel, setAutonomyLevel] = useState<SwarmAutonomyLevel>('manual');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const disablePolling = options?.disablePolling || false;

  const refresh = useCallback(async () => {
    if (!tenantId) {
      setDecisions([]);
      setLoading(false);
      setError(null);
      return;
    }

    try {
      const [decisionsRes, autonomyRes] = await Promise.all([
        swarmApi.getDecisions(tenantId),
        swarmApi.getAutonomy(tenantId),
      ]);

      if (!mountedRef.current) return;

      if (decisionsRes.error && decisionsRes.status >= 400) {
        // Detectar errores específicos del sidecar
        const errorMessage = decisionsRes.error.toLowerCase();
        if (errorMessage.includes('no disponible') || 
            errorMessage.includes('unavailable') ||
            errorMessage.includes('sidecar') ||
            errorMessage.includes('timeout')) {
          setError('Swarm no disponible - Sidecar no responde');
        } else {
          setError(decisionsRes.error);
        }
        setDecisions([]);
      } else {
        setError(null);
        const list = decisionsRes.data?.decisions;
        if (Array.isArray(list)) {
          setDecisions(list);
        }
      }

      if (autonomyRes.data?.level) {
        setAutonomyLevel(autonomyRes.data.level);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const errorMessage = err instanceof Error ? err.message : 'Error al cargar decisiones del Swarm';
      
      // Detectar errores específicos del sidecar
      if (errorMessage.toLowerCase().includes('no disponible') || 
          errorMessage.toLowerCase().includes('unavailable') ||
          errorMessage.toLowerCase().includes('sidecar') ||
          errorMessage.toLowerCase().includes('timeout') ||
          errorMessage.toLowerCase().includes('econnrefused')) {
        setError('Swarm no disponible - Sidecar no responde');
      } else {
        setError(errorMessage);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [tenantId]);

  const loadHistory = useCallback(async (limit: number = 50, offset: number = 0) => {
    if (!tenantId) {
      setDecisionHistory([]);
      return;
    }

    try {
      const historyRes = await swarmApi.getHistory(tenantId, limit, offset);
      if (!historyRes.error && historyRes.data) {
        setDecisionHistory(historyRes.data.decisions);
      }
    } catch (err) {
      console.error('Failed to load decision history:', err);
    }
  }, [tenantId]);

  useEffect(() => {
    mountedRef.current = true;
    setLoading(true);
    refresh();

    if (!tenantId || disablePolling) return () => { mountedRef.current = false; };

    const intervalId = window.setInterval(refresh, POLL_INTERVAL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(intervalId);
    };
  }, [tenantId, refresh, disablePolling]);

  const ingestDecisions = useCallback((incoming: SwarmDecision[]) => {
    if (incoming.length === 0) return;
    setDecisions(prev => {
      const byId = new Map(prev.map(d => [d.decision_id || d.id, d]));
      for (const d of incoming) {
        byId.set(d.decision_id || d.id, d);
      }
      return Array.from(byId.values()).sort((a, b) => (b.created_at_ms || b.timestamp) - (a.created_at_ms || a.timestamp));
    });
    setError(null);
    setLoading(false);
  }, []);

  const approveDecision = useCallback(async (decisionId: string) => {
    if (!tenantId) return false;
    const res = await swarmApi.approveDecision(decisionId, tenantId);
    if (res.error || res.status >= 400) return false;

    setDecisions(prev =>
      prev.map(d =>
        (d.decision_id || d.id) === decisionId
          ? { ...d, pending_approval: false, was_executed: true, approved: true }
          : d
      )
    );
    return true;
  }, [tenantId]);

  const submitFeedback = useCallback(async (decisionId: string, rating: number) => {
    if (!tenantId) return false;
    const res = await swarmApi.submitFeedback(decisionId, rating, tenantId);
    return !res.error && res.status < 400;
  }, [tenantId]);

  const latestDecision = decisions.length > 0 ? decisions[0] : null;

  return {
    latestDecision,
    decisionHistory,
    autonomyLevel,
    loading,
    error,
    refresh,
    loadHistory,
    approveDecision,
    submitFeedback,
    ingestDecisions,
  };
}
