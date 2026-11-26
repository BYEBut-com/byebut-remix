/**
 * useSwarmAIReal - Hook para integración real con Swarm AI del Rust sidecar
 *
 * Conecta el frontend con el sistema Swarm AI del Rust sidecar vía WebSocket
 * Proporciona decisiones AI en tiempo real con sistema de aprobación humano
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase-client';
import { resolveApiWsBaseUrl } from '@/lib/wsUrl';
import type { SwarmDecision, SwarmAutonomyLevel } from '../types/swarm';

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

// REST: Express /api/v1/swarm (server/routes/swarm.ts) — tiene auth Bearer.
const SWARM_API_URL = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002'}/api/v1/swarm`;
// WS: WS unificado embebido en Express (mismo puerto que la API). Acepta
// cualquier path; el handshake exige { token } como primer mensaje
// (ver websocketServer.ts). En prod single-port se deriva de NEXT_PUBLIC_API_URL.
const SWARM_WS_URL = resolveApiWsBaseUrl();

async function swarmAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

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

  // Refresh manual (declarado antes de connectWebSocket para poder
  // llamarlo tras el handshake WS).
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`${SWARM_API_URL}/state?tenant_id=${tenantId}`, {
        headers: await swarmAuthHeaders(),
      });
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

  // Conectar al WS unificado de Express (:8082). El path /swarm/stream es
  // ignorado por el servidor (acepta cualquier upgrade); la autenticación
  // es el primer mensaje { token } y el backend pushea `swarm_decision`
  // vía sendToUser en approve/reject/dispatch.
  const connectWebSocket = useCallback(() => {
    if (connecting || connected) return;

    setConnecting(true);
    setError(null);

    try {
      const ws = new WebSocket(`${SWARM_WS_URL}/swarm/stream`);

      ws.onopen = () => {
        if (!mountedRef.current) return;
        supabase.auth
          .getSession()
          .then(({ data }) => {
            const token = data.session?.access_token;
            if (token && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ token }));
            } else if (ws.readyState === WebSocket.OPEN) {
              ws.close(1008, 'No session token');
            }
          })
          .catch(() => {
            if (ws.readyState === WebSocket.OPEN) ws.close(1008, 'Auth failed');
          });
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;

        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case 'auth_ok':
              setConnected(true);
              setConnecting(false);
              console.log('[SwarmAI] WebSocket authenticated');
              refresh();
              break;
            case 'auth_error':
              setError(message.message || 'Error de autenticación WS');
              setConnecting(false);
              break;
            case 'decision':
              handleNewDecision(message.data);
              break;
            case 'swarm_decision': {
              // Broadcast del backend: { decision } — puede ser una decisión
              // nueva/actualizada o un cambio de autonomy_level.
              const d = message.decision ?? message.data;
              if (
                d &&
                typeof d === 'object' &&
                'autonomy_level' in d &&
                !('decision_id' in d) &&
                !('id' in d)
              ) {
                setAutonomyLevelState((d as { autonomy_level: SwarmAutonomyLevel }).autonomy_level);
              } else if (d) {
                handleNewDecision(d as SwarmDecision);
              }
              break;
            }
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
  }, [connecting, connected, tenantId, refresh]);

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
          headers: await swarmAuthHeaders(),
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
          headers: await swarmAuthHeaders(),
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
          headers: await swarmAuthHeaders(),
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
          headers: await swarmAuthHeaders(),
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
