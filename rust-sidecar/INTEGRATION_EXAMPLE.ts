/**
 * RUST SIDECAR INTEGRATION EXAMPLE
 * 
 * Este archivo muestra cómo integrar el Rust sidecar desde Node.js/TypeScript
 * Copiar este código a tu backend Node.js
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// ============================================================================
// TYPES (sync with Rust)
// ============================================================================

interface Co2CalculationParams {
  screen_time_hours: number;
  device_type: 'smartphone' | 'tablet' | 'laptop' | 'desktop' | 'server';
  energy_efficiency: number;  // kWh/hour
  carbon_intensity: number;   // kg CO2/kWh
}

interface Co2Savings {
  avoided_kg: number;
  avoided_tons: number;
  equivalent_trees_planted: number;
  equivalent_car_km: number;
  calculation_method: string;
}

interface CurfewStatus {
  is_active: boolean;
  started_at?: string;
  remaining_minutes: number;
  next_start?: string;
  minutes_until_start: number;
}

interface SentimentResult {
  text: string;
  sentiment: 'Positive' | 'Neutral' | 'Negative';
  confidence: number;
  emotion: string;
  detected_language: string;
  fraud_indicators: any[];
  processed_at: string;
}

// ============================================================================
// RUST BRIDGE SERVICE
// ============================================================================

export class RustSidecarBridge {
  private client: AxiosInstance;
  private fallbackEnabled: boolean;
  private metricsEnabled: boolean;
  private metrics: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    fallbackRequests: number;
    averageLatencyMs: number;
  };

  constructor(
    private rustUrl: string = process.env.RUST_SIDECAR_URL || 'http://localhost:8080',
    options: {
      timeout?: number;
      fallbackEnabled?: boolean;
      metricsEnabled?: boolean;
    } = {}
  ) {
    this.fallbackEnabled = options.fallbackEnabled ?? true;
    this.metricsEnabled = options.metricsEnabled ?? true;
    
    this.client = axios.create({
      baseURL: rustUrl,
      timeout: options.timeout || 5000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      fallbackRequests: 0,
      averageLatencyMs: 0,
    };
  }

  // ==========================================================================
  // CO2 CALCULATIONS (HIGH PRIORITY)
  // ==========================================================================

  async calculateCO2(params: Co2CalculationParams): Promise<Co2Savings> {
    const startTime = Date.now();
    
    try {
      this.trackRequest();
      
      const response = await this.client.post<Co2Savings>(
        '/api/co2/calculate-savings',
        params
      );
      
      this.trackSuccess(Date.now() - startTime);
      return response.data;
      
    } catch (error) {
      this.trackFailure();
      
      if (this.fallbackEnabled) {
        console.warn('Rust sidecar unavailable, using fallback CO2 calculation');
        return this.calculateCO2Fallback(params);
      }
      
      throw this.handleError(error, 'CO2 calculation failed');
    }
  }

  /**
   * Fallback CO2 calculation (simple formula)
   * Used when Rust sidecar is unavailable
   */
  private calculateCO2Fallback(params: Co2CalculationParams): Co2Savings {
    this.metrics.fallbackRequests++;
    
    // Simple calculation
    const energy_kwh = params.screen_time_hours * params.energy_efficiency;
    const avoided_kg = energy_kwh * params.carbon_intensity;
    const avoided_tons = avoided_kg / 1000.0;
    
    return {
      avoided_kg,
      avoided_tons,
      equivalent_trees_planted: Math.floor(avoided_kg / 21.0),
      equivalent_car_km: Math.floor(avoided_kg / 0.12),
      calculation_method: 'Node.js fallback (simplified)',
    };
  }

  // ==========================================================================
  // CURFEW VALIDATION
  // ==========================================================================

  async validateCurfew(
    userId: string,
    configId: string,
    currentTime?: Date
  ): Promise<CurfewStatus> {
    const startTime = Date.now();
    
    try {
      this.trackRequest();
      
      const response = await this.client.post<CurfewStatus>(
        '/api/curfew/validate',
        {
          user_id: userId,
          config_id: configId,
          current_time: (currentTime || new Date()).toISOString(),
        }
      );
      
      this.trackSuccess(Date.now() - startTime);
      return response.data;
      
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'Curfew validation failed');
    }
  }

  // ==========================================================================
  // SENTIMENT ANALYSIS (Future - cuando ONNX esté listo)
  // ==========================================================================

  async analyzeSentiment(text: string, userId: string): Promise<SentimentResult> {
    const startTime = Date.now();
    
    try {
      this.trackRequest();
      
      // TODO: Implementar endpoint en Rust
      const response = await this.client.post<SentimentResult>(
        '/api/sentiment/analyze',
        { text, user_id: userId }
      );
      
      this.trackSuccess(Date.now() - startTime);
      return response.data;
      
    } catch (error) {
      this.trackFailure();
      
      if (this.fallbackEnabled) {
        console.warn('Rust sentiment analysis unavailable, using simple fallback');
        return this.analyzeSentimentFallback(text);
      }
      
      throw this.handleError(error, 'Sentiment analysis failed');
    }
  }

  private analyzeSentimentFallback(text: string): SentimentResult {
    this.metrics.fallbackRequests++;
    
    // Muy simplificado
    const positive = ['good', 'great', 'love', 'happy', 'excellent'];
    const negative = ['bad', 'terrible', 'hate', 'sad', 'awful'];
    
    const textLower = text.toLowerCase();
    const hasPositive = positive.some(word => textLower.includes(word));
    const hasNegative = negative.some(word => textLower.includes(word));
    
    let sentiment: 'Positive' | 'Neutral' | 'Negative' = 'Neutral';
    if (hasPositive && !hasNegative) sentiment = 'Positive';
    if (hasNegative && !hasPositive) sentiment = 'Negative';
    
    return {
      text,
      sentiment,
      confidence: hasPositive || hasNegative ? 0.6 : 0.5,
      emotion: 'Neutral',
      detected_language: 'en',
      fraud_indicators: [],
      processed_at: new Date().toISOString(),
    };
  }

  // ==========================================================================
  // BLIND RELAY MANAGEMENT (LocalFirst sync)
  // ==========================================================================

  async createRelaySession(deviceIds: string[]): Promise<{ session_id: string }> {
    const startTime = Date.now();
    
    try {
      this.trackRequest();
      
      const response = await this.client.post<{ session_id: string }>(
        '/api/relay/create-session',
        { device_ids: deviceIds }
      );
      
      this.trackSuccess(Date.now() - startTime);
      return response.data;
      
    } catch (error) {
      this.trackFailure();
      throw this.handleError(error, 'Failed to create relay session');
    }
  }

  async getRelaySessionStats(sessionId: string): Promise<{
    session_id: string;
    created_at: string;
    device_count: number;
    messages_relayed: number;
  }> {
    try {
      const response = await this.client.get(`/api/relay/session/${sessionId}/stats`);
      return response.data;
    } catch (error) {
      throw this.handleError(error, 'Failed to get relay session stats');
    }
  }

  // ==========================================================================
  // HEALTH CHECK
  // ==========================================================================

  async healthCheck(): Promise<{ status: string; version: string; uptime: number }> {
    try {
      const response = await this.client.get('/api/health');
      return response.data;
    } catch (error) {
      throw this.handleError(error, 'Health check failed');
    }
  }

  // ==========================================================================
  // METRICS & MONITORING
  // ==========================================================================

  private trackRequest() {
    if (this.metricsEnabled) {
      this.metrics.totalRequests++;
    }
  }

  private trackSuccess(latencyMs: number) {
    if (this.metricsEnabled) {
      this.metrics.successfulRequests++;
      
      // Update average latency (simple moving average)
      const total = this.metrics.successfulRequests;
      this.metrics.averageLatencyMs =
        (this.metrics.averageLatencyMs * (total - 1) + latencyMs) / total;
    }
  }

  private trackFailure() {
    if (this.metricsEnabled) {
      this.metrics.failedRequests++;
    }
  }

  getMetrics() {
    return {
      ...this.metrics,
      successRate: this.metrics.totalRequests > 0
        ? (this.metrics.successfulRequests / this.metrics.totalRequests) * 100
        : 0,
      fallbackRate: this.metrics.totalRequests > 0
        ? (this.metrics.fallbackRequests / this.metrics.totalRequests) * 100
        : 0,
    };
  }

  resetMetrics() {
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      fallbackRequests: 0,
      averageLatencyMs: 0,
    };
  }

  // ==========================================================================
  // ERROR HANDLING
  // ==========================================================================

  private handleError(error: any, context: string): Error {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      
      if (axiosError.response) {
        // Server responded with error
        console.error(`${context}: ${axiosError.response.status} - ${JSON.stringify(axiosError.response.data)}`);
        return new Error(`Rust sidecar error: ${axiosError.response.status}`);
      } else if (axiosError.request) {
        // No response received
        console.error(`${context}: No response from Rust sidecar`);
        return new Error('Rust sidecar unavailable');
      }
    }
    
    console.error(`${context}:`, error);
    return error as Error;
  }
}

