//! WebSocket Client for React-Rust communication
//!
//! This module handles WebSocket connection and message handling for the React frontend

export interface WebSocketMessage {
  id: string;
  type: string;
  data?: unknown;
  timestamp: string;
  client_id?: string;
}

export interface CurfewStatusData {
  is_active: boolean;
  started_at?: string;
  remaining_minutes: number;
  next_start?: string;
  minutes_until_start: number;
}

export interface HabitProgressData {
  habit_id: string;
  habit_name: string;
  completed_today: boolean;
  streak_days: number;
  total_completions: number;
  xp_earned: number;
  coins_earned: number;
}

export interface RealTimeUpdate {
  type: 'curfew' | 'habit' | 'xp' | 'level' | 'co2';
  timestamp: string;
  data: unknown;
}

export interface LevelProgressionData {
  current_level: number;
  current_xp: number;
  xp_to_next_level: number;
  percentage_complete: number;
}

export type MessageHandler = (message: WebSocketMessage) => void;
export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;
  private reconnectDelay: number = 3000;
  private messageHandlers: Map<string, MessageHandler[]> = new Map();
  private connectionStatus: ConnectionStatus = 'disconnected';
  private clientId: string | null = null;
  private isAuthenticated: boolean = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(
    url: string = `${process.env.NEXT_PUBLIC_RUST_SIDECAR_WS_URL || 'ws://localhost:8080'}/ws`
  ) {
    this.url = url;
  }

  connect(authToken?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.connectionStatus = 'connecting';
        this.ws = new WebSocket(this.url);

        this.ws.onopen = () => {
          console.log('WebSocket connected');
          this.connectionStatus = 'connected';
          this.reconnectAttempts = 0;

          // Send authentication if token provided
          if (authToken) {
            this.authenticate(authToken);
          } else {
            // Send heartbeat
            this.sendHeartbeat();
          }

          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onclose = (event) => {
          console.log('WebSocket disconnected:', event);
          this.connectionStatus = 'disconnected';
          // Don't auto-reconnect if server doesn't support WebSocket
          if (event.code !== 1000) {
            this.attemptReconnect();
          }
        };

        this.ws.onerror = () => {
          // Silent: sidecar may not be running in dev mode
          this.connectionStatus = 'error';
          setTimeout(() => {
            this.connectionStatus = 'disconnected';
          }, 500);
        };
      } catch (_error) {
        this.connectionStatus = 'disconnected';
        resolve(); // Never reject — app continues without sidecar
      }
    });
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.connectionStatus = 'disconnected';
    this.reconnectAttempts = 0;
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      // Sidecar is offline — stop silently, no console.error spam
      return;
    }

    this.reconnectAttempts++;
    // Capped exponential backoff: 3s, 6s, 12s, 24s, 30s max
    const delay = Math.min(this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1), 30000);

    this.reconnectTimer = setTimeout(() => {
      this.connect().catch(() => {
        // Silent — sidecar not available
      });
    }, delay);
  }

  // Message handling
  private handleMessage(data: string): void {
    try {
      const message: WebSocketMessage = JSON.parse(data);
      console.log('Received message:', message);

      // Store client ID if provided
      if (message.client_id && !this.clientId) {
        this.clientId = message.client_id;
      }

      // Call specific handlers based on message type
      const handlers = this.messageHandlers.get(message.type);
      if (handlers) {
        handlers.forEach((handler) => handler(message));
      }

      // Call general handlers
      const generalHandlers = this.messageHandlers.get('*');
      if (generalHandlers) {
        generalHandlers.forEach((handler) => handler(message));
      }
    } catch (error) {
      console.error('Failed to parse WebSocket message:', error);
    }
  }

  on(messageType: string, handler: MessageHandler): void {
    if (!this.messageHandlers.has(messageType)) {
      this.messageHandlers.set(messageType, []);
    }
    this.messageHandlers.get(messageType)!.push(handler);
  }

  off(messageType: string, handler: MessageHandler): void {
    const handlers = this.messageHandlers.get(messageType);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  // Message sending
  send(message: WebSocketMessage | Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.error('WebSocket is not connected');
    }
  }

  sendHeartbeat(): void {
    this.send({
      id: this.generateId(),
      type: 'Heartbeat',
      timestamp: new Date().toISOString(),
    });
  }

  authenticate(token: string): void {
    this.send({
      id: this.generateId(),
      type: 'Auth',
      data: { token },
      timestamp: new Date().toISOString(),
    });
  }

  requestCurfewStatus(userId: string): void {
    this.send({
      id: this.generateId(),
      type: 'CurfewStatusRequest',
      data: { user_id: userId },
      timestamp: new Date().toISOString(),
    });
  }

  updateCurfewConfig(config: Record<string, unknown>): void {
    this.send({
      id: this.generateId(),
      type: 'CurfewConfigUpdate',
      data: { config },
      timestamp: new Date().toISOString(),
    });
  }

  completeHabit(habitId: string, userId: string): void {
    this.send({
      id: this.generateId(),
      type: 'HabitCompletionRequest',
      data: { habit_id: habitId, user_id: userId },
      timestamp: new Date().toISOString(),
    });
  }

  calculateXp(baseXp: number, multiplier: number, streakBonus: number): void {
    this.send({
      id: this.generateId(),
      type: 'XpCalculationRequest',
      data: { base_xp: baseXp, multiplier, streakBonus },
      timestamp: new Date().toISOString(),
    });
  }

  calculateCo2Savings(screenTimeHours: number, deviceType: string): void {
    this.send({
      id: this.generateId(),
      type: 'Co2SavingsRequest',
      data: { screen_time_hours: screenTimeHours, device_type: deviceType },
      timestamp: new Date().toISOString(),
    });
  }

  dispatchSwarmEvent(payload: Record<string, unknown>, tenantId: string = 'default_family'): void {
    this.send({
      id: this.generateId(),
      type: 'SwarmDispatch',
      data: { payload, tenant_id: tenantId },
      timestamp: new Date().toISOString(),
    });
  }

  setSwarmAutonomyLevel(level: string): void {
    this.send({
      id: this.generateId(),
      type: 'SwarmAutonomyChange',
      data: { level },
      timestamp: new Date().toISOString(),
    });
  }

  // Real-time update subscription methods
  subscribeToCurfewUpdates(userId: string): void {
    this.send({
      id: this.generateId(),
      type: 'SubscribeCurfew',
      data: { user_id: userId },
      timestamp: new Date().toISOString(),
    });
  }

  subscribeToHabitUpdates(userId: string): void {
    this.send({
      id: this.generateId(),
      type: 'SubscribeHabits',
      data: { user_id: userId },
      timestamp: new Date().toISOString(),
    });
  }

  subscribeToXpUpdates(userId: string): void {
    this.send({
      id: this.generateId(),
      type: 'SubscribeXp',
      data: { user_id: userId },
      timestamp: new Date().toISOString(),
    });
  }

  unsubscribeFromUpdates(subscriptionType: string): void {
    this.send({
      id: this.generateId(),
      type: 'Unsubscribe',
      data: { subscription_type: subscriptionType },
      timestamp: new Date().toISOString(),
    });
  }

  // Utility methods
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  getConnectionStatus(): ConnectionStatus {
    return this.connectionStatus;
  }

  getClientId(): string | null {
    return this.clientId;
  }

  isAuthenticatedUser(): boolean {
    return this.isAuthenticated;
  }
}

