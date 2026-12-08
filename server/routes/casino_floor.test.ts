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
    isAxiosError: (error: unknown) => (error as { isAxiosError?: boolean })?.isAxiosError === true,
  },
}));

vi.mock('../middleware/auth.js', () => ({
  extractJWTDevBypass: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  authenticateUserDevBypass: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

async function createApp() {
  vi.resetModules();
  const { casinoFloorRoutes } = await import('./casino_floor.js');
  return express().use('/api/casino/floor', casinoFloorRoutes);
}

describe('GET /api/casino/floor/status', () => {
  beforeEach(() => {
    mocks.request.mockReset();
    mocks.create.mockReset().mockReturnValue({
      request: mocks.request,
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('combines live catalog and play-money stats without inventing player counts', async () => {
    mocks.request
      .mockResolvedValueOnce({
        status: 200,
        data: {
          games: [
            {
              game_id: 'slots-1',
              name: 'Slots',
              type: 'slots',
              source: 'builtin',
              provably_fair: true,
              pot: 500,
            },
            {
              game_id: 'roulette-1',
              name: 'Roulette',
              type: 'roulette',
              source: 'builtin',
              provably_fair: true,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          games: {
            'slots-1': { plays: 12, wins: 4, volume: 1200, returned: 950 },
          },
          pots: { 'slots-1': 500 },
          timestamp: '2026-01-02T03:04:05Z',
        },
      });
    const app = await createApp();

    const response = await request(app).get('/api/casino/floor/status');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      source: 'rust-game-dev-sidecar',
      updated_at: '2026-01-02T03:04:05Z',
      games_available: 2,
      players: { active: null, instrumented: false },
      totals: { plays: 12, wins: 4, volume: 1200, returned: 950, house_net: 250 },
      games: [{ game_id: 'slots-1', pot: 500 }, { game_id: 'roulette-1', pot: null }],
    });
    expect(mocks.request.mock.calls.map(([config]) => config.url)).toEqual([
      '/api/v1/game-dev/casino/games',
      '/api/v1/game-dev/casino/stats',
    ]);
  });

  it('returns an explicit upstream error instead of presenting fabricated status', async () => {
    mocks.request.mockRejectedValueOnce(new Error('sidecar offline'));
    const app = await createApp();

    const response = await request(app).get('/api/casino/floor/status');

    expect(response.status).toBe(502);
    expect(response.body.error).toBe('casino_floor_unavailable');
  });

  it('rejects malformed sidecar stats instead of coercing them to zero', async () => {
    mocks.request
      .mockResolvedValueOnce({
        status: 200,
        data: {
          games: [
            {
              game_id: 'slots-1',
              name: 'Slots',
              type: 'slots',
              source: 'builtin',
              provably_fair: true,
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          games: { 'slots-1': null },
          timestamp: '2026-01-02T03:04:05Z',
        },
      });
    const app = await createApp();

    const response = await request(app).get('/api/casino/floor/status');

    expect(response.status).toBe(502);
    expect(response.body.error).toBe('casino_floor_unavailable');
  });
});
