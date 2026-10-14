'use client';
import { useEffect, useRef, useState, useCallback } from 'react';

export interface BiologicalUpdate {
  type: 'mitochondrial_update' | 'octopus_update' | 'shark_update' | 'immune_update';
  data: Record<string, unknown>;
  timestamp: string;
}

interface UseBiologicalWebSocketOptions {
  onUpdate: (update: BiologicalUpdate) => void;
  onAlert?: (alert: { severity: string; message: string }) => void;
  pollingFallbackUrl?: string;
  pollingIntervalMs?: number;
}

export function useBiologicalWebSocket(options: UseBiologicalWebSocketOptions) {
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState<'websocket' | 'polling' | 'disabled'>('disabled');
  const wsRef = useRef<WebSocket | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const MAX_RECONNECT = 3;

  const startPolling = useCallback(() => {
    if (pollingRef.current) return;
    setMode('polling');
    const url = options.pollingFallbackUrl ?? '/api/v1/biological/status';
    pollingRef.current = setInterval(async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const data = await res.json();
        options.onUpdate({
          type: 'mitochondrial_update',
          data,
          timestamp: new Date().toISOString(),
        });
      } catch {
        // silent — polling failure is non-critical
      }
    }, options.pollingIntervalMs ?? 5000);
  }, [options]);

  const connectWebSocket = useCallback(() => {
    const wsEnabled = process.env.NEXT_PUBLIC_ENABLE_WEBSOCKET === 'true';
    if (!wsEnabled) {
      startPolling();
      return;
    }

    const rustSidecarUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL ?? 'http://localhost:8080';
    const wsUrl = rustSidecarUrl.replace(/^http/, 'ws') + '/ws/biological';

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setMode('websocket');
        reconnectAttemptsRef.current = 0;
        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
      };

      ws.onmessage = (event) => {
        try {
          const update: BiologicalUpdate = JSON.parse(event.data);
          options.onUpdate(update);
          // Check if this is an alert
          if (update.data.severity && options.onAlert) {
            options.onAlert({
              severity: update.data.severity as string,
              message: update.data.message as string,
            });
          }
        } catch {
          // malformed message — ignore
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (reconnectAttemptsRef.current < MAX_RECONNECT) {
          reconnectAttemptsRef.current++;
          setTimeout(connectWebSocket, 2000 * reconnectAttemptsRef.current);
        } else {
          startPolling();
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      startPolling();
    }
  }, [startPolling, options]);

  useEffect(() => {
    connectWebSocket();
    return () => {
      wsRef.current?.close();
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [connectWebSocket]);

  return { connected, mode };
}
