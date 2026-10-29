import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.stubEnv('REDIS_URL', '');

import { getAllActiveHeartbeats, redisCache } from './redisCache.js';

describe('RedisCache', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should batch heartbeat fetches to avoid N+1 Redis round trips', async () => {
    const keyValues = ['byebut:cache:heartbeat:device-1', 'byebut:cache:heartbeat:device-2'];

    const client = {
      scanIterator: vi.fn().mockReturnValue(
        (async function* () {
          for (const key of keyValues) {
            yield key;
          }
        })()
      ),
      mGet: vi
        .fn()
        .mockResolvedValue([
          JSON.stringify({ device_id: 'device-1', user_id: 'user-1', status: 'online' }),
          JSON.stringify({ device_id: 'device-2', user_id: 'user-2', status: 'online' }),
        ]),
      get: vi.fn(),
    };

    (redisCache as any).client = client;
    (redisCache as any).connected = true;
    (redisCache as any).initPromise = Promise.resolve();

    const heartbeats = await getAllActiveHeartbeats();

    expect(client.scanIterator).toHaveBeenCalledWith({
      MATCH: 'byebut:cache:heartbeat:*',
      COUNT: 100,
    });
    expect(client.mGet).toHaveBeenCalledWith(keyValues);
    expect(client.get).not.toHaveBeenCalled();
    expect(heartbeats).toHaveLength(2);
  });
});
