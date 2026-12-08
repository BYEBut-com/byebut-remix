// @vitest-environment node

import express from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks de la capa de billing/auth (api_keys + supabase + analytics) ──────
// El sidecar NO se mockea: levantamos un HTTP server real y apuntamos
// RUST_MEDIA_SIDECAR_URL (mismo patrón que neural_media.test.ts).

vi.mock('../services/apiKeys.js', () => ({
  validateApiKey: vi.fn(),
  createApiKey: vi.fn(),
  rotateApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  consumeMediaforgeCredits: vi.fn(),
}));

const apiKeysFromMock = vi.fn();
vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: (...args: unknown[]) => apiKeysFromMock(...args) },
}));

vi.mock('../services/dataAnalyticsService.js', () => ({
  trackAPIUsage: vi.fn(async () => undefined),
}));

// Storage R2 mockeado: isConfigured conmutable por test; uploadFile es spy.
const r2Mock = vi.hoisted(() => ({
  isConfigured: { value: false },
  uploadFile: vi.fn(async (_key: string, _body: unknown, _ct: string) => 'key'),
}));
vi.mock('../services/storageR2.js', () => ({
  r2Config: {
    get isConfigured() {
      return r2Mock.isConfigured.value;
    },
  },
  uploadFile: r2Mock.uploadFile,
}));

import { validateApiKey, consumeMediaforgeCredits } from '../services/apiKeys.js';

const mockedValidateApiKey = vi.mocked(validateApiKey);
const mockedConsumeCredits = vi.mocked(consumeMediaforgeCredits);
const mockedFrom = apiKeysFromMock;

// Chainable mínimo de supabase-js para /usage (select→eq→maybeSingle).
function supabaseChain(result: { data: unknown }) {
  const chain: any = {};
  for (const m of ['select', 'eq', 'neq', 'in', 'order', 'limit', 'update', 'insert']) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => result);
  chain.single = vi.fn(async () => result);
  chain.then = (resolve: any) => resolve(result);
  return chain;
}

const VALID_KEY_RESULT = {
  valid: true,
  organizationId: 'org-test-1',
  organization: { id: 'org-test-1', name: 'Test Org', plan_tier: 'api' },
  permissions: ['read', 'write'],
  apiKeyId: 'key-1',
  requestsThisMonth: 1,
  monthlyRequestLimit: 1000,
};

