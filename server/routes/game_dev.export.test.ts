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
    isAxiosError: (e: unknown) => (e as { isAxiosError?: boolean })?.isAxiosError === true,
  },
}));

// Auth dev-bypass: en tests (NODE_ENV=test) el bypass no aplica; mockeamos
// los middlewares para que pasen directo, igual que haría NODE_ENV=development.
vi.mock('../middleware/auth.js', () => ({
  extractJWTDevBypass: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  authenticateUserDevBypass: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAuthDevBypass: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

async function createApp() {
  vi.resetModules();
  const { gameDevRoutes } = await import('./game_dev.ts');
  const app = express();
  app.use(express.json());
  app.use('/api/v1/game-dev', gameDevRoutes);
  return app;
}

describe('Game Dev casino export proxy contract', () => {
  beforeEach(() => {
    mocks.request.mockReset();
    mocks.create.mockReset().mockReturnValue({
      request: mocks.request,
      // RustSidecarBridge registra interceptores wake-on-demand en el client.
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('forwards GET /casino/export/:game upstream and sets attachment headers', async () => {
    const pkg = {
      format: 'byebut-casino-export-v1',
      package_dir: 'byebut-dice/',
      files: {
        'package.json': '{}',
        'manifest.json': '{}',
        'math.json': '{}',
        'INTEGRATION.md': '# x',
      },
    };
    mocks.request.mockResolvedValueOnce({ status: 200, data: pkg });
    const app = await createApp();

    const res = await request(app).get('/api/v1/game-dev/casino/export/byebut-dice');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(pkg);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['content-disposition']).toContain('byebut-dice-export.json');
    expect(mocks.request).toHaveBeenCalledOnce();
    const call = mocks.request.mock.calls[0][0];
    expect(call.method).toBe('GET');
    expect(call.url).toBe('/api/v1/game-dev/casino/export/byebut-dice');
  });

  it('propagates query string (e.g. ?reveal=true audit flag)', async () => {
    mocks.request.mockResolvedValueOnce({ status: 200, data: { ok: true } });
    const app = await createApp();

    await request(app).get('/api/v1/game-dev/casino/export/byebut-crash?reveal=true');

    const call = mocks.request.mock.calls[0][0];
    expect(call.url).toBe('/api/v1/game-dev/casino/export/byebut-crash?reveal=true');
  });

  it('maps asset and engine generation routes to their game-dev sidecar endpoints', async () => {
    mocks.request
      .mockResolvedValueOnce({ status: 200, data: { asset_id: 'asset-1' } })
      .mockResolvedValueOnce({ status: 200, data: { asset_id: 'plugin-asset-1' } });
    const app = await createApp();

    const asset = await request(app)
      .post('/api/v1/game-dev/assets/generate')
      .send({ prompt: 'sprite' });
    const pluginAsset = await request(app)
      .post('/api/v1/game-dev/godot/generate')
      .send({ prompt: 'Godot plugin asset' });

    expect(asset.status).toBe(200);
    expect(pluginAsset.status).toBe(200);
    expect(mocks.request.mock.calls.map(([config]) => config.url)).toEqual([
      '/api/v1/assets/generate',
      '/api/v1/godot/generate',
    ]);
  });

  it('surfaces upstream HTTP errors as 502 (bridge wraps axios errors, mismo contrato que el wildcard)', async () => {
    // RustSidecarBridge.handleError convierte errores axios con response en
    // `Error('Rust sidecar error: <status>')` — el status queda en el mensaje.
    const upstreamError: any = new Error('Request failed');
    upstreamError.isAxiosError = true;
    upstreamError.response = { status: 404, data: { error: "game 'nope' not found" } };
    mocks.request.mockRejectedValueOnce(upstreamError);
    const app = await createApp();

    const res = await request(app).get('/api/v1/game-dev/casino/export/nope');

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('upstream_unavailable');
    expect(res.body.message).toContain('404');
  });

  it('returns 502 when the sidecar is unreachable', async () => {
    mocks.request.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const app = await createApp();

    const res = await request(app).get('/api/v1/game-dev/casino/export/byebut-mines');

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('upstream_unavailable');
  });
});
