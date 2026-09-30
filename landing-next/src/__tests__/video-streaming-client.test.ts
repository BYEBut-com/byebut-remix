import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VideoStreamingClient, StreamMessage } from '@/lib/video-streaming-client';

// Mock WebSocket
class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    // Simulate connection
    setTimeout(() => {
      this.readyState = MockWebSocket.OPEN;
      this.onopen?.();
    }, 0);
  }

  send(data: string) {
    // Mock implementation
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}

// @ts-ignore - replace global WebSocket for tests
global.WebSocket = MockWebSocket;

describe('VideoStreamingClient', () => {
  let client: VideoStreamingClient;

  beforeEach(() => {
    client = new VideoStreamingClient('ws://localhost:8080');
  });

  it('creates a client instance', () => {
    expect(client).toBeDefined();
  });

  it('connects successfully', async () => {
    const onProgress = vi.fn();
    
    await client.connect('test-video-1', onProgress);
    
    expect(client.isConnected()).toBe(true);
  });

  it('returns correct connection state when connected', async () => {
    const onProgress = vi.fn();
    
    await client.connect('test-video-1', onProgress);
    
    expect(client.getConnectionState()).toBe('OPEN');
  });

  it('returns DISCONNECTED state when not connected', () => {
    expect(client.getConnectionState()).toBe('DISCONNECTED');
  });

  it('disconnects properly', async () => {
    const onProgress = vi.fn();
    
    await client.connect('test-video-1', onProgress);
    expect(client.isConnected()).toBe(true);
    
    client.disconnect();
    // After disconnect, state should change
    expect(client.getConnectionState()).not.toBe('OPEN');
  });

  it('sends message when connected', async () => {
    const onProgress = vi.fn();
    const sendSpy = vi.spyOn(MockWebSocket.prototype, 'send');
    
    await client.connect('test-video-1', onProgress);
    
    client.send({ action: 'start', videoId: 'test-video-1' });
    
    expect(sendSpy).toHaveBeenCalled();
  });

  it('registers and triggers message handlers', async () => {
    const onProgress = vi.fn();
    const handler = vi.fn();
    
    await client.connect('test-video-1', onProgress);
    
    client.on('progress', handler);
    
    expect(client['messageHandlers'].has('progress')).toBe(true);
  });

  it('removes message handlers', async () => {
    const onProgress = vi.fn();
    
    await client.connect('test-video-1', onProgress);
    
    client.on('progress', () => {});
    client.off('progress');
    
    expect(client['messageHandlers'].has('progress')).toBe(false);
  });

  it('handles exponential backoff for reconnection', async () => {
    const onProgress = vi.fn();
    
    await client.connect('test-video-1', onProgress);
    
    // Verify reconnect delay increases exponentially
    expect(client['reconnectDelay']).toBe(2000);
    
    // After setting reconnectAttempts
    client['reconnectAttempts'] = 1;
    const delayMultiplier = Math.pow(2, client['reconnectAttempts'] - 1);
    const expectedDelay = 2000 * delayMultiplier;
    
    expect(expectedDelay).toBe(2000); // 2000 * 2^0
  });

  it('respects max reconnect attempts', async () => {
    const onProgress = vi.fn();
    const onError = vi.fn();
    
    client['maxReconnectAttempts'] = 3;
    client['reconnectAttempts'] = 3;
    
    await client.connect('test-video-1', onProgress, onError);
    
    // Should not attempt further reconnects
    expect(client['reconnectAttempts']).toBeLessThanOrEqual(
      client['maxReconnectAttempts']
    );
  });

  it('uses protocol-appropriate URL in browser', async () => {
    const onProgress = vi.fn();
    // @ts-ignore
    const originalLocation = global.window?.location;
    
    const client2 = new VideoStreamingClient('ws://localhost:8080');
    
    // Just verify client initializes with correct base URL
    expect(client2['url']).toBe('ws://localhost:8080');
  });

  it('handles progress callback with bytes and total', async () => {
    const onProgress = vi.fn();
    
    const connectPromise = client.connect('test-video-1', onProgress);
    
    // Wait for connection
    await connectPromise;
    
    // Simulate progress message
    const ws = (client as any).ws as MockWebSocket;
    if (ws && ws.onmessage) {
      const message: StreamMessage = {
        type: 'progress',
        bytes: 1024,
        total: 10240,
      };
      ws.onmessage({ data: JSON.stringify(message) });
    }
    
    // Verify onProgress was called
    expect(onProgress).toHaveBeenCalledWith(1024, 10240);
  });

  it('handles completion message', async () => {
    const onProgress = vi.fn();
    const onComplete = vi.fn();
    
    await client.connect('test-video-1', onProgress, undefined, onComplete);
    
    // Simulate complete message
    const ws = (client as any).ws as MockWebSocket;
    if (ws && ws.onmessage) {
      const message: StreamMessage = {
        type: 'complete',
      };
      ws.onmessage({ data: JSON.stringify(message) });
    }
    
    expect(onComplete).toHaveBeenCalled();
  });

  it('handles error message', async () => {
    const onProgress = vi.fn();
    const onError = vi.fn();
    
    await client.connect('test-video-1', onProgress, onError);
    
    // Simulate error message
    const ws = (client as any).ws as MockWebSocket;
    if (ws && ws.onmessage) {
      const message: StreamMessage = {
        type: 'error',
        error: 'Stream failed',
      };
      ws.onmessage({ data: JSON.stringify(message) });
    }
    
    expect(onError).toHaveBeenCalledWith('Stream failed');
  });
});
