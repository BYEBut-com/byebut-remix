/**
 * Tests for POST /broadcast endpoint
 *
 * Task: 3.23 Create broadcast endpoint for Express
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §7.1 WebSocket Server
 * Requirements: 7.4-7.7
 *
 * Validates:
 *  - Route accepts valid event types and account_id
 *  - Rejects invalid payloads (400)
 *  - Rejects unauthorized requests (401) when secret is set
 *  - Returns 503 when sidecar is unreachable
 *  - Returns 200 on success
 *  - Forwards correctly to Rust sidecar via HTTP POST
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express, { Express } from 'express';
import broadcastRouter from './broadcast.js';

describe('POST /broadcast', () => {
  let app: Express;
  let originalEnv: Record<string, string | undefined>;

  beforeEach(async () => {
    // Save original env vars
    originalEnv = {
      INTERNAL_BROADCAST_SECRET: process.env.INTERNAL_BROADCAST_SECRET,
      RUST_WS_URL: process.env.RUST_WS_URL,
      RUST_WS_UPSTREAM_URL: process.env.RUST_WS_UPSTREAM_URL,
      RUST_SIDECAR_URL: process.env.RUST_SIDECAR_URL,
      NODE_ENV: process.env.NODE_ENV,
    };

    // Clean env vars for test
    delete (process.env as any).INTERNAL_BROADCAST_SECRET;
    delete (process.env as any).RUST_WS_URL;
    delete (process.env as any).RUST_WS_UPSTREAM_URL;
    delete (process.env as any).RUST_SIDECAR_URL;

    // Setup fresh Express app
    app = express();
    app.use(express.json());
    app.use('/broadcast', broadcastRouter);

    // Mock fetch globally
    global.fetch = vi.fn();
  });

  afterEach(() => {
    // Restore env vars
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) {
        delete (process.env as any)[key];
      } else {
        process.env[key] = value;
      }
    });
    vi.clearAllMocks();
  });

  describe('Validation', () => {
    it('should accept valid broadcast request', async () => {
      delete (process.env as any).INTERNAL_BROADCAST_SECRET;
      process.env.RUST_SIDECAR_URL = 'http://localhost:8080';

      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
      global.fetch = mockFetch;

      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      // /broadcast lives on the Axum ws-server (:8085), NOT the actix sidecar (:8080)
      expect(mockFetch).toHaveBeenCalledWith('http://localhost:8085/broadcast', expect.any(Object));
    });

    it('should reject invalid account_id (not UUID)', async () => {
      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: 'not-a-uuid',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
      expect(response.body.details).toBeDefined();
      expect(response.body.details[0].path).toContain('account_id');
    });

    it('should reject invalid event_type', async () => {
      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'InvalidEventType',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
      expect(response.body.details).toBeDefined();
      expect(response.body.details[0].path).toContain('event_type');
    });

    it('should reject missing payload', async () => {
      const response = await request(app).post('/broadcast').send({
        account_id: '123e4567-e89b-12d3-a456-426614174000',
        event_type: 'CarbonUpdate',
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Bad Request');
    });

    it('should accept all valid event types', async () => {
      delete (process.env as any).INTERNAL_BROADCAST_SECRET;
      process.env.RUST_SIDECAR_URL = 'http://localhost:8080';

      const validEventTypes = [
        'DeviceStatusUpdate',
        'CarbonUpdate',
        'ChallengeProgress',
        'NFTPurchased',
        'WidgetDataUpdate',
      ];

      global.fetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));

      for (const eventType of validEventTypes) {
        const response = await request(app)
          .post('/broadcast')
          .send({
            account_id: '123e4567-e89b-12d3-a456-426614174000',
            event_type: eventType,
            payload: { test: true },
          });

        expect(response.status, `Failed for event_type: ${eventType}`).toBe(200);
        expect(response.body.success).toBe(true);
      }
    });
  });

  describe('Authentication', () => {
    it('should skip auth check when INTERNAL_BROADCAST_SECRET is not set', async () => {
      delete (process.env as any).INTERNAL_BROADCAST_SECRET;
      process.env.RUST_SIDECAR_URL = 'http://localhost:8080';

      global.fetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));

      const response = await request(app).post('/broadcast').send({
        account_id: '123e4567-e89b-12d3-a456-426614174000',
        event_type: 'CarbonUpdate',
        payload: {},
      });

      expect(response.status).toBe(200);
    });

    it('should reject request with missing secret when INTERNAL_BROADCAST_SECRET is set', async () => {
      process.env.INTERNAL_BROADCAST_SECRET = 'test-secret-123';

      const response = await request(app).post('/broadcast').send({
        account_id: '123e4567-e89b-12d3-a456-426614174000',
        event_type: 'CarbonUpdate',
        payload: {},
      });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Unauthorized');
      expect(response.body.message).toContain('x-internal-broadcast-secret');
    });

    it('should reject request with invalid secret', async () => {
      process.env.INTERNAL_BROADCAST_SECRET = 'test-secret-123';

      const response = await request(app)
        .post('/broadcast')
        .set('x-internal-broadcast-secret', 'wrong-secret')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: {},
        });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Unauthorized');
    });

    it('should accept request with correct secret', async () => {
      process.env.INTERNAL_BROADCAST_SECRET = 'test-secret-123';
      process.env.RUST_SIDECAR_URL = 'http://localhost:8080';

      global.fetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));

      const response = await request(app)
        .post('/broadcast')
        .set('x-internal-broadcast-secret', 'test-secret-123')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: {},
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Sidecar Communication', () => {
    beforeEach(() => {
      delete (process.env as any).INTERNAL_BROADCAST_SECRET;
      process.env.RUST_SIDECAR_URL = 'http://localhost:8080';
    });

    it('should return 503 when sidecar is unreachable (ECONNREFUSED)', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('fetch failed: ECONNREFUSED'));

      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(503);
      expect(response.body.error).toBe('Service Unavailable');
      expect(response.body.message).toContain('WebSocket server unavailable');
    });

    it('should return 503 when sidecar request times out', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('AbortError: The operation was aborted.'));

      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(503);
      expect(response.body.error).toBe('Service Unavailable');
    });

    it('should return 503 when sidecar returns error status', async () => {
      global.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Internal error' }), {
          status: 500,
        })
      );

      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(503);
      expect(response.body.error).toBe('Service Unavailable');
      expect(response.body.detail).toContain('500');
    });

    it('should forward correct payload to sidecar', async () => {
      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
      global.fetch = mockFetch;

      await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5, device_id: 'dev-123' },
        });

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:8085/broadcast',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const callArgs = mockFetch.mock.calls[0];
      const body = JSON.parse(callArgs[1].body);
      expect(body.account_id).toBe('123e4567-e89b-12d3-a456-426614174000');
      // El sidecar Rust espera serde adjacently tagged: {type, payload}
      expect(body.event.type).toBe('CarbonUpdate');
      expect(body.event.payload.co2_saved_kg).toBe(1.5);
      expect(body.event.payload.device_id).toBe('dev-123');
    });

    it('should use RUST_WS_URL from env', async () => {
      // RUST_WS_SIDECAR_URL is resolved at module load — re-import with env set
      process.env.RUST_WS_URL = 'http://custom-ws:9000';
      vi.resetModules();
      const { default: freshRouter } = await import('./broadcast.js');

      const freshApp = express();
      freshApp.use(express.json());
      freshApp.use('/broadcast', freshRouter);

      const mockFetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
      global.fetch = mockFetch;

      await request(freshApp).post('/broadcast').send({
        account_id: '123e4567-e89b-12d3-a456-426614174000',
        event_type: 'CarbonUpdate',
        payload: {},
      });

      expect(mockFetch).toHaveBeenCalledWith('http://custom-ws:9000/broadcast', expect.any(Object));
    });
  });

  describe('Response Format', () => {
    beforeEach(() => {
      // Ensure no secret is set for these tests
      delete (process.env as any).INTERNAL_BROADCAST_SECRET;
      process.env.RUST_SIDECAR_URL = 'http://localhost:8080';
      global.fetch = vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    });

    it('should return 200 with success payload on success', async () => {
      const response = await request(app)
        .post('/broadcast')
        .send({
          account_id: '123e4567-e89b-12d3-a456-426614174000',
          event_type: 'CarbonUpdate',
          payload: { co2_saved_kg: 1.5 },
        });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        account_id: '123e4567-e89b-12d3-a456-426614174000',
        event_type: 'CarbonUpdate',
      });
    });

    it('should return 400 with validation error details', async () => {
      const response = await request(app).post('/broadcast').send({
        account_id: 'invalid',
        event_type: 'InvalidType',
        payload: undefined,
      });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        error: 'Bad Request',
        message: 'Invalid request payload',
      });
      expect(Array.isArray(response.body.details)).toBe(true);
      expect(response.body.details.length).toBeGreaterThan(0);
      expect(response.body.details[0]).toHaveProperty('path');
      expect(response.body.details[0]).toHaveProperty('message');
    });
  });
});