describe('MediaForge API (/api/v1/mediaforge)', () => {
  let upstream: Server;
  let app: express.Express;
  let sidecarHandler: (req: any, res: any) => void;
  const originalMediaUrl = process.env.RUST_MEDIA_SIDECAR_URL;
  const originalGeneratedDir = process.env.GENERATED_MEDIA_DIR;
  const originalR2Public = process.env.R2_PUBLIC_BASE_URL;
  let generatedDir = '';
  const receivedUpstream: { path?: string; body?: any } = {};

  beforeAll(async () => {
    generatedDir = mkdtempSync(path.join(tmpdir(), 'mediaforge-test-'));
    process.env.GENERATED_MEDIA_DIR = generatedDir;
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        receivedUpstream.path = req.url;
        try {
          receivedUpstream.body = JSON.parse(raw);
        } catch {
          receivedUpstream.body = raw;
        }
        sidecarHandler(req, res);
      });
    });
    await new Promise<void>((resolve, reject) => {
      upstream.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    const { port } = upstream.address() as AddressInfo;
    process.env.RUST_MEDIA_SIDECAR_URL = `http://127.0.0.1:${port}`;

    const { default: router } = await import('./mediaForge.js');
    app = express().use(express.json()).use(router);
  });

  afterAll(async () => {
    if (originalMediaUrl === undefined) delete process.env.RUST_MEDIA_SIDECAR_URL;
    else process.env.RUST_MEDIA_SIDECAR_URL = originalMediaUrl;
    if (originalGeneratedDir === undefined) delete process.env.GENERATED_MEDIA_DIR;
    else process.env.GENERATED_MEDIA_DIR = originalGeneratedDir;
    if (originalR2Public === undefined) delete process.env.R2_PUBLIC_BASE_URL;
    else process.env.R2_PUBLIC_BASE_URL = originalR2Public;
    if (generatedDir) rmSync(generatedDir, { recursive: true, force: true });
    if (upstream.listening) {
      await new Promise<void>((resolve, reject) =>
        upstream.close((e) => (e ? reject(e) : resolve()))
      );
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    r2Mock.isConfigured.value = false;
    mockedValidateApiKey.mockResolvedValue({ ...VALID_KEY_RESULT } as any);
    mockedConsumeCredits.mockResolvedValue({
      ok: true,
      creditsUsed: 1,
      creditLimit: 300,
      usageResetsAt: new Date(Date.now() + 86_400_000).toISOString(),
    } as any);
    mockedFrom.mockImplementation(() => supabaseChain({ data: null }));
  });

  it('GET / (catálogo) es público y no requiere API key', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('MediaForge API');
    expect(res.body.endpoints.map((e: any) => e.path)).toContain('/generate');
  });

  it('rechaza requests sin API key con 401 UNAUTHORIZED', async () => {
    const res = await request(app).post('/generate').send({ type: 'image', prompt: 'x' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
    expect(mockedValidateApiKey).not.toHaveBeenCalled();
  });

  it('rechaza API key inválida con 401 INVALID_API_KEY', async () => {
    mockedValidateApiKey.mockResolvedValue({ valid: false } as any);
    const res = await request(app).get('/usage').set('X-API-Key', 'bb_invalid');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_API_KEY');
  });

  it('devuelve 429 QUOTA_EXCEEDED con Retry-After cuando la cuota mensual está agotada', async () => {
    mockedValidateApiKey.mockResolvedValue({
      valid: false,
      quotaExceeded: true,
      organizationId: 'org-test-1',
      apiKeyId: 'key-1',
      requestsThisMonth: 1000,
      monthlyRequestLimit: 1000,
      usageResetsAt: new Date(Date.now() + 86_400_000).toISOString(),
    } as any);
    const res = await request(app).get('/usage').set('X-API-Key', 'bb_quota');
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('QUOTA_EXCEEDED');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('POST /generate image proxea al sidecar y devuelve media_data base64', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          id: 'gen-123',
          prompt: 'un gato cyberpunk',
          status: 'completed',
          image_url: null,
          image_base64: 'data:image/png;base64,aGVsbG8=',
          execution_time_ms: 42,
          created_at: '2026-11-30T00:00:00Z',
          carbon_footprint_g: 0.001,
          carbon_source: 'cpu_time_estimate_65w_gridavg',
        })
      );
    };

    const res = await request(app)
      .post('/generate')
      .set('X-API-Key', 'bb_valid')
      .send({ type: 'image', prompt: 'un gato cyberpunk', size: '1024x1024', style: 'cinematic' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.generation.type).toBe('image');
    expect(res.body.generation.id).toBe('gen-123');
    expect(res.body.generation.media_data).toBe('data:image/png;base64,aGVsbG8=');
    expect(res.body.generation.mime_type).toBe('image/png');
    // Sin R2 configurado → fallback a disco local con storage_url servible.
    expect(res.body.generation.storage).toBe('local');
    expect(res.body.generation.storage_url).toMatch(
      /^\/api\/v1\/mediaforge\/file\/[0-9a-f-]{36}\.png$/
    );
    expect(res.body.generation.file_size_bytes).toBe(5);
    expect(r2Mock.uploadFile).not.toHaveBeenCalled();
    expect(res.body.generation.carbon_source).toBe('cpu_time_estimate_65w_gridavg');
    expect(res.body.usage.monthly_request_limit).toBe(1000);

    // Contrato upstream verificado: path y body reales del sidecar.
    expect(receivedUpstream.path).toBe('/api/v1/media/generate-image');
    expect(receivedUpstream.body).toMatchObject({
      prompt: 'un gato cyberpunk',
      provider: 'sovereign',
      size: '1024x1024',
      style: 'cinematic',
    });
  });

  it('POST /generate video proxea a generate-video con el contrato real', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          id: 'vid-9',
          prompt: 'atardecer en la playa',
          status: 'completed',
          video_url: null,
          video_base64: 'data:video/mp4;base64,AAAA',
          execution_time_ms: 1200,
          created_at: '2026-11-30T00:00:00Z',
        })
      );
    };

    const res = await request(app)
      .post('/generate')
      .set('Authorization', 'Bearer bb_valid')
      .send({ type: 'video', prompt: 'atardecer en la playa', duration_seconds: 5 });

    expect(res.status).toBe(200);
    expect(res.body.generation.type).toBe('video');
    expect(res.body.generation.media_data).toBe('data:video/mp4;base64,AAAA');
    expect(res.body.generation.mime_type).toBe('video/mp4');
    expect(receivedUpstream.path).toBe('/api/v1/media/generate-video');
    expect(receivedUpstream.body).toMatchObject({
      prompt: 'atardecer en la playa',
      duration_seconds: 5,
      fps: 15,
      resolution: '720p',
    });
  });

  it('POST /generate con R2 configurado devuelve storage_url público', async () => {
    r2Mock.isConfigured.value = true;
    process.env.R2_PUBLIC_BASE_URL = 'https://cdn.example.com';
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          id: 'gen-r2',
          status: 'completed',
          image_base64: 'data:image/png;base64,aGVsbG8=',
        })
      );
    };

    const res = await request(app)
      .post('/generate')
      .set('X-API-Key', 'bb_valid')
      .send({ type: 'image', prompt: 'logo minimal' });

    expect(res.status).toBe(200);
    expect(res.body.generation.storage).toBe('r2');
    expect(res.body.generation.storage_url).toMatch(
      /^https:\/\/cdn\.example\.com\/mediaforge\/[0-9a-f-]{36}\.png$/
    );
    expect(r2Mock.uploadFile).toHaveBeenCalledWith(
      expect.stringMatching(/^mediaforge\/[0-9a-f-]{36}\.png$/),
      expect.any(Buffer),
      'image/png'
    );
    delete process.env.R2_PUBLIC_BASE_URL;
  });

  it('GET /file/:name sirve el media persistido en disco local', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          id: 'gen-file',
          status: 'completed',
          image_base64: 'data:image/png;base64,aGVsbG8=',
        })
      );
    };

    const gen = await request(app)
      .post('/generate')
      .set('X-API-Key', 'bb_valid')
      .send({ type: 'image', prompt: 'sirve esto' });
    const fileUrl = gen.body.generation.storage_url as string;
    const name = fileUrl.split('/').pop() as string;

    const file = await request(app)
      .get(`/file/${name}`)
      .set('X-API-Key', 'bb_valid')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('image/png');
    expect((file.body as Buffer).toString()).toBe('hello');

    // Sin API key → 401 (la ruta está bajo requireApiKey).
    const noKey = await request(app).get(`/file/${name}`);
    expect(noKey.status).toBe(401);

    // Nombre inválido → 400 (sin path traversal).
    const bad = await request(app).get('/file/..%2F..%2Fetc').set('X-API-Key', 'bb_valid');
    expect([400, 404]).toContain(bad.status);
  });

  it('POST /generate valida el body (type/prompt requeridos)', async () => {
    const res = await request(app)
      .post('/generate')
      .set('X-API-Key', 'bb_valid')
      .send({ type: 'hologram', prompt: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('POST /generate devuelve 502 honesto si el sidecar responde sin media', async () => {
    sidecarHandler = (_req, res) => {
      res
        .writeHead(200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ id: 'x', status: 'completed', image_base64: null }));
    };
    const res = await request(app)
      .post('/generate')
      .set('X-API-Key', 'bb_valid')
      .send({ type: 'image', prompt: 'nada' });
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('MEDIA_GENERATION_EMPTY');
  });

  it('POST /generate devuelve 503 cuando el sidecar está caído', async () => {
    sidecarHandler = (_req, res) => res.destroy();
    const res = await request(app)
      .post('/generate')
      .set('X-API-Key', 'bb_valid')
      .send({ type: 'image', prompt: 'caido' });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('MEDIA_ENGINE_UNAVAILABLE');
  });

  it('GET /usage reporta quota de la API key', async () => {
    mockedFrom.mockImplementation((table: string) =>
      table === 'api_keys'
        ? supabaseChain({
            data: {
              requests_this_month: 7,
              monthly_request_limit: 1000,
              usage_reset_at: '2026-11-01T00:00:00Z',
              request_count: 42,
            },
          })
        : supabaseChain({ data: null })
    );
    const res = await request(app).get('/usage').set('X-API-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(res.body.usage.requests_this_month).toBe(7);
    expect(res.body.usage.monthly_request_limit).toBe(1000);
    expect(res.body.usage.total_requests_lifetime).toBe(42);
    expect(res.body.billing_reference.plan).toBe('apiAccess');
  });

  it('GET /models devuelve el catálogo estático honesto', async () => {
    const res = await request(app).get('/models').set('X-API-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(res.body.engine).toContain('BSRE');
    expect(res.body.image.sizes).toContain('1024x1024');
    expect(res.body.video.duration_seconds).toContain('15');
  });
});