// ============================================================================
// USAGE EXAMPLE
// ============================================================================

/*
// En tu backend Node.js (Express/Nest.js)

import { RustSidecarBridge } from './services/rustBridge';

// Inicializar
const rustBridge = new RustSidecarBridge(
  process.env.RUST_SIDECAR_URL || 'http://localhost:8080',
  {
    timeout: 5000,
    fallbackEnabled: true,
    metricsEnabled: true,
  }
);

// Usar en endpoints
app.post('/api/v1/carbon/calculate', async (req, res) => {
  try {
    const result = await rustBridge.calculateCO2({
      screen_time_hours: req.body.screen_time_hours,
      device_type: req.body.device_type,
      energy_efficiency: req.body.energy_efficiency || 0.065,
      carbon_intensity: req.body.carbon_intensity || 0.5,
    });
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Monitoring endpoint
app.get('/api/v1/metrics/rust-sidecar', (req, res) => {
  res.json(rustBridge.getMetrics());
});

// Health check con ambos servicios
app.get('/api/v1/health', async (req, res) => {
  try {
    const rustHealth = await rustBridge.healthCheck();
    res.json({
      status: 'healthy',
      services: {
        node: 'up',
        rust: rustHealth,
      },
    });
  } catch (error) {
    res.status(503).json({
      status: 'degraded',
      services: {
        node: 'up',
        rust: 'down',
      },
    });
  }
});
*/

