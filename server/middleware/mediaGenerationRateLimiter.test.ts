// @vitest-environment node

import express, { type Request } from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { imageGenerationRateLimiter, videoGenerationRateLimiter } from './rateLimiter.js';

const app = express();
app.use((req: Request, _res, next) => {
  const userId = req.header('x-test-user');
  if (userId) {
    (req as Request & { user?: { id: string } }).user = { id: userId };
  }
  next();
});
app.post('/image', imageGenerationRateLimiter, (_req, res) => res.sendStatus(200));
app.post('/video', videoGenerationRateLimiter, (_req, res) => res.sendStatus(200));

describe('media generation rate limiters', () => {
  it('limits image generation to five requests per minute per user', async () => {
    const userId = randomUUID();
    const statuses: number[] = [];

    for (let index = 0; index < 6; index += 1) {
      const response = await request(app).post('/image').set('x-test-user', userId);
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it('limits video generation to two requests per minute per user', async () => {
    const userId = randomUUID();
    const statuses: number[] = [];

    for (let index = 0; index < 3; index += 1) {
      const response = await request(app).post('/video').set('x-test-user', userId);
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 429]);
  });
});
