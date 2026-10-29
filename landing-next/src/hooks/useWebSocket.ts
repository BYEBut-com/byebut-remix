'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * WebSocket connection status
 */
export type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting';

/**
 * WebSocket message format (backend contract)
 */
export interface WebSocketMessage {
  type: string;
  data: any;
}

/**
 * WebSocket event handler function
 */
export type EventHandler = (data: any) => void;

/**
 * useWebSocket hook options
 */
export interface UseWebSocketOptions {
  /** WebSocket server URL */
  url: string;
  /** Account subscribed to the authenticated sidecar channel */
  accountId?: string;
  /** JWT token for authentication (appended as query param) */
  token?: string;
  /** Enable automatic reconnection on disconnect (default: true) */
  autoReconnect?: boolean;
  /** Base reconnection interval in ms (default: 1000) */
  reconnectInterval?: number;
  /** Maximum reconnection attempts (default: 10) */
  maxReconnectAttempts?: number;
  /** Maximum reconnection interval cap in ms (default: 30000) */
  maxReconnectInterval?: number;
  /** Enable connection on mount (default: true) */
  connectOnMount?: boolean;
}

/**
 * useWebSocket hook return value
 */
export interface UseWebSocketReturn {
  /** Current connection status */
  status: ConnectionStatus;
  /** Register event handler */
  on: (event: string, handler: EventHandler) => void;
  /** Unregister event handler */
  off: (event: string, handler: EventHandler) => void;
  /** Send message to server */
  send: (event: string, data: any) => void;
  /** Manually connect */
  connect: () => void;
  /** Manually disconnect */
  disconnect: () => void;
  /** Current reconnection attempt count */
  reconnectAttempts: number;
}

/**
 * useWebSocket Hook
 *
 * Manages WebSocket connection lifecycle with automatic reconnection and event handling.
 *
 * **Features:**
 * - Automatic connection establishment with JWT authentication
 * - Exponential backoff reconnection strategy (1s, 2s, 4s, 8s, max 30s)
 * - Event-based message handling (on/off/send)
 * - Connection status tracking
 * - Browser tab visibility handling (pause/resume)
 * - Memory leak prevention (cleanup all listeners)
 *
 * **Task Requirements:**
 * - Task 9: Implement useWebSocket Hook
 * - WebSocket connects to NEXT_PUBLIC_WS_URL with JWT token
 * - Reconnects automatically with exponential backoff (1s, 2s, 4s, 8s, max 30s)
 * - Max 10 reconnection attempts
 * - Event handlers can be registered/unregistered dynamically
 * - Connection closes on component unmount
 *
 * @example
 * ```typescript
 * const { status, on, off, send } = useWebSocket({
 *   url: process.env.NEXT_PUBLIC_WS_URL!,
 *   token: 'jwt-token-here'
 * });
 *
 * useEffect(() => {
 *   const handler = (data) => console.log('Received:', data);
 *   on('metrics_update', handler);
 *   return () => off('metrics_update', handler);
 * }, [on, off]);
 * ```
 */
