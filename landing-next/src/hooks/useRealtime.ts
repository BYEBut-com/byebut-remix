'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import type {
  RealtimeEvent,
  RealtimeEventType,
  WebSocketAuthMessage,
  UseRealtimeOptions,
  UseRealtimeReturn,
} from '../types/realtime';

/**
 * useRealtime Hook
 *
 * Manages WebSocket connection to the Rust sidecar server for real-time dashboard updates.
 *
 * **Features:**
 * - Automatic authentication with Supabase JWT and account_id
 * - Exponential backoff reconnection strategy (capped at 30 seconds)
 * - Event dispatching to optional callback
 * - Connection lifecycle management (connect, reconnect, cleanup)
 * - Configurable reconnection interval and max attempts
 *
 * **Requirements:**
 * - Requirement 7.1: Establish WebSocket connection to port 8080
 * - Requirement 7.2: Authenticate with Supabase JWT and account_id
 * - Requirement 7.8: Automatic reconnection when dropped
 * - Requirement 7.9: 5-second reconnection interval with exponential backoff
 * - Requirement 7.10: Keep-alive ping (handled by server)
 *
 * @example
 * ```typescript
 * const { isConnected, onEvent } = useRealtime({
 *   accountId: 'acc_123',
 *   onEvent: (event) => {
 *     if (event.type === 'device_status_update') {
 *       updateDeviceStatus(event.data);
 *     }
 *   },
 * });
 * ```
 */
