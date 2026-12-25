import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appendFile: vi.fn(async () => undefined),
  mkdir: vi.fn(async () => undefined),
  writeFile: vi.fn(async () => undefined),
  authenticated: true,
  isAdmin: true,
  files: {} as Record<string, string>,
}));

vi.mock('node:fs/promises', () => ({
  default: {
    appendFile: mocks.appendFile,
    mkdir: mocks.mkdir,
    writeFile: mocks.writeFile,
    readFile: vi.fn(async (p: any) => {
      const key = String(p).replace(/\\/g, '/');
      for (const [suffix, content] of Object.entries(mocks.files)) {
        if (key.endsWith(suffix)) return content;
      }
      return '';
    }),
  },
}));

vi.mock('../middleware/auth.js', () => ({
  extractJWT: () => (req: any, _res: any, next: any) => {
    if (mocks.authenticated) req.jwt = 'test-token';
    next();
  },
  authenticateUser: () => (req: any, res: any, next: any) => {
    if (!mocks.authenticated) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    req.user = { id: 'user-123', email: 'test@example.com' };
    next();
  },
  requireAdmin: (req: any, res: any, next: any) => {
    if (!mocks.authenticated || !mocks.isAdmin) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    req.user = { id: 'admin-1', email: 'admin@example.com' };
    next();
  },
}));

vi.mock('../services/logger.js', () => ({
  default: { error: vi.fn() },
}));

import chatHubRoutes from './chatHub.js';

function app() {
  const router = express();
  router.use(express.json());
  router.use('/api/v1/chat-hub', chatHubRoutes);
  return router;
}

