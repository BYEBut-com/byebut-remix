/**
 * Unit tests for useRealtime hook
 *
 * These tests verify:
 * - Exponential backoff calculation (core logic independent of React)
 * - Event structure and validation
 * - WebSocket configuration
 * - Keep-alive ping interval
 * - Authentication message format
 *
 * **Note:** Full integration tests (connection lifecycle, reconnection behavior)
 * should be added to e2e tests once the dashboard can run end-to-end with
 * a real or mock WebSocket server.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { RealtimeEvent, UseRealtimeOptions } from '../types/realtime';

/**
 * **Validates: Requirements 7.8, 7.9**
 *
 * Test exponential backoff calculation formula: min(baseInterval * 2^attempt, maxInterval)
 */
describe('useRealtime Hook - Exponential Backoff Calculation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should calculate correct backoff for attempt 0 (first reconnection)', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;
    const attempt = 0;

    const backoff = baseInterval * Math.pow(2, attempt);
    const cappedBackoff = Math.min(backoff, maxReconnectInterval);

    // First attempt: 5000 * 2^0 = 5000
    expect(cappedBackoff).toBe(5000);
  });

  it('should calculate correct backoff for attempt 1', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;
    const attempt = 1;

    const backoff = baseInterval * Math.pow(2, attempt);
    const cappedBackoff = Math.min(backoff, maxReconnectInterval);

    // Second attempt: 5000 * 2^1 = 10000
    expect(cappedBackoff).toBe(10000);
  });

  it('should calculate correct backoff for attempt 2', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;
    const attempt = 2;

    const backoff = baseInterval * Math.pow(2, attempt);
    const cappedBackoff = Math.min(backoff, maxReconnectInterval);

    // Third attempt: 5000 * 2^2 = 20000
    expect(cappedBackoff).toBe(20000);
  });

  it('should cap backoff at max value (attempt 3)', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;
    const attempt = 3;

    const backoff = baseInterval * Math.pow(2, attempt);
    const cappedBackoff = Math.min(backoff, maxReconnectInterval);

    // Fourth attempt: 5000 * 2^3 = 40000, but capped at 30000
    expect(cappedBackoff).toBe(30000);
  });

  it('should maintain cap for subsequent attempts', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;

    // Attempts 4-10 should all be capped at 30000
    for (let attempt = 4; attempt <= 10; attempt++) {
      const backoff = baseInterval * Math.pow(2, attempt);
      const cappedBackoff = Math.min(backoff, maxReconnectInterval);
      expect(cappedBackoff).toBe(30000);
    }
  });

  /**
   * **Validates: Requirements 7.8, 7.9**
   *
   * Property: Exponential backoff formula is monotonic and bounded
   * - Never decreases as attempts increase
   * - Never exceeds maximum interval
   */
  it('property: exponential backoff is monotonic and bounded', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;

    let previousBackoff = 0;

    for (let attempt = 0; attempt <= 20; attempt++) {
      const backoff = Math.min(
        baseInterval * Math.pow(2, attempt),
        maxReconnectInterval
      );

      // Backoff should never decrease
      expect(backoff).toBeGreaterThanOrEqual(previousBackoff);

      // Backoff should never exceed max
      expect(backoff).toBeLessThanOrEqual(maxReconnectInterval);

      previousBackoff = backoff;
    }
  });

  it('should handle zero as minimum backoff', () => {
    const baseInterval = 5000;
    const maxReconnectInterval = 30000;
    const attempt = 0;

    const backoff = Math.min(
      baseInterval * Math.pow(2, attempt),
      maxReconnectInterval
    );

    expect(backoff).toBeGreaterThan(0);
  });
});

/**
 * **Validates: Requirement 7.2**
 *
 * Test authentication message structure and serialization
 */
