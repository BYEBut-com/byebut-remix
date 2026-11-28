import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
}));

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      post: mocks.post,
      get: mocks.get,
    },
  };
});

async function createApp(role: string = 'admin') {
  vi.resetModules();
  const { default: speculativeRouter } = await import('./speculative.js');
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as express.Request & { user?: unknown }).user = {
      id: 'test-user',
      app_metadata: { role },
    };
    next();
  });
  app.use('/api/v1/speculative', speculativeRouter);
  return app;
}

describe('Speculative execution contract', () => {
  beforeEach(() => {
    mocks.post.mockReset();
    mocks.get.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fans out candidates in parallel and collapses to the fastest success', async () => {
    // Rama lenta (300ms) vs rama rápida (10ms): el winner debe ser la rápida
    // aunque responda segunda — el collapse mide wall_time real.
    mocks.post.mockImplementation((_url: string, body: { task_id: string }) => {
      const slow = body.task_id.includes('branch-0');
      return new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              status: 200,
              data: {
                success: true,
                task_id: body.task_id,
                result: { ok: true },
                execution_time_ms: slow ? 290 : 8,
              },
            }),
          slow ? 120 : 10
        )
      );
    });

    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({
        task_type: 'repo_inspect',
        candidates: [
          { name: 'slow-path', parameters: { pattern: 'a' } },
          { name: 'fast-path', parameters: { pattern: 'b' } },
        ],
      });

    expect(res.status).toBe(200);
    expect(mocks.post).toHaveBeenCalledTimes(2);
    expect(res.body.status).toBe('collapsed');
    expect(res.body.winner.name).toBe('fast-path');
    expect(res.body.metrics.successful_branches).toBe(2);
    // Paralelo real: speedup > 1 porque ambas ramas corrieron a la vez.
    expect(res.body.metrics.measured_speedup).toBeGreaterThan(1);
    // La perdedora quedó podada: sin result completo, solo preview.
    const loser = res.body.branches.find((b: { name: string }) => b.name === 'slow-path');
    expect(loser.collapsed).toBe(true);
    expect(loser.result).toBeUndefined();
    expect(loser.result_preview).toBeDefined();
  });

  it('rejects fewer than 2 candidates', async () => {
    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({ candidates: [{ name: 'only-one' }] });
    expect(res.status).toBe(400);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('returns 502 all_failed when every branch fails', async () => {
    mocks.post.mockResolvedValue({
      status: 200,
      data: { success: false, error: 'agent exploded' },
    });
    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({
        task_type: 'repo_inspect',
        candidates: [{ name: 'a' }, { name: 'b' }],
      });
    expect(res.status).toBe(502);
    expect(res.body.status).toBe('all_failed');
    expect(res.body.winner).toBeUndefined();
    expect(res.body.metrics.failed_branches).toBe(2);
  });

  it('rejects non-admin users with 403', async () => {
    const app = await createApp('user');
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({ candidates: [{ name: 'a' }, { name: 'b' }] });
    expect(res.status).toBe(403);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('GET /runs returns run history and GET /runs/:id returns one run', async () => {
    mocks.post.mockResolvedValue({
      status: 200,
      data: { success: true, result: { ok: 1 } },
    });
    const app = await createApp();
    const exec = await request(app)
      .post('/api/v1/speculative/execute')
      .send({ candidates: [{ name: 'a' }, { name: 'b' }] });
    const runId = exec.body.run_id;

    const list = await request(app).get('/api/v1/speculative/runs');
    expect(list.status).toBe(200);
    expect(list.body.runs.some((r: { run_id: string }) => r.run_id === runId)).toBe(true);

    const one = await request(app).get(`/api/v1/speculative/runs/${runId}`);
    expect(one.status).toBe(200);
    expect(one.body.run_id).toBe(runId);

    const missing = await request(app).get('/api/v1/speculative/runs/nope');
    expect(missing.status).toBe(404);
  });
});