// ============================================================================
// BLIND RELAY WEBSOCKET CLIENT EXAMPLE (Frontend)
// ============================================================================

/*
// En tu frontend React (src/lib/blindRelayClient.ts)

import { EncryptedEnvelope } from '@/types/relay';

class BlindRelayClient {
  private ws: WebSocket | null = null;
  private url: string;
  private deviceId: string;
  private sessionId: string;
  private messageHandlers: Map<string, (message: EncryptedEnvelope) => void> = new Map();

  constructor(
    relayUrl: string = 'ws://localhost:8080/ws/relay',
    deviceId: string,
    sessionId: string
  ) {
    this.url = relayUrl;
    this.deviceId = deviceId;
    this.sessionId = sessionId;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.url);
        
        this.ws.onopen = () => {
          console.log('🔒 Connected to Blind Relay');
          resolve();
        };

        this.ws.onmessage = (event) => {
          const envelope: EncryptedEnvelope = JSON.parse(event.data);
          this.handleIncomingMessage(envelope);
        };

        this.ws.onerror = (error) => {
          console.error('Blind Relay error:', error);
          reject(error);
        };

        this.ws.onclose = () => {
          console.warn('Blind Relay connection closed');
          this.reconnect();
        };
        
      } catch (error) {
        console.error('Failed to connect to Blind Relay:', error);
        reject(error);
      }
    });
  }

  /**
   * Send encrypted message to another device
   * The relay CANNOT read the payload
   */
  async sendEncrypted(
    toDeviceId: string,
    encryptedPayload: Uint8Array,
    messageType: string = 'sync_request'
  ): Promise<void> {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      throw new Error('Blind Relay not connected');
    }

    const envelope: EncryptedEnvelope = {
      message_id: crypto.randomUUID(),
      from_device_id: this.deviceId,
      to_device_id: toDeviceId,
      timestamp: new Date().toISOString(),
      encrypted_payload: Array.from(encryptedPayload), // Convert to JSON-serializable array
      message_type: messageType,
    };

    this.ws.send(JSON.stringify(envelope));
    console.log(`📤 Sent encrypted message (${encryptedPayload.length} bytes) to ${toDeviceId}`);
  }

  /**
   * Register handler for incoming encrypted messages
   */
  onMessage(messageType: string, handler: (message: EncryptedEnvelope) => void) {
    this.messageHandlers.set(messageType, handler);
  }

  private handleIncomingMessage(envelope: EncryptedEnvelope) {
    console.log(`📥 Received encrypted message from ${envelope.from_device_id}`);
    
    const handler = this.messageHandlers.get(envelope.message_type);
    if (handler) {
      handler(envelope);
    } else {
      console.warn(`No handler registered for message type: ${envelope.message_type}`);
    }
  }

  private reconnect() {
    setTimeout(() => {
      console.log('Reconnecting to Blind Relay...');
      this.connect();
    }, 2000);
  }

  disconnect() {
    this.ws?.close();
  }
}