export function useRealtime({
  accountId,
  onEvent,
  autoReconnect = true,
  reconnectInterval = 5000, // 5 seconds base (Requirement 7.9)
  maxReconnectAttempts = Infinity,
  maxReconnectInterval = 30000, // 30 second cap on backoff
  wsUrl,
}: UseRealtimeOptions): UseRealtimeReturn {
  const { session } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);

  // Use refs to store mutable values that don't trigger re-renders
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);

  /**
   * Calculate exponential backoff delay with cap
   * Formula: min(baseInterval * 2^attempt, maxInterval)
   * Examples:
   * - Attempt 0: 5s
   * - Attempt 1: 10s
   * - Attempt 2: 20s
   * - Attempt 3: 30s (capped)
   * - Attempt 4+: 30s (capped)
   */
  const getBackoffDelay = useCallback(
    (attempt: number): number => {
      const delay = reconnectInterval * Math.pow(2, attempt);
      return Math.min(delay, maxReconnectInterval);
    },
    [reconnectInterval, maxReconnectInterval]
  );

  /**
   * Start keep-alive ping timer (60 second interval per Requirement 7.10)
   */
  const startPingInterval = useCallback(() => {
    // Clear existing interval if any
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
    }

    pingIntervalRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'ping' }));
        } catch (error) {
          console.warn('[WebSocket] Failed to send ping:', error);
        }
      }
    }, 60000); // 60 second interval per Requirement 7.10
  }, []);

  /**
   * Stop keep-alive ping interval
   */
  const stopPingInterval = useCallback(() => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
  }, []);

  /**
   * Main WebSocket connection logic
   * Handles: connection setup, authentication, message handling, error handling, cleanup
   */
  const connect = useCallback(() => {
    // Guard: require auth token and account ID
    if (!session?.access_token || !accountId) {
      console.warn('[WebSocket] Missing auth token or account ID, cannot connect');
      return;
    }

    // Guard: prevent duplicate connections
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      console.warn('[WebSocket] Already connected');
      return;
    }

    // Close existing connection if any
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    try {
      // Determine WebSocket URL (configurable for testing/env-specific)
      const url =
        wsUrl || process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws';

      console.log('[WebSocket] Connecting to', url);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      /**
       * onopen: Send authentication once connected (Requirement 7.2)
       */
      ws.onopen = () => {
        console.log('[WebSocket] Connected, sending authentication');
        setIsConnected(false); // Still not authenticated yet
        setConnectionError(null);

        // Send auth message with Supabase JWT and account_id
        const authMessage: WebSocketAuthMessage = {
          token: session.access_token,
          account_id: accountId,
        };

        try {
          ws.send(JSON.stringify(authMessage));
          console.log('[WebSocket] Authentication message sent');
        } catch (error) {
          console.error('[WebSocket] Failed to send auth message:', error);
          setConnectionError('Failed to authenticate WebSocket connection');
          ws.close();
        }
      };

      /**
       * onmessage: Handle incoming events
       */
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          // Handle authentication confirmation
          if (data.type === 'auth_ok' || data.status === 'authenticated' || data.status === 'connected') {
            setIsConnected(true);
            setConnectionError(null);
            reconnectAttemptsRef.current = 0;
            setReconnectAttempts(0);
            console.log('[WebSocket] Authenticated, ready for events');
            startPingInterval();
            return;
          }

          // Handle errors
          if (data.error) {
            console.error('[WebSocket] Server error:', data.error);
            setConnectionError(data.error);
            return;
          }

          // Handle pong response to keep-alive
          if (data.type === 'pong') {
            console.debug('[WebSocket] Pong received');
            return;
          }

          // Handle real-time events (Requirement 7.4-7.7)
          if (data.type) {
            const realtimeEvent: RealtimeEvent = {
              type: data.type as RealtimeEventType,
              data: data.payload || data,
              timestamp: new Date().toISOString(),
            };

            setLastEvent(realtimeEvent);
            console.log('[WebSocket] Event received:', realtimeEvent.type);

            // Dispatch to callback if provided
            onEvent?.(realtimeEvent);
          }
        } catch (error) {
          console.error('[WebSocket] Failed to parse message:', error, event.data);
          setConnectionError('Failed to parse WebSocket message');
        }
      };

      /**
       * onerror: Handle connection errors
       */
      ws.onerror = (error) => {
        console.error('[WebSocket] Connection error:', error);
        setIsConnected(false);
        setConnectionError('WebSocket connection error');
        stopPingInterval();
      };

      /**
       * onclose: Handle connection close, attempt reconnection if enabled
       */
      ws.onclose = () => {
        console.log('[WebSocket] Connection closed');
        setIsConnected(false);
        stopPingInterval();

        // Attempt reconnection if enabled and within max attempts
        if (
          autoReconnect &&
          reconnectAttemptsRef.current < maxReconnectAttempts
        ) {
          const backoffDelay = getBackoffDelay(reconnectAttemptsRef.current);
          console.log(
            `[WebSocket] Reconnection attempt ${reconnectAttemptsRef.current + 1} in ${backoffDelay}ms`
          );

          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current++;
            setReconnectAttempts(reconnectAttemptsRef.current);
            connect();
          }, backoffDelay);
        } else if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
          console.error(
            '[WebSocket] Max reconnection attempts reached, giving up'
          );
          setConnectionError('Max reconnection attempts reached');
        }
      };
    } catch (error) {
      console.error('[WebSocket] Connection error:', error);
      setConnectionError('Failed to create WebSocket connection');
      setIsConnected(false);
      stopPingInterval();
    }
  }, [
    session,
    accountId,
    onEvent,
    autoReconnect,
    maxReconnectAttempts,
    wsUrl,
    getBackoffDelay,
    startPingInterval,
    stopPingInterval,
  ]);

  /**
   * Manually reconnect hook
   * Resets attempt counter and triggers reconnection
   */
  const reconnect = useCallback(() => {
    console.log('[WebSocket] Manual reconnection requested');
    reconnectAttemptsRef.current = 0;
    setReconnectAttempts(0);
    setConnectionError(null);
    connect();
  }, [connect]);

  /**
   * Manually disconnect hook
   * Cleans up all resources
   */
  const disconnect = useCallback(() => {
    console.log('[WebSocket] Disconnecting');
    stopPingInterval();

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setIsConnected(false);
    reconnectAttemptsRef.current = 0;
    setReconnectAttempts(0);
  }, [stopPingInterval]);

  /**
   * Send a message to the WebSocket
   * Only sends if connection is open
   */
  const sendMessage = useCallback((message: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify(message));
      } catch (error) {
        console.error('[WebSocket] Failed to send message:', error);
      }
    } else {
      console.warn(
        '[WebSocket] Not connected, cannot send message. State:',
        wsRef.current?.readyState
      );
    }
  }, []);

  /**
   * Effect: Connect on mount, disconnect on unmount
   * Re-connect if accountId or session changes
   */
  useEffect(() => {
    if (session?.access_token && accountId) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [accountId, session?.access_token, connect, disconnect]);

  return {
    isConnected,
    lastEvent,
    connectionError,
    sendMessage,
    reconnect,
    disconnect,
    reconnectAttempts,
  };
}