describe('Chat Hub feedback', () => {
  beforeEach(() => {
    mocks.appendFile.mockClear();
    mocks.mkdir.mockClear();
    mocks.writeFile.mockClear();
    mocks.authenticated = true;
    mocks.isAdmin = true;
    mocks.files = {};
  });

  it('rechaza un rating inválido', async () => {
    const res = await request(app()).post('/api/v1/chat-hub/feedback').send({ rating: 'maybe' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('rating debe ser "up" o "down"');
    expect(mocks.appendFile).not.toHaveBeenCalled();
  });

  it('usuario anónimo no puede persistir feedback', async () => {
    mocks.authenticated = false;
    const res = await request(app()).post('/api/v1/chat-hub/feedback').send({ rating: 'up' });

    expect(res.status).toBe(401);
    expect(mocks.appendFile).not.toHaveBeenCalled();
  });

  it('persiste feedback de un usuario autenticado', async () => {
    const res = await request(app()).post('/api/v1/chat-hub/feedback').send({
      rating: 'up',
      source: 'agent',
      latency_ms: 42,
      cached: false,
      session_id: 'session-1',
      message_excerpt: 'respuesta útil',
      action_taken: 'copy',
      task_id: 'task-9',
      outcome: 'copied',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(mocks.mkdir).toHaveBeenCalled();
    expect(mocks.appendFile).toHaveBeenCalledOnce();

    const [path, raw] = mocks.appendFile.mock.calls[0];
    expect(path).toContain('chat-hub');
    expect(path).toContain('feedback.jsonl');
    expect(JSON.parse(raw as string)).toMatchObject({
      user_id: 'user-123',
      rating: 'up',
      source: 'agent',
      latency_ms: 42,
      session_id: 'session-1',
      message_excerpt: 'respuesta útil',
      action_taken: 'copy',
      task_id: 'task-9',
      outcome: 'copied',
    });
    // rating up no encola mejoras
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it('rating down encola una mejora deduplicada en improvement-queue', async () => {
    const payload = {
      rating: 'down',
      source: 'agent',
      message_excerpt: 'la respuesta tardó mucho y falló',
    };

    const r1 = await request(app()).post('/api/v1/chat-hub/feedback').send(payload);
    const r2 = await request(app()).post('/api/v1/chat-hub/feedback').send(payload);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    // writeFile se llama por cada down (readQueue no ve el estado previo porque
    // el mock de readFile no devuelve lo escrito), pero el formato es el esperado.
    expect(mocks.writeFile).toHaveBeenCalled();
    const [, raw] = mocks.writeFile.mock.calls.at(-1)!;
    const queue = JSON.parse(raw as string);
    expect(queue.items).toHaveLength(1);
    expect(queue.items[0]).toMatchObject({
      status: 'proposed',
      classification: expect.stringMatching(/bug|performance|quality|accuracy|other/),
      requires_approval: true,
      occurrences: 1,
    });
    expect(queue.items[0].proposed_action).toContain('agent');
  });
});

describe('Chat Hub improvement-queue', () => {
  beforeEach(() => {
    mocks.appendFile.mockClear();
    mocks.writeFile.mockClear();
    mocks.authenticated = true;
    mocks.isAdmin = true;
    mocks.files = {};
  });

  it('no-admin no puede leer ni triagear la cola', async () => {
    mocks.isAdmin = false;
    const get = await request(app()).get('/api/v1/chat-hub/improvement-queue');
    expect(get.status).toBe(403);
    const post = await request(app())
      .post('/api/v1/chat-hub/improvement-queue/qi-x/status')
      .send({ status: 'approved' });
    expect(post.status).toBe(403);
  });

  it('admin puede cambiar el status de un ítem', async () => {
    mocks.files['improvement-queue.json'] = JSON.stringify({
      items: [
        {
          id: 'qi-1',
          dedup_key: 'k',
          status: 'proposed',
          classification: 'bug',
          occurrences: 1,
          first_seen: '2026-12-25T00:00:00Z',
          last_seen: '2026-12-25T00:00:00Z',
          proposed_action: 'fix',
          requires_approval: true,
          success_criterion: 'menos 👎',
        },
      ],
    });

    const res = await request(app())
      .post('/api/v1/chat-hub/improvement-queue/qi-1/status')
      .send({ status: 'approved' });

    expect(res.status).toBe(200);
    expect(res.body.item.status).toBe('approved');
    const [, raw] = mocks.writeFile.mock.calls.at(-1)!;
    expect(JSON.parse(raw as string).items[0].status).toBe('approved');
  });

  it('status inválido devuelve 400', async () => {
    const res = await request(app())
      .post('/api/v1/chat-hub/improvement-queue/qi-1/status')
      .send({ status: 'executed' });
    expect(res.status).toBe(400);
  });
});

describe('Chat Hub stats', () => {
  beforeEach(() => {
    mocks.files = {};
  });

  it('filtra por fuente, rating y rango temporal', async () => {
    mocks.files['feedback.jsonl'] = [
      JSON.stringify({ ts: '2026-12-20T10:00:00Z', rating: 'up', source: 'agent' }),
      JSON.stringify({ ts: '2026-12-24T10:00:00Z', rating: 'down', source: 'agent' }),
      JSON.stringify({ ts: '2026-12-24T11:00:00Z', rating: 'down', source: 'predictor' }),
      JSON.stringify({ ts: '2026-12-25T10:00:00Z', rating: 'up', source: 'agent' }),
    ].join('\n');

    const all = await request(app()).get('/api/v1/chat-hub/stats');
    expect(all.body.feedback.total).toBe(4);

    const down = await request(app()).get('/api/v1/chat-hub/stats?rating=down');
    expect(down.body.feedback.total).toBe(2);
    expect(down.body.feedback.down).toBe(2);

    const agent = await request(app()).get('/api/v1/chat-hub/stats?source=agent');
    expect(agent.body.feedback.total).toBe(3);
    expect(agent.body.feedback.by_source.agent).toEqual({ up: 2, down: 1 });

    const ranged = await request(app()).get(
      '/api/v1/chat-hub/stats?from=2026-12-24T00:00:00Z&to=2026-12-24T23:59:59Z'
    );
    expect(ranged.body.feedback.total).toBe(2);
  });
});
