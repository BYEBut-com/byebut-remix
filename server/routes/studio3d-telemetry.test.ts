/**
 * Tests para Studio 3D Telemetry
 *
 * Verifica:
 * - Eventos válidos son registrados
 * - Telemetría anónima sin user_id
 * - Batch send funciona
 * - Offline queue persiste
 */

import request from 'supertest';
import express from 'express';
import { studio3dTelemetryRouter } from './studio3d-telemetry';

const app = express();
app.use(express.json());
app.use('/api/v1/telemetry', studio3dTelemetryRouter);

describe('Studio 3D Telemetry', () => {
  describe('POST /api/v1/telemetry/studio-3d', () => {
    it('should accept valid telemetry events', async () => {
      const sessionId = crypto.getRandomUUID();
      const events = [
        {
          session_id: sessionId,
          event_type: 'studio_3d_session_start',
          timestamp: new Date().toISOString(),
          metadata: {
            browser: 'Chrome',
            screen_resolution: '1920x1080',
          },
        },
      ];

      const response = await request(app).post('/api/v1/telemetry/studio-3d').send(events);

      expect(response.status).toBe(202);
      expect(response.body.accepted).toBe(1);
    });

    it('should handle anonymous users (null user_id)', async () => {
      const sessionId = crypto.getRandomUUID();
      const events = [
        {
          session_id: sessionId,
          event_type: 'studio_3d_prompt_submitted',
          user_id: null,
          timestamp: new Date().toISOString(),
          metadata: {
            viewport_width: 1024,
            viewport_height: 768,
          },
        },
      ];

      const response = await request(app).post('/api/v1/telemetry/studio-3d').send(events);

      expect(response.status).toBe(202);
      expect(response.body.accepted).toBe(1);
    });

    it('should track model generation success', async () => {
      const sessionId = crypto.getRandomUUID();
      const events = [
        {
          session_id: sessionId,
          event_type: 'studio_3d_model_generated',
          timestamp: new Date().toISOString(),
          metadata: {
            success: true,
            duration_ms: 2500,
          },
        },
        {
          session_id: sessionId,
          event_type: 'studio_3d_model_generated',
          timestamp: new Date().toISOString(),
          metadata: {
            success: false,
            error_type: 'PROMPT_INVALID',
          },
        },
      ];

      const response = await request(app).post('/api/v1/telemetry/studio-3d').send(events);

      expect(response.status).toBe(202);
      expect(response.body.accepted).toBe(2);
    });

    it('should track exports by format', async () => {
      const sessionId = crypto.getRandomUUID();
      const events = [
        {
          session_id: sessionId,
          event_type: 'studio_3d_export',
          timestamp: new Date().toISOString(),
          metadata: {
            format: 'STEP',
            file_size_kb: 256,
          },
        },
        {
          session_id: sessionId,
          event_type: 'studio_3d_export',
          timestamp: new Date().toISOString(),
          metadata: {
            format: 'STL',
            file_size_kb: 512,
          },
        },
      ];

      const response = await request(app).post('/api/v1/telemetry/studio-3d').send(events);

      expect(response.status).toBe(202);
      expect(response.body.accepted).toBe(2);
    });

    it('should track tool usage', async () => {
      const sessionId = crypto.getRandomUUID();
      const events = [
        {
          session_id: sessionId,
          event_type: 'studio_3d_tool_used',
          timestamp: new Date().toISOString(),
          metadata: {
            tool_name: 'move',
          },
        },
        {
          session_id: sessionId,
          event_type: 'studio_3d_tool_used',
          timestamp: new Date().toISOString(),
          metadata: {
            tool_name: 'rotate',
          },
        },
      ];

      const response = await request(app).post('/api/v1/telemetry/studio-3d').send(events);

      expect(response.status).toBe(202);
      expect(response.body.accepted).toBe(2);
    });

    it('should track errors', async () => {
      const sessionId = crypto.getRandomUUID();
      const events = [
        {
          session_id: sessionId,
          event_type: 'studio_3d_error',
          timestamp: new Date().toISOString(),
          metadata: {
            error_type: 'EXPORT_FAILED',
            error_message: 'Invalid format for export',
          },
        },
      ];

      const response = await request(app).post('/api/v1/telemetry/studio-3d').send(events);

      expect(response.status).toBe(202);
      expect(response.body.accepted).toBe(1);
    });

    it('should reject empty events array', async () => {
      const response = await request(app).post('/api/v1/telemetry/studio-3d').send([]);

      expect(response.status).toBe(400);
      expect(response.body.error).toBeDefined();
    });

    it('should reject invalid event structure', async () => {
      const response = await request(app)
        .post('/api/v1/telemetry/studio-3d')
        .send([
          {
            session_id: 'invalid-uuid',
            event_type: 'invalid_event_type',
            timestamp: 'invalid-date',
          },
        ]);

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/v1/telemetry/studio-3d/status', () => {
    it('should return telemetry statistics', async () => {
      const response = await request(app).get('/api/v1/telemetry/studio-3d/status');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('total_events');
      expect(response.body).toHaveProperty('total_sessions');
      expect(response.body).toHaveProperty('logged_in_users');
      expect(response.body).toHaveProperty('events_24h');
    });
  });
});
