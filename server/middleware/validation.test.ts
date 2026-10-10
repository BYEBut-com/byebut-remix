import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { rules, validateBody, validateParams, validateQuery } from './validation.js';

const app = express();
app.use(express.json());
app.post(
  '/validated',
  validateBody([rules.string('period', true, 7, 20), rules.enum('region', ['US', 'EU'], true)]),
  (req, res) => res.json(req.body)
);
app.get(
  '/validated-query',
  validateQuery([rules.string('sort', true)]),
  (req, res) => res.json(req.query)
);
app.get(
  '/validated-params/:id',
  validateParams([rules.string('id', true, 1, 128)]),
  (req, res) => res.json(req.params)
);

describe('validateBody with rule arrays', () => {
  it('preserves fields declared by combined rules', async () => {
    const response = await request(app)
      .post('/validated')
      .send({ period: '2026-Q3', region: 'US', ignored: true });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ period: '2026-Q3', region: 'US' });
  });

  it('rejects missing required fields', async () => {
    const response = await request(app).post('/validated').send({ region: 'US' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('VALIDATION_ERROR');
  });

  it('preserves fields declared by query rules', async () => {
    const response = await request(app).get('/validated-query?sort=recent');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ sort: 'recent' });
  });

  it('preserves fields declared by parameter rules', async () => {
    const response = await request(app).get('/validated-params/device-123');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: 'device-123' });
  });
});