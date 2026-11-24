import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.stubEnv('REDIS_URL', '');

// Mock del cliente canónico (lib/redis) — redisCache ahora delega en él
const mockScan = vi.fn();
const mockMget = vi.fn();

vi.mock('../lib/redis.js', () => ({
  getRedisClient: vi.fn(() => ({
    scan: mockScan,
    mget: mockMget,
    get: vi.fn(),
    setex: vi.fn(),
    del: vi.fn(),
    ping: vi.fn(),
    scanStream: vi.fn(),
  })),
}));

import { getAllActiveHeartbeats } from './redisCache.js';

describe('RedisCache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // scan devuelve [cursor, keys]; cursor '0' cierra el loop
    mockScan.mockResolvedValue([
      '0',
      ['byebut:cache:heartbeat:device-1', 'byebut:cache:heartbeat:device-2'],
    ]);
    mockMget.mockResolvedValue([
      JSON.stringify({ device_id: 'device-1', user_id: 'user-1', status: 'online' }),
      JSON.stringify({ device_id: 'device-2', user_id: 'user-2', status: 'online' }),
    ]);
  });

  it('should batch heartbeat fetches to avoid N+1 Redis round trips', async () => {
    const heartbeats = await getAllActiveHeartbeats();

    expect(mockScan).toHaveBeenCalledWith('0', 'MATCH', 'byebut:cache:heartbeat:*', 'COUNT', 100);
    expect(mockMget).toHaveBeenCalledWith(
      'byebut:cache:heartbeat:device-1',
      'byebut:cache:heartbeat:device-2'
    );
    expect(heartbeats).toHaveLength(2);
  });
});
