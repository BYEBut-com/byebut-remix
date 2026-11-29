// @vitest-environment node

import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requestPredictionSidecar: vi.fn(),
}));

vi.mock('../services/predictionSidecar.js', () => ({
  requestPredictionSidecar: mocks.requestPredictionSidecar,
  getPredictionSidecarUrls: vi.fn(() => ['http://localhost:8087']),
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  extractJWT: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  authenticateUser: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import predictionLearningRouter from './prediction-learning.js';

describe('Prediction Learning Routes Integration (Express mock)', () => {
  let app: express.Express;

  beforeEach(() => {
    vi.clearAllMocks();
    app = express();
    app.use(express.json());
    app.use('/api/v1/predictions', predictionLearningRouter);
  });

  describe('POST /api/v1/predictions/feedback', () => {
    // Contrato actual (prediction-learning.ts): coexisten dos formas —
    // loop completo (prediction_id + predicted/actual) y feedback ligero
    // sin prediction_id. 400 solo cuando NO hay ningún campo observable.
    it('returns 400 when no observable feedback field is present', async () => {
      const response = await request(app).post('/api/v1/predictions/feedback').send({
        domain: 'security',
      });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: 'Missing required fields' });
      expect(mocks.requestPredictionSidecar).not.toHaveBeenCalled();
    });

    it('forwards lightweight feedback without prediction_id, normalized for the sidecar', async () => {
      const mockSidecarResponse = {
        success: true,
        registered: true,
        domain: 'engine:innovation',
      };
      mocks.requestPredictionSidecar.mockResolvedValueOnce(mockSidecarResponse);

      const response = await request(app).post('/api/v1/predictions/feedback').send({
        engine: 'innovation',
        was_helpful: true,
        actual_impact: 0.5,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockSidecarResponse);
      expect(mocks.requestPredictionSidecar).toHaveBeenCalledWith(
        'post',
        '/api/v1/predictions/feedback',
        expect.objectContaining({
          was_successful: true,
          domain: 'engine:innovation',
          actual_impact: 0.5,
        }),
        1500
      );
    });

    it('returns 200 with has_sufficient_data when body is valid', async () => {
      const mockSidecarResponse = {
        success: true,
        accuracy: 0.88,
        has_sufficient_data: true,
        domain: 'security',
        timestamp: '2026-10-25T06:00:00.000Z',
      };
      mocks.requestPredictionSidecar.mockResolvedValueOnce(mockSidecarResponse);

      const response = await request(app).post('/api/v1/predictions/feedback').send({
        prediction_id: 'pred-abc-123',
        domain: 'security',
        predicted_impact: 0.8,
        actual_impact: 0.85,
        confidence_pct: 90,
        was_successful: true,
      });

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockSidecarResponse);
      expect(mocks.requestPredictionSidecar).toHaveBeenCalledWith(
        'post',
        '/api/v1/predictions/feedback',
        expect.objectContaining({
          prediction_id: 'pred-abc-123',
          domain: 'security',
          predicted_impact: 0.8,
          actual_impact: 0.85,
        }),
        1500
      );
    });
  });

  describe('GET /api/v1/predictions/metrics', () => {
    it('returns overall_accuracy null when no feedback data exists', async () => {
      const mockSidecarMetricsNoData = {
        overall_accuracy: null,
        has_sufficient_data: false,
        total_sample_count: 0,
        note: 'overall_accuracy is weighted by domain sample count; null when no feedback registered',
        feedback_history_size: 0,
        domains: [],
        thresholds: {
          confidence_min: 0.55,
        },
      };
      mocks.requestPredictionSidecar.mockResolvedValueOnce(mockSidecarMetricsNoData);

      const response = await request(app).get('/api/v1/predictions/metrics');

      expect(response.status).toBe(200);
      expect(response.body.overall_accuracy).toBeNull();
      expect(response.body.has_sufficient_data).toBe(false);
      expect(response.body.total_sample_count).toBe(0);
      expect(mocks.requestPredictionSidecar).toHaveBeenCalledWith(
        'get',
        '/api/v1/predictions/metrics',
        undefined,
        1500
      );
    });

    it('returns 500 when prediction sidecar request fails', async () => {
      mocks.requestPredictionSidecar.mockRejectedValueOnce(new Error('Connection refused'));

      const response = await request(app).get('/api/v1/predictions/metrics');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: 'Failed to get metrics' });
    });
  });

  describe('POST /api/v1/predictions/messaging/publish', () => {
    it('returns 400 when topic is missing', async () => {
      const response = await request(app)
        .post('/api/v1/predictions/messaging/publish')
        .send({ payload: { key: 'val' } });
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('topic');
    });

    it('forwards publish request to sidecar', async () => {
      mocks.requestPredictionSidecar.mockResolvedValueOnce({
        status: 'published',
        message_id: 'msg-abc',
      });

      const response = await request(app)
        .post('/api/v1/predictions/messaging/publish')
        .send({ topic: 'test.topic', payload: { action: 'ping' } });

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('published');
      expect(mocks.requestPredictionSidecar).toHaveBeenCalledWith(
        'post',
        '/api/v1/messaging/publish',
        { topic: 'test.topic', payload: { action: 'ping' }, sender: undefined },
        1500
      );
    });
  });

  describe('GET /api/v1/predictions/state/get', () => {
    it('returns 400 when key query parameter is missing', async () => {
      const response = await request(app).get('/api/v1/predictions/state/get');
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('key');
    });

    it('returns value from sidecar', async () => {
      mocks.requestPredictionSidecar.mockResolvedValueOnce({
        key: 'global_counter',
        value: 42,
        found: true,
      });

      const response = await request(app)
        .get('/api/v1/predictions/state/get')
        .query({ key: 'global_counter' });

      expect(response.status).toBe(200);
      expect(response.body.found).toBe(true);
      expect(response.body.value).toBe(42);
      expect(mocks.requestPredictionSidecar).toHaveBeenCalledWith(
        'get',
        '/api/v1/state/get?key=global_counter',
        undefined,
        1000
      );
    });
  });
});
