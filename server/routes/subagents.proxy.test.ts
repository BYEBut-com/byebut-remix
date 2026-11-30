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
  // El router exige admin en mutaciones (requireAdmin lee req.user,
  // que en producción puebla authenticateUser). Inyectamos admin acá.
  app.use((req, _res, next) => {
    (req as express.Request & { user?: unknown }).user = {
      id: 'test-admin',
      app_metadata: { role: 'admin' },
    };
    next();
  });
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

  it('forwards successful agent execution and does not claim that a task was cancelled', async () => {
    const executionResult = {
      success: true,
      task_id: 'task-123',
      agent_name: 'SecurityAgent',
      result: { security_type: 'guardian_sentinel_audit' },
      execution_time_ms: 12,
      error: null,
      error_code: null,
    };
    mocks.request.mockResolvedValueOnce({
      status: 200,
      data: executionResult,
    });
    const app = await createApp();

    const execution = await request(app).post('/api/v1/subagents/execute').send({
      task_id: 'task-123',
      task_type: 'security audit',
    });
    const cancellation = await request(app).post('/api/v1/subagents/task-123/cancel').send({});

    expect(execution.status).toBe(200);
    expect(execution.body).toEqual(executionResult);
    expect(cancellation.status).toBe(501);
    expect(cancellation.body.error_code).toBe('AUTONOMOUS_CANCELLATION_NOT_IMPLEMENTED');
    expect(cancellation.body.task_id).toBe('task-123');
    expect(cancellation.body.cancelled).toBeUndefined();
    expect(mocks.request).toHaveBeenCalledOnce();
  });

  it('returns registry and health responses without relabeling them as metrics or task state', async () => {
    const registry = { agents: ['SecurityAgent'], count: 1 };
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
    'preserves an unregistered-agent status from /%s',
    async (path) => {
      mocks.request.mockRejectedValue({
        response: {
          status: 404,
          data: {
            success: false,
            error_code: 'AGENT_NOT_REGISTERED',
          },
        },
      });
      const app = await createApp();

      const response = await request(app).post(`/api/v1/subagents/${path}`).send({});

      expect(response.status).toBe(404);
      expect(response.body.error_code).toBe('AGENT_NOT_REGISTERED');
      expect(mocks.request).toHaveBeenCalledOnce();
    }
  );

  it('rejects mutations from non-admin users with 403', async () => {
    vi.resetModules();
    const { default: subagentsRouter } = await import('./subagents.js');
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as express.Request & { user?: unknown }).user = {
        id: 'test-user',
        app_metadata: { role: 'user' },
      };
      next();
    });
    app.use('/api/v1/subagents', subagentsRouter);

    const res = await request(app).post('/api/v1/subagents/execute').send({});

    expect(res.status).toBe(403);
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('fails over to the next sidecar on 5xx for GET requests', async () => {
    const health = { status: 'healthy', service: 'rust-autonomous-sidecar' };
    mocks.request
      .mockRejectedValueOnce({
        response: { status: 503, data: { error: 'sidecar degraded' } },
      })
      .mockResolvedValueOnce({ status: 200, data: health });
    const app = await createApp();

    const response = await request(app).get('/api/v1/subagents/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(health);
    expect(mocks.request).toHaveBeenCalledTimes(2);
  });

  it('returns the last downstream 5xx for GET when every sidecar fails', async () => {
    mocks.request.mockRejectedValue({
      response: { status: 502, data: { success: false, error_code: 'DOWNSTREAM_502' } },
    });
    const app = await createApp();

    const response = await request(app).get('/api/v1/subagents/health');

    expect(response.status).toBe(502);
    expect(response.body.error_code).toBe('DOWNSTREAM_502');
    expect(mocks.request.mock.calls.length).toBeGreaterThan(1);
  });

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