// React Hook for WebSocket
import { useEffect, useState, useCallback, useRef } from 'react';

export function useWebSocket(url?: string, authToken?: string, enabled: boolean = true) {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [clientId, setClientId] = useState<string | null>(null);
  const clientRef = useRef<WebSocketClient | null>(null);

  useEffect(() => {
    // Don't attempt connection if disabled or no URL in dev mode
    const wsEnabled = process.env.NEXT_PUBLIC_WS_ENABLED !== 'false' && enabled;
    if (!wsEnabled) {
      setConnectionStatus('disconnected');
      return;
    }

    const client = new WebSocketClient(url);
    clientRef.current = client;

    client.on('*', (message) => {
      if (message.type === 'HeartbeatAck') {
        setConnectionStatus('connected');
      }
      if (message.client_id) {
        setClientId(message.client_id);
      }
    });

    // Silent connect — sidecar may not be running in local dev
    client.connect(authToken).catch(() => {
      setConnectionStatus('disconnected');
    });

    return () => {
      client.disconnect();
    };
  }, [url, authToken, enabled]);

  const sendMessage = useCallback((message: WebSocketMessage | Record<string, unknown>) => {
    if (clientRef.current) {
      clientRef.current.send(message);
    }
  }, []);

  const requestCurfewStatus = useCallback((userId: string) => {
    if (clientRef.current) {
      clientRef.current.requestCurfewStatus(userId);
    }
  }, []);

  const completeHabit = useCallback((habitId: string, userId: string) => {
    if (clientRef.current) {
      clientRef.current.completeHabit(habitId, userId);
    }
  }, []);

  const calculateXp = useCallback((baseXp: number, multiplier: number, streakBonus: number) => {
    if (clientRef.current) {
      clientRef.current.calculateXp(baseXp, multiplier, streakBonus);
    }
  }, []);

  const calculateCo2Savings = useCallback((screenTimeHours: number, deviceType: string) => {
    if (clientRef.current) {
      clientRef.current.calculateCo2Savings(screenTimeHours, deviceType);
    }
  }, []);

  const subscribeToCurfewUpdates = useCallback((userId: string) => {
    if (clientRef.current) {
      clientRef.current.subscribeToCurfewUpdates(userId);
    }
  }, []);

  const subscribeToHabitUpdates = useCallback((userId: string) => {
    if (clientRef.current) {
      clientRef.current.subscribeToHabitUpdates(userId);
    }
  }, []);

  const subscribeToXpUpdates = useCallback((userId: string) => {
    if (clientRef.current) {
      clientRef.current.subscribeToXpUpdates(userId);
    }
  }, []);

  const unsubscribeFromUpdates = useCallback((subscriptionType: string) => {
    if (clientRef.current) {
      clientRef.current.unsubscribeFromUpdates(subscriptionType);
    }
  }, []);

  return {
    connectionStatus,
    clientId,
    sendMessage,
    requestCurfewStatus,
    completeHabit,
    calculateXp,
    calculateCo2Savings,
    subscribeToCurfewUpdates,
    subscribeToHabitUpdates,
    subscribeToXpUpdates,
    unsubscribeFromUpdates,
  };
}
