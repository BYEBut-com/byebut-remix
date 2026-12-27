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
    vi.unstubAllEnvs();
  });

  it('forwards successful agent execution and task cancellation', async () => {
    const executionResult = {
      success: true,
      task_id: 'task-123',
      agent_name: 'SecurityAgent',
      result: { security_type: 'guardian_sentinel_audit' },
      execution_time_ms: 12,
      error: null,
      error_code: null,
    };
    const cancellationResult = { cancelled: true, task_id: 'task-123', status: 'cancelled' };
    mocks.request
      .mockResolvedValueOnce({
        status: 200,
        data: executionResult,
      })
      .mockResolvedValueOnce({
        status: 200,
        data: cancellationResult,
      });
    const app = await createApp();

    const execution = await request(app).post('/api/v1/subagents/execute').send({
      task_id: 'task-123',
      task_type: 'security audit',
    });
    const cancellation = await request(app)
      .post('/api/v1/subagents/tasks/task-123/cancel')
      .send({});

    expect(execution.status).toBe(200);
    expect(execution.body).toEqual({
      ...executionResult,
      delegation_glyph_id: expect.any(String),
    });
    expect(cancellation.status).toBe(200);
    expect(cancellation.body).toEqual(cancellationResult);
    expect(mocks.request).toHaveBeenCalledTimes(2);
    const cancellationRequest = mocks.request.mock.calls[1][0];
    expect(cancellationRequest).toMatchObject({ method: 'post' });
    expect(new URL(cancellationRequest.url).pathname).toBe(
      '/api/v1/subagents/tasks/task-123/cancel'
    );
  });

  it('reports cancellation transport failures as 502', async () => {
    mocks.request.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const app = await createApp();

    const response = await request(app).post('/api/v1/subagents/tasks/task-123/cancel').send({});

    expect(response.status).toBe(502);
    expect(response.body.error_code).toBe('SUBAGENT_SIDECAR_UNAVAILABLE');
  });

  it('forwards workflows to the real subagents workflow endpoint', async () => {
    const workflow = {
      name: 'Review',
      phases: [
        { name: 'Inspect', steps: [{ agent_name: 'DiffReviewAgent', task_type: 'review' }] },
      ],
      background: true,
    };
    const accepted = { accepted: true, task_id: 'workflow-1', status: 'running' };
    mocks.request.mockResolvedValueOnce({ status: 202, data: accepted });
    const app = await createApp();

    const response = await request(app).post('/api/v1/subagents/workflow').send(workflow);

    expect(response.status).toBe(202);
    expect(response.body).toEqual(accepted);
    expect(mocks.request).toHaveBeenCalledOnce();
    expect(mocks.request.mock.calls[0][0]).toMatchObject({
      method: 'post',
      data: workflow,
    });
    expect(mocks.request.mock.calls[0][0].url).toMatch(/\/api\/v1\/subagents\/workflow$/);
  });

  it('attaches DocsVerifier results to successful mutating-agent executions', async () => {
    const executionResult = {
      success: true,
      agent_name: 'WorkspaceWriterAgent',
      result: { content: 'Generated documentation' },
    };
    const verificationResult = { success: true, verdict_summary: { verified: 1 } };
    mocks.request
      .mockResolvedValueOnce({ status: 200, data: executionResult })
      .mockResolvedValueOnce({ status: 200, data: verificationResult });
    const app = await createApp();

    const response = await request(app).post('/api/v1/subagents/execute').send({
      agent_name: 'WorkspaceWriterAgent',
      task_type: 'document_write',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...executionResult,
      delegation_glyph_id: expect.any(String),
      factcheck_universal: verificationResult,
    });
    expect(mocks.request).toHaveBeenCalledTimes(2);
    expect(mocks.request.mock.calls[1][0].data).toMatchObject({
      agent_name: 'DocsVerifierAgent',
      task_type: 'doc_verify',
      parameters: {
        claims: [JSON.stringify(executionResult)],
        mode: 'fast',
        max_claims: 5,
      },
      required_capability: 'factcheck',
      background: false,
    });
  });

  it('does not run universal factcheck for non-mutating agents', async () => {
    const executionResult = { success: true, agent_name: 'SecurityAgent' };
    mocks.request.mockResolvedValueOnce({ status: 200, data: executionResult });
    const app = await createApp();

    const response = await request(app).post('/api/v1/subagents/execute').send({
      agent_name: 'SecurityAgent',
      task_type: 'security_audit',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...executionResult,
      delegation_glyph_id: expect.any(String),
    });
    expect(mocks.request).toHaveBeenCalledOnce();
  });

  it('respects the universal factcheck off switch', async () => {
    vi.stubEnv('BYEBUT_FACTCHECK_UNIVERSAL', 'off');
    const executionResult = { success: true, agent_name: 'PlanningAgent' };
    mocks.request.mockResolvedValueOnce({ status: 200, data: executionResult });
    const app = await createApp();

    const response = await request(app).post('/api/v1/subagents/execute').send({
      agent_name: 'PlanningAgent',
      task_type: 'plan',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...executionResult,
      delegation_glyph_id: expect.any(String),
    });
    expect(mocks.request).toHaveBeenCalledOnce();
  });

  it('preserves the agent result and exposes a fail-soft factcheck error', async () => {
    const executionResult = { success: true, agent_name: 'CodeGenerationAgent' };
    mocks.request
      .mockResolvedValueOnce({ status: 200, data: executionResult })
      .mockRejectedValueOnce({
        response: {
          status: 503,
          data: { success: false, error_code: 'FACTCHECK_DOWN' },
        },
      });
    const app = await createApp();

    const response = await request(app).post('/api/v1/subagents/execute').send({
      agent_name: 'CodeGenerationAgent',
      task_type: 'code_generation',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ...executionResult,
      delegation_glyph_id: expect.any(String),
      factcheck_universal: {
        success: false,
        error_code: 'FACTCHECK_UNAVAILABLE',
        status: 503,
      },
    });
    expect(mocks.request).toHaveBeenCalledTimes(2);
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
    expect(metrics.status).toBe(200);
    expect(metrics.body).toMatchObject({
      registered_subagents: expect.any(Number),
      queue_depth: expect.any(Number),
      total_tasks_processed: expect.any(Number),
      success_rate: expect.any(Number),
      latency_by_subagent: expect.any(Object),
    });
    expect(executorMetrics.status).toBe(200);
    expect(executorMetrics.body).toMatchObject({
      success: true,
      source: 'agent_bins.json',
      totals: expect.any(Object),
    });
    expect(state.status).toBe(501);
    expect(state.body.error_code).toBe('AUTONOMOUS_STATE_NOT_IMPLEMENTED');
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
