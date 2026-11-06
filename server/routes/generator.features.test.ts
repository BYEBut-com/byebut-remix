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
  GeneratorEngine: {
    generateApp: mocks.generateApp,
    getSupportedCapabilityIds: () => [
      'auth_system',
      'crud_api',
      'realtime',
      'search',
      'notifications',
      'export_reports',
      'sentiment_tracking',
      'screen_time_analytics',
      'data_visualization',
      'rule_engine',
      'co2_tracking',
      'media_generation',
    ],
  },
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
    mocks.generateApp.mockReset().mockResolvedValue(
      new Map([
        ['README.md', 'Generated app'],
        ['app/page.tsx', ''],
        ['backend/src/index.ts', ''],
        ['backend/migrations/001_initial_schema.sql', ''],
      ])
    );
  });

  it.each([
    { description: 'non-empty feature arrays', features: ['screen_time_limits'] },
    { description: 'empty feature arrays', features: [] },
  ])(
    'passes $description to GeneratorEngine correctly (testing mode - no DB persistence)',
    async ({ features }) => {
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
      expect(mocks.generateApp).toHaveBeenCalledWith(
        'wellness',
        expect.objectContaining({
          features,
        })
      );
      expect(response.body.feature_generation.unsupported).toEqual(features);
    }
  );

  it('includes a truthful 15-stage workflow report in generated project output', async () => {
    const response = await request(app)
      .post('/api/v1/generator/create-app')
      .send({
        template: 'wellness',
        app_name: 'Education App',
        description: 'A project brief test',
        features: ['auth_system'],
        project_brief: {
          industry: 'Education',
          market: 'LATAM',
          business_model: 'Subscription',
          requirements: ['Course management'],
          user_stories: ['As a learner, I can see my courses'],
          acceptance_criteria: ['Only enrolled courses are visible'],
          architecture_notes: '',
          ux_notes: 'A simple dashboard',
          integrations: [],
          compliance_targets: ['GDPR'],
          launch_goals: ['Measure activation'],
        },
        run_predictions: false,
        advanced_generation: false,
      });

    expect(response.status).toBe(200);
    expect(response.body.workflow_report.stages).toHaveLength(15);
    expect(response.body.workflow_report.stages[4].status).toBe('generated');
    expect(response.body.workflow_report.stages[6].status).toBe('generated_not_run');
    expect(response.body.workflow_report.stages[13].status).toBe('not_implemented');
    expect(response.body.manifest.project_workflow).toHaveLength(15);
    expect(response.body.workflow_report.unsupported_feature_ids).toEqual([]);
    expect(response.body.feature_generation.unsupported).toEqual([]);
    expect(mocks.generateApp).toHaveBeenCalledWith(
      'wellness',
      expect.objectContaining({ features: ['auth_system'] })
    );
  });

  it('rejects malformed project briefs and capability IDs before generation', async () => {
    const response = await request(app)
      .post('/api/v1/generator/create-app')
      .send({
        template: 'wellness',
        app_name: 'Invalid App',
        description: 'Invalid input',
        features: ['../unsafe'],
        project_brief: { industry: 'Education' },
      });

    expect(response.status).toBe(400);
    expect(mocks.generateApp).not.toHaveBeenCalled();
  });
});
