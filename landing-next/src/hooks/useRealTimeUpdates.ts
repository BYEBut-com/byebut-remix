import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase-client';

interface UseRealTimeUpdatesProps {
  tenantId?: string;
  enabled?: boolean;
}

interface RealTimeUpdate {
  type: 'device_status' | 'screen_time' | 'swarm_decision' | 'connectivity' | 'alert';
  data: any;
  timestamp: string;
}

interface UseRealTimeUpdatesReturn {
  isConnected: boolean;
  lastUpdate: RealTimeUpdate | null;
  connectionError: string | null;
  connect: () => void;
  disconnect: () => void;
  sendCommand: (command: any) => void;
}

export function useRealTimeUpdates({
  tenantId,
  enabled = true,
}: UseRealTimeUpdatesProps = {}): UseRealTimeUpdatesReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<RealTimeUpdate | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;

  const connect = useCallback(() => {
    if (!tenantId || !enabled) return;

    // Clean up existing connection
    if (wsRef.current) {
      wsRef.current.close();
    }

    try {
      // WS unificado de Express (:8082, FamilyChatWebSocket): autentica con
      // JWT de Supabase como primer mensaje y recibe sendToUser del backend
      // (device_policy_update, swarm_decision, etc.). El path es ignorado
      // por el servidor; se mantiene /ws/updates por claridad semántica.
      const wsUrl =
        process.env.NEXT_PUBLIC_BACKEND_WS_URL ||
        process.env.NEXT_PUBLIC_WS_URL ||
        'ws://localhost:8082';
      const ws = new WebSocket(`${wsUrl}/ws/updates?tenantId=${tenantId}`);

      wsRef.current = ws;

      ws.onopen = () => {
        // Handshake de auth: el servidor exige { token } como primer mensaje.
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
        try {
          const raw = JSON.parse(event.data);

          // Control messages del handshake — no son updates de datos.
          if (raw.type === 'auth_ok') {
            setIsConnected(true);
            setConnectionError(null);
            reconnectAttemptsRef.current = 0;
            return;
          }
          if (raw.type === 'auth_error') {
            setConnectionError(raw.message || 'Error de autenticación WebSocket');
            return;
          }

          // Traducción de eventos del backend (sendToUser) al formato
          // RealTimeUpdate que consume la UI.
          let update: RealTimeUpdate;
          if (raw.type === 'device_policy_update' || raw.type === 'device_status_update') {
            update = {
              type: 'device_status',
              data: raw.data ?? raw.payload ?? raw,
              timestamp: raw.data?.timestamp ?? new Date().toISOString(),
            };
          } else if (raw.type === 'swarm_decision') {
            update = {
              type: 'swarm_decision',
              data: raw.data ?? raw.payload ?? raw,
              timestamp: raw.timestamp ?? new Date().toISOString(),
            };
          } else if (
            raw.type === 'screen_time' ||
            raw.type === 'swarm_decision' ||
            raw.type === 'connectivity' ||
            raw.type === 'alert'
          ) {
            update = raw as RealTimeUpdate;
          } else {
            // Cualquier otro evento tipado del backend se expone tal cual.
            update = {
              type: 'device_status',
              data: raw,
              timestamp: new Date().toISOString(),
            };
          }
          setLastUpdate(update);

          // Handle different update types
          switch (update.type) {
            case 'device_status':
              // Trigger device refresh if needed
              break;
            case 'screen_time':
              // Update screen time data
              break;
            case 'swarm_decision':
              // Handle swarm decision
              break;
            case 'connectivity':
              // Handle connectivity status
              break;
            case 'alert':
              // Handle alert
              break;
          }
        } catch (err) {
          console.error('Failed to parse WebSocket message:', err);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setConnectionError('Error de conexión WebSocket');
      };

      ws.onclose = () => {
        setIsConnected(false);

        // Attempt to reconnect with exponential backoff
        if (reconnectAttemptsRef.current < maxReconnectAttempts) {
          const backoffTime = Math.pow(2, reconnectAttemptsRef.current) * 1000;
          reconnectAttemptsRef.current++;

          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, backoffTime);
        } else {
          setConnectionError(
            'No se pudo establecer conexión WebSocket. Usando polling como fallback.'
          );
        }
      };
    } catch (err) {
      setConnectionError('Error al crear conexión WebSocket');
      console.error('WebSocket connection error:', err);
    }
  }, [tenantId, enabled]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setIsConnected(false);
  }, []);

  const sendCommand = useCallback((command: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(command));
    } else {
      console.warn('WebSocket not connected, cannot send command');
    }
  }, []);

  // Connect on mount and disconnect on unmount
  useEffect(() => {
    if (enabled && tenantId) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [enabled, tenantId, connect, disconnect]);

  return {
    isConnected,
    lastUpdate,
    connectionError,
    connect,
    disconnect,
    sendCommand,
  };
}
