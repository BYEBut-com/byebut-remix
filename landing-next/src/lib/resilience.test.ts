import { describe, expect, it, vi } from 'vitest';
import { ClientCircuitBreaker, OfflineOutboxQueue, type OutboxStorage } from './resilience';

function memoryStorage(): OutboxStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('ClientCircuitBreaker', () => {
  it('opens after failure threshold and recovers via half-open after cooldown', () => {
    let clock = 1_000;
    const breaker = new ClientCircuitBreaker({
      failureThreshold: 2,
      successThreshold: 1,
      cooldownMs: 5_000,
      now: () => clock,
    });

    expect(breaker.getState()).toBe('CLOSED');
    expect(breaker.canRequest()).toBe(true);

    breaker.recordFailure();
    expect(breaker.getState()).toBe('CLOSED');

    breaker.recordFailure();
    expect(breaker.getState()).toBe('OPEN');
    expect(breaker.canRequest()).toBe(false);

    clock += 5_000;
    expect(breaker.getState()).toBe('HALF_OPEN');
    expect(breaker.canRequest()).toBe(true);

    breaker.recordSuccess();
    expect(breaker.getState()).toBe('CLOSED');
  });

  it('re-opens immediately on failure in half-open', () => {
    let clock = 0;
    const breaker = new ClientCircuitBreaker({
      failureThreshold: 1,
      cooldownMs: 1_000,
      now: () => clock,
    });

    breaker.recordFailure();
    expect(breaker.getState()).toBe('OPEN');

    clock += 1_000;
    expect(breaker.getState()).toBe('HALF_OPEN');

    breaker.recordFailure();
    expect(breaker.getState()).toBe('OPEN');
  });
});

describe('OfflineOutboxQueue', () => {
  it('deduplicates by idempotency key and flushes only acknowledged items', async () => {
    const queue = new OfflineOutboxQueue({ storage: memoryStorage(), maxEntries: 10 });

    queue.enqueue({
      idempotencyKey: 'k1',
      method: 'POST',
      path: '/api/co2/event',
      body: { g: 10 },
    });
    queue.enqueue({
      idempotencyKey: 'k1',
      method: 'POST',
      path: '/api/co2/event',
      body: { g: 99 },
    });
    queue.enqueue({
      idempotencyKey: 'k2',
      method: 'POST',
      path: '/api/co2/event',
      body: { g: 20 },
    });
    queue.enqueue({
      idempotencyKey: 'k3',
      method: 'POST',
      path: '/api/co2/event',
      body: { g: 30 },
    });

    expect(queue.size()).toBe(3);

    const executor = vi
      .fn()
      .mockResolvedValueOnce({ status: 200 }) // k1 delivered
      .mockResolvedValueOnce({ status: 503 }) // k2 retried later
      .mockResolvedValueOnce({ status: 400 }); // k3 poison pill dropped

    const result = await queue.flush(executor);
    expect(result).toEqual({ sent: 1, dropped: 1, remaining: 1 });
    expect(queue.list().map((e) => e.idempotencyKey)).toEqual(['k2']);
    expect(queue.list()[0].attempts).toBe(1);
  });
});
