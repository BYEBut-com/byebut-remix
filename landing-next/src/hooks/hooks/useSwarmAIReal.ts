/**
 * useSwarmAIReal - Hook para integración real con Swarm AI del Rust sidecar
 *
 * Conecta el frontend con el sistema Swarm AI del Rust sidecar vía WebSocket
 * Proporciona decisiones AI en tiempo real con sistema de aprobación humano
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import type { SwarmDecision, SwarmAutonomyLevel } from '../../types/swarm';

interface SwarmAIRealResult {
  // Datos de swarm
  decisions: SwarmDecision[];
  autonomyLevel: SwarmAutonomyLevel;
  aiInsights: AIInsight[];

  // Estado de conexión
  connected: boolean;
  connecting: boolean;
  error: string | null;

  // Estado de aprobación
  pendingApprovals: SwarmDecision[];

  // Acciones
  approveDecision: (decisionId: string) => Promise<boolean>;
  rejectDecision: (decisionId: string) => Promise<boolean>;
  requestDecision: (context: DecisionContext) => Promise<void>;
  setAutonomyLevel: (level: SwarmAutonomyLevel) => Promise<void>;
  refresh: () => Promise<void>;
}

interface AIInsight {
  id: string;
  type: 'prediction' | 'recommendation' | 'anomaly' | 'pattern';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  confidence: number;
  timestamp: string;
  actionable: boolean;
  suggestedActions?: string[];
}

interface DecisionContext {
  deviceId?: string;
  childId?: string;
  situation: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  availableOptions?: string[];
}

const RUST_SIDECAR_WS_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_WS_URL || 'ws://localhost:8080';
const SWARM_API_URL = process.env.NEXT_PUBLIC_SWARM_API_URL || 'http://localhost:8080/api/swarm';

export function useSwarmAIReal(tenantId?: string): SwarmAIRealResult {
  const [decisions, setDecisions] = useState<SwarmDecision[]>([]);
  const [autonomyLevel, setAutonomyLevelState] = useState<SwarmAutonomyLevel>('manual');
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const mountedRef = useRef(true);

  // Conectar a WebSocket del Rust sidecar
  const connectWebSocket = useCallback(() => {
    if (connecting || connected) return;

    setConnecting(true);
    setError(null);

    try {
      const ws = new WebSocket(`${RUST_SIDECAR_WS_URL}/swarm/stream`);

      ws.onopen = () => {
        if (!mountedRef.current) return;
        console.log('[SwarmAI] WebSocket connected');
        setConnected(true);
        setConnecting(false);

        // Solicitar estado inicial
        ws.send(
          JSON.stringify({
            type: 'get_state',
            tenant_id: tenantId,
          })
        );
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;

        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case 'decision':
              handleNewDecision(message.data);
              break;
            case 'insight':
              handleNewInsight(message.data);
              break;
            case 'autonomy_level':
              setAutonomyLevelState(message.data.level);
              break;
            case 'state':
              setDecisions(message.data.decisions || []);
              setAutonomyLevelState(message.data.autonomy_level || 'manual');
              break;
            case 'error':
              setError(message.data.message);
              break;
          }
        } catch (err) {
          console.error('[SwarmAI] Error parsing message:', err);
        }
      };

      ws.onerror = (event) => {
        if (!mountedRef.current) return;
        console.error('[SwarmAI] WebSocket error:', event);
        setError('Error de conexión con Swarm AI');
        setConnected(false);
        setConnecting(false);
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        console.log('[SwarmAI] WebSocket disconnected');
        setConnected(false);
        setConnecting(false);

        // Reconnect after 5 seconds
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        reconnectTimeoutRef.current = setTimeout(() => {
          if (mountedRef.current) {
            connectWebSocket();
          }
        }, 5000);
      };

      wsRef.current = ws;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al conectar WebSocket');
      setConnecting(false);
    }
  }, [connecting, connected, tenantId]);

  // Manejar nueva decisión del swarm
  const handleNewDecision = useCallback((decision: SwarmDecision) => {
    setDecisions((prev) => {
      const exists = prev.find((d) => d.id === decision.id);
      if (exists) {
        return prev.map((d) => (d.id === decision.id ? decision : d));
      }
      return [decision, ...prev];
    });
  }, []);

  // Manejar nuevo insight del swarm
  const handleNewInsight = useCallback((insight: AIInsight) => {
    setAiInsights((prev) => {
      const exists = prev.find((i) => i.id === insight.id);
      if (exists) {
        return prev.map((i) => (i.id === insight.id ? insight : i));
      }
      return [insight, ...prev];
    });
  }, []);

  // Aprobar decisión
  const approveDecision = useCallback(
    async (decisionId: string): Promise<boolean> => {
      try {
        const response = await fetch(`${SWARM_API_URL}/decisions/${decisionId}/approve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tenant_id: tenantId }),
        });

        if (response.ok) {
          setDecisions((prev) =>
            prev.map((d) =>
              d.id === decisionId
                ? { ...d, approved: true, was_executed: true, pending_approval: false }
                : d
            )
          );
          return true;
        }
        return false;
      } catch (err) {
        console.error('[SwarmAI] Error approving decision:', err);
        return false;
      }
    },
    [tenantId]
  );

  // Rechazar decisión
  const rejectDecision = useCallback(
    async (decisionId: string): Promise<boolean> => {
      try {
        const response = await fetch(`${SWARM_API_URL}/decisions/${decisionId}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tenant_id: tenantId }),
        });

        if (response.ok) {
          setDecisions((prev) =>
            prev.map((d) =>
              d.id === decisionId
                ? { ...d, approved: false, was_executed: false, pending_approval: false }
                : d
            )
          );
          return true;
        }
        return false;
      } catch (err) {
        console.error('[SwarmAI] Error rejecting decision:', err);
        return false;
      }
    },
    [tenantId]
  );

  // Solicitar nueva decisión al swarm
  const requestDecision = useCallback(
    async (context: DecisionContext): Promise<void> => {
      try {
        const response = await fetch(`${SWARM_API_URL}/decisions/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenant_id: tenantId,
            context,
          }),
        });

        if (!response.ok) {
          throw new Error('Error al solicitar decisión');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al solicitar decisión');
      }
    },
    [tenantId]
  );

  // Cambiar nivel de autonomía
  const setAutonomyLevel = useCallback(
    async (level: SwarmAutonomyLevel): Promise<void> => {
      try {
        const response = await fetch(`${SWARM_API_URL}/autonomy`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenant_id: tenantId,
            level,
          }),
        });

        if (response.ok) {
          setAutonomyLevelState(level);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al cambiar autonomía');
      }
    },
    [tenantId]
  );

  // Refresh manual
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`${SWARM_API_URL}/state?tenant_id=${tenantId}`);
      if (response.ok) {
        const data = await response.json();
        setDecisions(data.decisions || []);
        setAutonomyLevelState(data.autonomy_level || 'manual');
        setAiInsights(data.insights || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al refrescar');
    }
  }, [tenantId]);

  // Conectar al montar
  useEffect(() => {
    mountedRef.current = true;
    connectWebSocket();

    return () => {
      mountedRef.current = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connectWebSocket]);

  // Pending approvals
  const pendingApprovals = decisions.filter((d) => d.pending_approval && !d.approved);

  return {
    decisions,
    autonomyLevel,
    aiInsights,
    connected,
    connecting,
    error,
    pendingApprovals,
    approveDecision,
    rejectDecision,
    requestDecision,
    setAutonomyLevel,
    refresh,
  };
}
