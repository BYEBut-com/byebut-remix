import { describe, expect, it, vi } from 'vitest';

vi.mock('./logger.js', () => ({
  logger: {
    warn: vi.fn(),
  },
}));

import { registerRedisCloser, shutdownRedisConnections } from './redisLifecycle.js';

describe('Redis lifecycle', () => {
  it('closes every registered client and consumes the callbacks once', async () => {
    const closeFirst = vi.fn().mockResolvedValue(undefined);
    const closeFailing = vi.fn().mockRejectedValue(new Error('disconnect failed'));

    registerRedisCloser('test-first', closeFirst);
    registerRedisCloser('test-failing', closeFailing);

    await expect(shutdownRedisConnections()).resolves.toBeUndefined();
    await shutdownRedisConnections();

    expect(closeFirst).toHaveBeenCalledOnce();
    expect(closeFailing).toHaveBeenCalledOnce();
  });
});
