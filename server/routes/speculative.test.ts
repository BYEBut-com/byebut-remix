import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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
  let runsFile: string;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    mocks.post.mockReset();
    mocks.get.mockReset();
    // Aislar la persistencia JSONL en un archivo temporal por test.
    runsFile = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'spec-runs-')),
      'speculative_runs.jsonl'
    );
    for (const key of [
      'BYEBUT_SPECULATIVE_RUNS_FILE',
      'BYEBUT_SPECULATIVE_JUDGE',
      'BYEBUT_SPECULATIVE_JUDGE_MODEL',
      'BYEBUT_SPECULATIVE_JUDGE_TIMEOUT_MS',
      'BYEBUT_LLM_URL',
      'BYEBUT_OLLAMA_URL',
      'BYEBUT_LLM_API_KEY',
    ]) {
      savedEnv[key] = process.env[key];
    }
    process.env.BYEBUT_SPECULATIVE_RUNS_FILE = runsFile;
    process.env.BYEBUT_LLM_URL = 'http://127.0.0.1:8092';
    delete process.env.BYEBUT_SPECULATIVE_JUDGE;
    delete process.env.BYEBUT_SPECULATIVE_JUDGE_MODEL;
    delete process.env.BYEBUT_LLM_API_KEY;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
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

  it('persists runs to JSONL and serves history after a "restart" (fresh modules)', async () => {
    mocks.post.mockResolvedValue({
      status: 200,
      data: { success: true, result: { ok: 1 } },
    });

    const app1 = await createApp();
    const exec = await request(app1)
      .post('/api/v1/speculative/execute')
      .send({ candidates: [{ name: 'a' }, { name: 'b' }] });
    const runId = exec.body.run_id;
    expect(exec.body.judge).toBe('heuristic');

    // El archivo JSONL existe y tiene la línea del run.
    expect(fs.existsSync(runsFile)).toBe(true);
    const lines = fs.readFileSync(runsFile, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).run_id).toBe(runId);

    // "Restart": createApp hace vi.resetModules() → memoria vacía.
    // GET /runs y /runs/:id deben leer del disco.
    const app2 = await createApp();
    const list = await request(app2).get('/api/v1/speculative/runs');
    expect(list.status).toBe(200);
    expect(list.body.runs.some((r: { run_id: string }) => r.run_id === runId)).toBe(true);

    const one = await request(app2).get(`/api/v1/speculative/runs/${runId}`);
    expect(one.status).toBe(200);
    expect(one.body.run_id).toBe(runId);
    expect(one.body.branches).toHaveLength(2);
  });

  it('judge=llm lets the LLM sidecar pick the winner over the heuristic', async () => {
    // Rama 'a' es la más rápida (heurístico la elegiría), pero el LLM judge
    // elige 'b' → el winner debe ser 'b' con judge='llm'.
    mocks.post.mockImplementation((url: string, body: { task_id?: string }) => {
      if (String(url).includes(':8092')) {
        return Promise.resolve({
          status: 200,
          data: {
            model: 'gemini-flash-lite-latest',
            message: { role: 'assistant', content: '{"winner": "b"}' },
            done: true,
          },
        });
      }
      const isA = String(body?.task_id ?? '').includes('branch-0');
      return Promise.resolve({
        status: 200,
        data: {
          success: true,
          task_id: body.task_id,
          result: { ok: true },
          execution_time_ms: isA ? 5 : 50,
        },
      });
    });

    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({
        task_type: 'repo_inspect',
        judge: 'llm',
        candidates: [
          { name: 'a', parameters: { x: 1 } },
          { name: 'b', parameters: { x: 2 } },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('collapsed');
    expect(res.body.judge).toBe('llm');
    expect(res.body.winner.name).toBe('b');
    // El judge pegó al LLM sidecar una sola vez.
    const llmCalls = mocks.post.mock.calls.filter(([url]) =>
      String(url).includes(':8092')
    );
    expect(llmCalls).toHaveLength(1);
    expect(String(llmCalls[0][0])).toContain('/api/chat');
  });

  it('falls back to heuristic_fallback when the LLM judge fails', async () => {
    mocks.post.mockImplementation((url: string, body: { task_id?: string }) => {
      if (String(url).includes(':8092')) {
        return Promise.reject(new Error('connect ECONNREFUSED'));
      }
      const isA = String(body?.task_id ?? '').includes('branch-0');
      return Promise.resolve({
        status: 200,
        data: {
          success: true,
          task_id: body.task_id,
          result: { ok: true },
          execution_time_ms: isA ? 5 : 50,
        },
      });
    });

    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({
        task_type: 'repo_inspect',
        judge: 'llm',
        candidates: [{ name: 'a' }, { name: 'b' }],
      });

    expect(res.status).toBe(200);
    expect(res.body.judge).toBe('heuristic_fallback');
    expect(res.body.judge_detail).toContain('llm judge failed');
    // Fallback = heurístico fastest → 'a' (branch-0, más rápido).
    expect(res.body.winner.name).toBe('a');
  });

  it('BYEBUT_SPECULATIVE_JUDGE=off never calls the LLM', async () => {
    process.env.BYEBUT_SPECULATIVE_JUDGE = 'off';
    mocks.post.mockResolvedValue({
      status: 200,
      data: { success: true, result: { ok: true } },
    });

    const app = await createApp();
    const res = await request(app)
      .post('/api/v1/speculative/execute')
      .send({
        task_type: 'repo_inspect',
        judge: 'llm',
        candidates: [{ name: 'a' }, { name: 'b' }],
      });

    expect(res.status).toBe(200);
    expect(res.body.judge).toBe('heuristic');
    expect(res.body.judge_detail).toContain('BYEBUT_SPECULATIVE_JUDGE=off');
    const llmCalls = mocks.post.mock.calls.filter(([url]) =>
      String(url).includes(':8092')
    );
    expect(llmCalls).toHaveLength(0);
  });
});
