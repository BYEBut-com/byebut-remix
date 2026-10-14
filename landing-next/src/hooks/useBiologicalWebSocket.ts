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
    const wsUrl = rustSidecarUrl.replace(/^http/, 'ws') + '/api/biological/ws';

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

      ws.onclose = (event) => {
        setConnected(false);
        
        // ✅ FIX 3: Detect if server doesn't support WebSocket (426 or similar)
        // If code is 1006 (abnormal) or 1002 (protocol error), likely server doesn't support WS
        const abnormalClose = [1002, 1006, 1011].includes(event.code);
        
        if (reconnectAttemptsRef.current < MAX_RECONNECT && !abnormalClose) {
          reconnectAttemptsRef.current++;
          setTimeout(connectWebSocket, 2000 * reconnectAttemptsRef.current);
        } else {
          // Fall back to polling after max attempts or abnormal close
          setMode('polling');
          startPolling();
        }
      };

      ws.onerror = (event) => {
        // ✅ FIX 3: More graceful error handling
        console.debug('WebSocket error detected, will attempt fallback to polling');
        ws.close();
      };
    } catch (err) {
      // Connection attempt failed — use polling
      console.debug('WebSocket connection failed, falling back to polling', err);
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
