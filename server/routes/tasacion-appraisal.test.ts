/**
 * tasacion-appraisal.test.ts — Tests para API de Appraisal
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import express from 'express';
import appraisalRoutes from './tasacion-appraisal.js';

const app = express();
app.use(express.json());
app.use('/api/v1/tasacion/appraisal', appraisalRoutes);

describe('Tasacion Appraisal API', () => {
  describe('GET /catalog', () => {
    it('should return catalog without auth', async () => {
      const res = await request(app).get('/api/v1/tasacion/appraisal/catalog').expect(200);

      expect(res.body).toHaveProperty('endpoint');
      expect(res.body).toHaveProperty('scopes');
      expect(res.body.scopes).toHaveLength(4);
      expect(res.body.scopes[0].name).toBe('full');
    });
  });

  describe('POST /', () => {
    it('should require API key', async () => {
      const res = await request(app)
        .post('/api/v1/tasacion/appraisal')
        .send({ scope: 'full' })
        .expect(401);

      expect(res.body.error).toBe('unauthorized');
    });

    it('should validate request body', async () => {
      const res = await request(app)
        .post('/api/v1/tasacion/appraisal')
        .set('X-API-Key', 'fake-key')
        .send({ scope: 'invalid' })
        .expect(400);

      expect(res.body.error).toBe('invalid_request');
    });
  });
});
