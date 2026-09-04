/**
 * Real-time event types and interfaces for WebSocket communication
 */

export type RealtimeEventType =
  | 'device_status_update'
  | 'carbon_update'
  | 'challenge_progress'
  | 'nft_purchased'
  | 'widget_update';

export interface RealtimeEvent {
  type: RealtimeEventType;
  data: any;
  timestamp: string;
}

export interface WebSocketAuthMessage {
  token: string;
  account_id: string;
}

export interface WebSocketConnectionResponse {
  status: 'connected' | 'authenticated' | 'error';
  message?: string;
  error?: string;
}

export interface UseRealtimeOptions {
  accountId: string;
  onEvent?: (event: RealtimeEvent) => void;
  autoReconnect?: boolean;
  reconnectInterval?: number; // milliseconds, base interval for exponential backoff
  maxReconnectAttempts?: number;
  maxReconnectInterval?: number; // max milliseconds for backoff cap (default 30000)
  wsUrl?: string; // override WebSocket URL for testing/env-specific config
}

export interface UseRealtimeReturn {
  isConnected: boolean;
  lastEvent: RealtimeEvent | null;
  connectionError: string | null;
  sendMessage: (message: any) => void;
  reconnect: () => void;
  disconnect: () => void;
  reconnectAttempts: number;
}
