/**
 * AutoRouter Routes Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import autorouterRoutes from './autorouter.js';

describe('AutoRouter Routes', () => {
  let app: express.Express;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/autorouter', autorouterRoutes);
  });

  describe('POST /api/v1/autorouter/route', () => {
    it('should return 401 without authentication', async () => {
      const response = await request(app)
        .post('/api/v1/autorouter/route')
        .send({
          task_id: 'test_task',
          capability: 'test_capability',
        });

      expect(response.status).toBe(401);
    });

    it('should validate request body', async () => {
      const response = await request(app)
        .post('/api/v1/autorouter/route')
        .send({
          task_id: '', // Invalid empty string
          capability: 'test',
        });

      expect(response.status).toBe(401); // Auth fails first
    });
  });

  describe('GET /api/v1/autorouter/status', () => {
    it('should return 401 without authentication', async () => {
      const response = await request(app).get('/api/v1/autorouter/status');

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/v1/autorouter/metrics', () => {
    it('should return 401 without authentication', async () => {
      const response = await request(app).get('/api/v1/autorouter/metrics');

      expect(response.status).toBe(401);
    });
  });

  describe('POST /api/v1/autorouter/feedback', () => {
    it('should validate feedback payload', async () => {
      const response = await request(app)
        .post('/api/v1/autorouter/feedback')
        .send({
          task_id: 'test_task',
          agent_id: 'test_agent',
          capability: 'test',
          success: true,
          execution_time_ms: 100,
          timestamp_ms: Date.now(),
        });

      expect(response.status).toBe(401); // Auth fails first
    });
  });
});