// USAGE EXAMPLE WITH E2E ENCRYPTION
// (This is a simplified example - in production, use libsodium or Web Crypto API properly)

async function exampleBlindRelaySync() {
  // Step 1: Create relay session (via HTTP API)
  const rustBridge = new RustSidecarBridge();
  const { session_id } = await rustBridge.createRelaySession([
    'device_parent_phone',
    'device_child_tablet'
  ]);

  // Step 2: Connect to blind relay WebSocket
  const relayClient = new BlindRelayClient(
    'ws://localhost:8080/ws/relay',
    'device_parent_phone',
    session_id
  );
  
  await relayClient.connect();

  // Step 3: Register handler for incoming encrypted messages
  relayClient.onMessage('sync_response', async (envelope) => {
    // Decrypt the payload (relay couldn't read it)
    const decrypted = await decryptPayload(envelope.encrypted_payload);
    console.log('Decrypted data from child device:', decrypted);
  });

  // Step 4: Send encrypted data to child device
  const sensitiveData = {
    new_curfew_rule: {
      start_time: '22:00',
      end_time: '07:00',
      days: ['mon', 'tue', 'wed', 'thu', 'fri']
    }
  };
  
  const encrypted = await encryptPayload(sensitiveData, 'device_child_tablet_pubkey');
  await relayClient.sendEncrypted('device_child_tablet', encrypted, 'sync_request');
  
  console.log('✅ Encrypted data sent via blind relay (relay cannot read it)');
}

// ENCRYPTION HELPERS (Simplified - use Web Crypto API in production)
async function encryptPayload(data: any, recipientPublicKey: string): Promise<Uint8Array> {
  // TODO: Implement with Web Crypto API or libsodium.js
  // For now, just convert to bytes (NOT SECURE, DEMO ONLY)
  const json = JSON.stringify(data);
  return new TextEncoder().encode(json);
}

async function decryptPayload(encryptedBytes: number[]): Promise<any> {
  // TODO: Implement with Web Crypto API or libsodium.js
  // For now, just decode (NOT SECURE, DEMO ONLY)
  const bytes = new Uint8Array(encryptedBytes);
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}
*/

// ============================================================================
// WEBSOCKET CLIENT EXAMPLE (Frontend)
// ============================================================================

/*
// En tu frontend React (src/lib/rustWebSocket.ts)

import { WebSocketMessage } from '@/types/rust';

class RustWebSocketClient {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  constructor(url: string = 'ws://localhost:8080/ws') {
    this.url = url;
  }

  connect() {
    try {
      this.ws = new WebSocket(this.url);
      
      this.ws.onopen = () => {
        console.log('🦀 Connected to Rust sidecar WebSocket');
        this.reconnectAttempts = 0;
        this.startHeartbeat();
      };

      this.ws.onmessage = (event) => {
        const message: WebSocketMessage = JSON.parse(event.data);
        this.handleMessage(message);
      };

      this.ws.onerror = (error) => {
        console.error('Rust WebSocket error:', error);
      };

      this.ws.onclose = () => {
        console.warn('Rust WebSocket closed');
        this.reconnect();
      };
      
    } catch (error) {
      console.error('Failed to connect to Rust WebSocket:', error);
    }
  }

  private reconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
      console.log(`Reconnecting in ${delay}ms... (attempt ${this.reconnectAttempts})`);
      setTimeout(() => this.connect(), delay);
    }
  }

  private startHeartbeat() {
    setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({
          id: crypto.randomUUID(),
          message_type: { type: 'Heartbeat' },
          payload: {},
          timestamp: new Date().toISOString(),
        });
      }
    }, 30000); // Every 30 seconds
  }

  send(message: any) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private handleMessage(message: WebSocketMessage) {
    // Handle different message types
    console.log('Rust message:', message);
  }

  disconnect() {
    this.ws?.close();
  }
}

export const rustWS = new RustWebSocketClient();
*/