export function useWebSocket(options: UseWebSocketOptions): UseWebSocketReturn {
  const {
    url,
    token,
    accountId,
    autoReconnect = true,
    reconnectInterval = 1000,
    maxReconnectAttempts = 10,
    maxReconnectInterval = 30000,
    connectOnMount = true,
  } = options;

  // Connection state
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [reconnectAttempts, setReconnectAttempts] = useState(0);

  // Refs for mutable values (prevent re-renders)
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const eventHandlersRef = useRef<Map<string, Set<EventHandler>>>(new Map());
  const isManualDisconnectRef = useRef(false);
  const visibilityHandlerRef = useRef<(() => void) | null>(null);

  /**
   * Calculate exponential backoff delay with cap
   * Formula: min(baseInterval * 2^attempt, maxInterval)
   *
   * Examples:
   * - Attempt 0: 1s
   * - Attempt 1: 2s
   * - Attempt 2: 4s
   * - Attempt 3: 8s
   * - Attempt 4: 16s
   * - Attempt 5+: 30s (capped)
   */
  const getBackoffDelay = useCallback(
    (attempt: number): number => {
      const delay = reconnectInterval * Math.pow(2, attempt);
      return Math.min(delay, maxReconnectInterval);
    },
    [reconnectInterval, maxReconnectInterval]
  );

  /**
   * Register event handler
   * Multiple handlers can be registered for the same event
   */
  const on = useCallback((event: string, handler: EventHandler) => {
    if (!eventHandlersRef.current.has(event)) {
      eventHandlersRef.current.set(event, new Set());
    }
    eventHandlersRef.current.get(event)!.add(handler);
  }, []);

  /**
   * Unregister event handler
   */
  const off = useCallback((event: string, handler: EventHandler) => {
    const handlers = eventHandlersRef.current.get(event);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        eventHandlersRef.current.delete(event);
      }
    }
  }, []);

  /**
   * Send message to WebSocket server
   * Only sends if connection is open
   */
  const send = useCallback((event: string, data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        const message: WebSocketMessage = { type: event, data };
        wsRef.current.send(JSON.stringify(message));
      } catch (error) {
        console.error('[useWebSocket] Failed to send message:', error);
      }
    } else {
      console.warn(
        '[useWebSocket] Cannot send message, not connected. State:',
        wsRef.current?.readyState
      );
    }
  }, []);

  /**
   * Clear reconnection timeout
   */
  const clearReconnectTimeout = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
  }, []);

  /**
   * Disconnect WebSocket connection
   * Sets manual disconnect flag to prevent auto-reconnection
   */
  const disconnect = useCallback(() => {
    console.log('[useWebSocket] Manual disconnect requested');
    isManualDisconnectRef.current = true;
    clearReconnectTimeout();

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setStatus('disconnected');
    reconnectAttemptsRef.current = 0;
    setReconnectAttempts(0);
  }, [clearReconnectTimeout]);

  /**
   * Connect to WebSocket server
   * Main connection logic with authentication and event handling
   */
  const connect = useCallback(() => {
    if (!token || !accountId) {
      setStatus('disconnected');
      return;
    }
    // Prevent duplicate connections
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      console.log('[useWebSocket] Already connected');
      return;
    }

    // Close existing connection if any
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // Reset manual disconnect flag
    isManualDisconnectRef.current = false;

    try {
      console.log('[useWebSocket] Connecting to:', url);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      /**
       * onopen: Connection established
       */
      ws.onopen = () => {
        ws.send(JSON.stringify({ token, account_id: accountId }));
      };

      /**
       * onmessage: Handle incoming messages
       * Parses JSON and dispatches to registered event handlers
       */
      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage & { payload?: any; message?: string } = JSON.parse(
            event.data
          );

          if (message.type === 'auth_ok') {
            setStatus('connected');
            reconnectAttemptsRef.current = 0;
            setReconnectAttempts(0);
            return;
          }

          if (message.type === 'auth_error') {
            console.error('[useWebSocket] Authentication failed:', message.message);
            ws.close(1008, 'WebSocket authentication failed');
            return;
          }

          // Dispatch to registered handlers
          const handlers = eventHandlersRef.current.get(message.type);
          if (handlers) {
            handlers.forEach((handler) => {
              try {
                handler(message.payload ?? message.data);
              } catch (error) {
                console.error(`[useWebSocket] Handler error for event '${message.type}':`, error);
              }
            });
          }
        } catch (error) {
          console.error('[useWebSocket] Failed to parse message:', error, event.data);
        }
      };

      /**
       * onerror: Connection error
       */
      ws.onerror = (error) => {
        console.error('[useWebSocket] Connection error:', error);
        // Status will be updated in onclose
      };

      /**
       * onclose: Connection closed
       * Handles automatic reconnection with exponential backoff
       */
      ws.onclose = (event) => {
        console.log('[useWebSocket] Connection closed. Code:', event.code, 'Reason:', event.reason);
        wsRef.current = null;
        setStatus('disconnected');

        // Only reconnect if:
        // 1. Not a manual disconnect
        // 2. Auto-reconnect is enabled
        // 3. Haven't exceeded max attempts
        if (
          !isManualDisconnectRef.current &&
          autoReconnect &&
          reconnectAttemptsRef.current < maxReconnectAttempts
        ) {
          const backoffDelay = getBackoffDelay(reconnectAttemptsRef.current);
          console.log(
            `[useWebSocket] Reconnecting in ${backoffDelay}ms (attempt ${reconnectAttemptsRef.current + 1}/${maxReconnectAttempts})`
          );

          setStatus('reconnecting');
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current++;
            setReconnectAttempts(reconnectAttemptsRef.current);
            connect();
          }, backoffDelay);
        } else if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
          console.error('[useWebSocket] Max reconnection attempts reached');
          setStatus('disconnected');
        }
      };
    } catch (error) {
      console.error('[useWebSocket] Failed to create WebSocket:', error);
      setStatus('disconnected');
    }
  }, [
    url,
    token,
    accountId,
    autoReconnect,
    maxReconnectAttempts,
    getBackoffDelay,
    clearReconnectTimeout,
  ]);

  /**
   * Handle browser tab visibility changes
   * Pauses/resumes connection based on tab visibility
   */
  useEffect(() => {
    if (!connectOnMount) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        console.log('[useWebSocket] Tab hidden, pausing connection');
        // Don't disconnect, just let the connection idle
      } else {
        console.log('[useWebSocket] Tab visible, ensuring connection');
        // Reconnect if disconnected while tab was hidden
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          connect();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityHandlerRef.current = handleVisibilityChange;

    return () => {
      if (visibilityHandlerRef.current) {
        document.removeEventListener('visibilitychange', visibilityHandlerRef.current);
      }
    };
  }, [connect, connectOnMount]);

  /**
   * Connect on mount, disconnect on unmount
   */
  useEffect(() => {
    if (connectOnMount) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [connect, disconnect, connectOnMount]);

  return {
    status,
    on,
    off,
    send,
    connect,
    disconnect,
    reconnectAttempts,
  };
}
