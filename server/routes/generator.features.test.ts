import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const mocks = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  generateApp: vi.fn(),
}));

vi.mock('../services/dbPool.js', () => ({
  pool: { query: mocks.poolQuery },
}));

vi.mock('../services/generatorEngine.js', () => ({
  GeneratorEngine: { generateApp: mocks.generateApp },
}));

vi.mock('../services/logger.js', () => ({
  logger: { info: vi.fn(), error: vi.fn() },
}));

import { generatorRouter } from './generator.ts';

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  Object.assign(req, { user: { id: 'test-user', role: 'admin' } });
  next();
});
app.use('/api/v1/generator', generatorRouter);

describe('Generator features persistence', () => {
  beforeEach(() => {
    mocks.poolQuery.mockReset().mockResolvedValue({ rows: [], rowCount: 1 });
    mocks.generateApp.mockReset().mockResolvedValue(new Map([['README.md', 'Generated app']]));
  });

  it.each([
    { description: 'non-empty feature arrays', features: ['screen_time_limits'] },
    { description: 'empty feature arrays', features: [] },
  ])('passes $description to GeneratorEngine correctly (testing mode - no DB persistence)', async ({ features }) => {
    const response = await request(app).post('/api/v1/generator/create-app').send({
      template: 'wellness',
      app_name: 'Test App',
      description: 'A test app',
      features,
      run_predictions: false,
      advanced_generation: false,
    });

    expect(response.status).toBe(200);
    // In testing mode, DB persistence is skipped
    expect(mocks.poolQuery).toHaveBeenCalledTimes(0);
    // Verify that generateApp was called with the correct features
    expect(mocks.generateApp).toHaveBeenCalledWith('wellness', expect.objectContaining({
      features,
    }));
  });
});