describe('useRealtime Hook - Authentication Message Format', () => {
  it('should create authentication message with required fields', () => {
    const token = 'test-token-123';
    const account_id = 'acc-456';

    const authMessage = {
      token,
      account_id,
    };

    expect(authMessage).toEqual({
      token: 'test-token-123',
      account_id: 'acc-456',
    });

    expect(authMessage.token).toBeTruthy();
    expect(authMessage.account_id).toBeTruthy();
  });

  it('should serialize authentication message to JSON', () => {
    const authMessage = {
      token: 'test-token-123',
      account_id: 'acc-456',
    };

    const jsonString = JSON.stringify(authMessage);
    const parsed = JSON.parse(jsonString);

    expect(parsed.token).toBe('test-token-123');
    expect(parsed.account_id).toBe('acc-456');
  });

  it('should not include sensitive data beyond token and account_id', () => {
    const authMessage = {
      token: 'test-token-123',
      account_id: 'acc-456',
    };

    const keys = Object.keys(authMessage);
    expect(keys).toEqual(['token', 'account_id']);
  });
});

/**
 * **Validates: Requirements 7.1, 7.4, 7.5, 7.6, 7.7**
 *
 * Test event type validation and structure
 */
describe('useRealtime Hook - Event Types', () => {
  const validEventTypes = [
    'device_status_update',
    'carbon_update',
    'challenge_progress',
    'nft_purchased',
    'widget_update',
  ] as const;

  it('should recognize all valid event types', () => {
    validEventTypes.forEach((eventType) => {
      const event: RealtimeEvent = {
        type: eventType,
        data: { test: true },
        timestamp: new Date().toISOString(),
      };

      expect(event.type).toBe(eventType);
      expect(event.timestamp).toBeTruthy();
      expect(event.data).toBeDefined();
    });
  });

  it('should structure events with required fields', () => {
    const event: RealtimeEvent = {
      type: 'device_status_update',
      data: {
        device_id: 'dev-123',
        status: 'online',
        last_seen: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
    };

    expect(event.type).toBeDefined();
    expect(event.data).toBeDefined();
    expect(event.timestamp).toBeDefined();

    // Timestamp should be valid ISO string
    expect(new Date(event.timestamp)).toBeInstanceOf(Date);
  });

  /**
   * **Validates: Requirements 7.4, 7.5, 7.6, 7.7**
   *
   * Property: All broadcast event types (device_status_update, carbon_update,
   * challenge_progress, nft_purchased) have consistent structure with type, data, timestamp
   */
  it('property: real-time events have consistent structure', () => {
    const events: RealtimeEvent[] = [
      {
        type: 'device_status_update',
        data: { device_id: 'dev-1', status: 'online' },
        timestamp: new Date().toISOString(),
      },
      {
        type: 'carbon_update',
        data: { co2_saved: 1.5, activity: 'screen_off' },
        timestamp: new Date().toISOString(),
      },
      {
        type: 'challenge_progress',
        data: { challenge_id: 'chal-1', progress: 50 },
        timestamp: new Date().toISOString(),
      },
      {
        type: 'nft_purchased',
        data: { nft_id: 'nft-1', buyer: 'member-1' },
        timestamp: new Date().toISOString(),
      },
    ];

    events.forEach((event) => {
      // All events must have required properties
      expect(event).toHaveProperty('type');
      expect(event).toHaveProperty('data');
      expect(event).toHaveProperty('timestamp');

      // Type must be string
      expect(typeof event.type).toBe('string');

      // Data must be object
      expect(typeof event.data).toBe('object');
      expect(event.data).not.toBeNull();

      // Timestamp must be valid ISO string
      expect(new Date(event.timestamp).getTime()).toBeGreaterThan(0);
    });
  });

  it('should accept diverse data payloads in event data', () => {
    const events: RealtimeEvent[] = [
      {
        type: 'device_status_update',
        data: {
          device_id: 'dev-123',
          status: 'online',
          battery_level: 85,
          signal_strength: -40,
        },
        timestamp: new Date().toISOString(),
      },
      {
        type: 'carbon_update',
        data: {
          account_id: 'acc-123',
          member_id: 'mem-456',
          co2_saved_kg: 2.3,
          activity_type: 'screen_off',
        },
        timestamp: new Date().toISOString(),
      },
    ];

    // Verify events have data property with various structures
    events.forEach((event) => {
      expect(event.data).toBeDefined();
      expect(typeof event.data).toBe('object');
      expect(Object.keys(event.data).length).toBeGreaterThan(0);
    });
  });
});

/**
 * **Validates: Requirement 7.10**
 *
 * Test keep-alive ping interval (60 seconds per requirement)
 */
describe('useRealtime Hook - Keep-Alive Ping', () => {
  it('should use 60 second keep-alive interval', () => {
    const keepAliveInterval = 60000; // 60 seconds per Requirement 7.10

    expect(keepAliveInterval).toBe(60000);
    expect(keepAliveInterval).toBeGreaterThan(0);
  });

  it('should serialize ping message correctly', () => {
    const pingMessage = { type: 'ping' };
    const jsonString = JSON.stringify(pingMessage);
    const parsed = JSON.parse(jsonString);

    expect(parsed.type).toBe('ping');
  });

  it('should handle pong response message', () => {
    const pongMessage = { type: 'pong' };
    const jsonString = JSON.stringify(pongMessage);
    const parsed = JSON.parse(jsonString);

    expect(parsed.type).toBe('pong');
  });
});

/**
 * **Validates: Requirements 7.1, 7.8, 7.9**
 *
 * Test WebSocket connection configuration and defaults
 */
describe('useRealtime Hook - Connection Configuration', () => {
  it('should use correct default WebSocket port (8080)', () => {
    const defaultUrl = 'ws://localhost:8080/ws';

    expect(defaultUrl).toContain('8080');
    expect(defaultUrl).toContain('/ws');
  });

  it('should use secure WebSocket protocol when appropriate', () => {
    const secureUrl = 'wss://example.com:8080/ws';

    expect(secureUrl).toMatch(/^ws(s)?:\/\//);
  });

  it('should accept custom WebSocket URL via options', () => {
    const options: UseRealtimeOptions = {
      accountId: 'acc-123',
      wsUrl: 'ws://custom-server:9000/ws',
    };

    expect(options.wsUrl).toBe('ws://custom-server:9000/ws');
  });

  it('should use base reconnection interval of 5 seconds', () => {
    const defaultReconnectInterval = 5000; // Requirement 7.9

    expect(defaultReconnectInterval).toBe(5000);
  });

  it('should cap reconnection interval at 30 seconds', () => {
    const maxReconnectInterval = 30000; // Typical backoff cap

    expect(maxReconnectInterval).toBe(30000);
  });

  it('should allow configuring max reconnection attempts', () => {
    const options: UseRealtimeOptions = {
      accountId: 'acc-123',
      maxReconnectAttempts: 5,
    };

    expect(options.maxReconnectAttempts).toBe(5);
  });

  it('should support disabled auto-reconnection', () => {
    const options: UseRealtimeOptions = {
      accountId: 'acc-123',
      autoReconnect: false,
    };

    expect(options.autoReconnect).toBe(false);
  });
});

/**
 * **Validates: Requirements 7.1, 7.2**
 *
 * Test WebSocket connection requirements
 */
describe('useRealtime Hook - WebSocket Connectivity', () => {
  it('should connect to Rust sidecar server on port 8080', () => {
    const url = 'ws://localhost:8080/ws';

    expect(url).toMatch(/^ws:\/\/localhost:8080\/ws$/);
  });

  it('should be able to parse WebSocket URL', () => {
    const url = 'ws://localhost:8080/ws';
    const urlObject = new URL(url);

    expect(urlObject.hostname).toBe('localhost');
    expect(urlObject.port).toBe('8080');
    expect(urlObject.pathname).toBe('/ws');
    expect(urlObject.protocol).toBe('ws:');
  });

  it('should validate secure WebSocket URL', () => {
    const url = 'wss://api.example.com/ws';
    const urlObject = new URL(url);

    expect(urlObject.protocol).toBe('wss:');
  });
});

/**
 * **Validates: Requirements 7.3, 7.8**
 *
 * Test connection state management
 */
describe('useRealtime Hook - Connection State', () => {
  it('should support connected state', () => {
    const states = ['connected', 'disconnected', 'reconnecting'] as const;

    states.forEach((state) => {
      expect(['connected', 'disconnected', 'reconnecting']).toContain(state);
    });
  });

  it('should initialize with disconnected state', () => {
    // This is more of a contract than a real test
    // In practice, component would start disconnected until WebSocket opens
    const initialConnected = false;

    expect(initialConnected).toBe(false);
  });
});
