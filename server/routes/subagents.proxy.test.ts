import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  request: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    create: mocks.create,
  },
}));

async function createApp() {
  vi.resetModules();
  const { default: subagentsRouter } = await import('./subagents.js');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/subagents', subagentsRouter);
  return app;
}

describe('Subagents proxy contract', () => {
  beforeEach(() => {
    mocks.request.mockReset();
    mocks.create.mockReset().mockReturnValue({ request: mocks.request });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('preserves the Rust 501 response and does not claim that a task was cancelled', async () => {
    mocks.request.mockRejectedValue({
      response: {
        status: 501,
        data: {
          success: false,
          error: 'Autonomous task execution is not implemented.',
          error_code: 'AUTONOMOUS_EXECUTION_NOT_IMPLEMENTED',
        },
      },
    });
    const app = await createApp();

    const execution = await request(app).post('/api/v1/subagents/execute').send({
      task_type: 'test',
    });
    const cancellation = await request(app)
      .post('/api/v1/subagents/task-123/cancel')
      .send({});

    expect(execution.status).toBe(501);
    expect(execution.body.error_code).toBe('AUTONOMOUS_EXECUTION_NOT_IMPLEMENTED');
    expect(execution.body.success).toBe(false);
    expect(cancellation.status).toBe(501);
    expect(cancellation.body.error_code).toBe('AUTONOMOUS_CANCELLATION_NOT_IMPLEMENTED');
    expect(cancellation.body.task_id).toBe('task-123');
    expect(cancellation.body.cancelled).toBeUndefined();
    expect(mocks.request).toHaveBeenCalledOnce();
  });

  it('returns registry and health responses without relabeling them as metrics or task state', async () => {
    const registry = { agents: ['WorkflowAgent'], count: 1 };
    const health = { status: 'healthy', service: 'rust-autonomous-sidecar' };
    mocks.request
      .mockResolvedValueOnce({ status: 200, data: registry })
      .mockResolvedValueOnce({ status: 200, data: health });
    const app = await createApp();

    const list = await request(app).get('/api/v1/subagents/list');
    const healthResponse = await request(app).get('/api/v1/subagents/health');
    const metrics = await request(app).get('/api/v1/subagents/metrics');
    const executorMetrics = await request(app).get('/api/v1/subagents/executor/metrics');
    const state = await request(app).get('/api/v1/subagents/state');

    expect(list.status).toBe(200);
    expect(list.body).toEqual(registry);
    expect(healthResponse.status).toBe(200);
    expect(healthResponse.body).toEqual(health);
    expect(metrics.status).toBe(501);
    expect(metrics.body.error_code).toBe('SUBAGENT_METRICS_NOT_IMPLEMENTED');
    expect(executorMetrics.status).toBe(501);
    expect(executorMetrics.body.error_code).toBe('SUBAGENT_EXECUTOR_METRICS_NOT_IMPLEMENTED');
    expect(state.status).toBe(501);
    expect(state.body.error_code).toBe('AUTONOMOUS_STATE_NOT_IMPLEMENTED');
    expect(metrics.body.success).toBe(false);
    expect(mocks.request).toHaveBeenCalledTimes(2);
  });

  it.each([400, 404, 405, 500, 501])(
    'preserves downstream HTTP %i without trying a different sidecar',
    async (status) => {
      mocks.request.mockRejectedValue({
        response: {
          status,
          data: { success: false, error_code: `DOWNSTREAM_${status}` },
        },
      });
      const app = await createApp();

      const response = await request(app).post('/api/v1/subagents/execute').send({});

      expect(response.status).toBe(status);
      expect(response.body.error_code).toBe(`DOWNSTREAM_${status}`);
      expect(mocks.request).toHaveBeenCalledOnce();
    }
  );

  it.each(['execute', 'task', 'route', 'executor/run-all-roadmaps'])(
    'preserves the unimplemented execution status from /%s',
    async (path) => {
      mocks.request.mockRejectedValue({
        response: {
          status: 501,
          data: {
            success: false,
            error_code: 'AUTONOMOUS_EXECUTION_NOT_IMPLEMENTED',
          },
        },
      });
      const app = await createApp();

      const response = await request(app).post(`/api/v1/subagents/${path}`).send({});

      expect(response.status).toBe(501);
      expect(response.body.error_code).toBe('AUTONOMOUS_EXECUTION_NOT_IMPLEMENTED');
      expect(mocks.request).toHaveBeenCalledOnce();
    }
  );

  it('reports sidecar transport failures as 502 instead of an internal server error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.request.mockRejectedValue(new Error('connection refused'));
    const app = await createApp();

    const response = await request(app).get('/api/v1/subagents/health');

    expect(response.status).toBe(502);
    expect(response.body.error_code).toBe('SUBAGENT_SIDECAR_UNAVAILABLE');
    expect(response.body.success).toBe(false);
    expect(mocks.request.mock.calls.length).toBeGreaterThan(1);
  });
});
