/**
 * Frontend Resilience Primitives (Offline-First)
 *
 * - ClientCircuitBreaker: fails fast when backend is degraded (timeout >= 800ms or 5xx).
 * - OfflineOutboxQueue: persists pending mutations in localStorage with stable
 *   Idempotency-Key values and drains cleanly when connectivity returns.
 */

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export const DEFAULT_FAST_TIMEOUT_MS = 800;

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  successThreshold?: number;
  cooldownMs?: number;
  now?: () => number;
}

export class ClientCircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private openedAt = 0;

  private readonly failureThreshold: number;
  private readonly successThreshold: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(options: CircuitBreakerOptions = {}) {
    this.failureThreshold = Math.max(1, options.failureThreshold ?? 3);
    this.successThreshold = Math.max(1, options.successThreshold ?? 1);
    this.cooldownMs = Math.max(500, options.cooldownMs ?? 15_000);
    this.now = options.now ?? (() => Date.now());
  }

  getState(): CircuitState {
    if (this.state === 'OPEN' && this.now() - this.openedAt >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
      this.consecutiveSuccesses = 0;
    }
    return this.state;
  }

  canRequest(): boolean {
    return this.getState() !== 'OPEN';
  }

  recordSuccess(): void {
    const current = this.getState();
    if (current === 'HALF_OPEN') {
      this.consecutiveSuccesses += 1;
      if (this.consecutiveSuccesses >= this.successThreshold) {
        this.reset();
      }
      return;
    }
    this.consecutiveFailures = 0;
  }

  recordFailure(): void {
    const current = this.getState();
    if (current === 'HALF_OPEN') {
      this.trip();
      return;
    }
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.trip();
    }
  }

  reset(): void {
    this.state = 'CLOSED';
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses = 0;
    this.openedAt = 0;
  }

  private trip(): void {
    this.state = 'OPEN';
    this.openedAt = this.now();
    this.consecutiveSuccesses = 0;
  }
}

export interface OutboxEntry {
  idempotencyKey: string;
  method: string;
  path: string;
  body?: unknown;
  tenantId?: string;
  enqueuedAt: string;
  attempts: number;
}

export interface OutboxFlushResult {
  sent: number;
  dropped: number;
  remaining: number;
}

export interface OutboxStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface OfflineOutboxOptions {
  storageKey?: string;
  maxEntries?: number;
  storage?: OutboxStorage | null;
}

export function generateIdempotencyKey(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `bb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function defaultBrowserStorage(): OutboxStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class OfflineOutboxQueue {
  private readonly storageKey: string;
  private readonly maxEntries: number;
  private readonly storage: OutboxStorage | null;
  private memoryFallback: OutboxEntry[] = [];
  private flushing = false;

  constructor(options: OfflineOutboxOptions = {}) {
    this.storageKey = options.storageKey ?? 'byebut.offline.outbox.v1';
    this.maxEntries = Math.max(1, options.maxEntries ?? 200);
    this.storage = options.storage === undefined ? defaultBrowserStorage() : options.storage;
  }

  list(): OutboxEntry[] {
    if (!this.storage) {
      return [...this.memoryFallback];
    }
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as OutboxEntry[]) : [];
    } catch {
      return [];
    }
  }

  size(): number {
    return this.list().length;
  }

  enqueue(input: Omit<OutboxEntry, 'enqueuedAt' | 'attempts'>): OutboxEntry {
    const entries = this.list();
    const existing = entries.find((item) => item.idempotencyKey === input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const entry: OutboxEntry = {
      ...input,
      enqueuedAt: new Date().toISOString(),
      attempts: 0,
    };

    entries.push(entry);
    if (entries.length > this.maxEntries) {
      entries.splice(0, entries.length - this.maxEntries);
    }
    this.save(entries);
    return entry;
  }

  clear(): void {
    this.save([]);
  }

  /**
   * Drains queued entries sequentially.
   *
   * - 2xx: considered delivered and removed.
   * - 4xx (except 408/429): dropped to avoid infinite poison-pill loops.
   * - 0 (network/timeout), 408, 429, 5xx: kept for retry with incremented attempts.
   */
  async flush(
    executor: (entry: OutboxEntry) => Promise<{ status: number }>
  ): Promise<OutboxFlushResult> {
    if (this.flushing) {
      return { sent: 0, dropped: 0, remaining: this.size() };
    }
    this.flushing = true;

    let sent = 0;
    let dropped = 0;
    try {
      const entries = this.list();
      const kept: OutboxEntry[] = [];

      for (const entry of entries) {
        try {
          const { status } = await executor(entry);
          if (status >= 200 && status < 300) {
            sent += 1;
          } else if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
            dropped += 1;
          } else {
            kept.push({ ...entry, attempts: entry.attempts + 1 });
          }
        } catch {
          kept.push({ ...entry, attempts: entry.attempts + 1 });
        }
      }

      this.save(kept);
      return { sent, dropped, remaining: kept.length };
    } finally {
      this.flushing = false;
    }
  }

  attachOnlineSync(executor: (entry: OutboxEntry) => Promise<{ status: number }>): () => void {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return () => undefined;
    }
    const handler = () => {
      void this.flush(executor);
    };
    window.addEventListener('online', handler);
    return () => {
      window.removeEventListener('online', handler);
    };
  }

  private save(entries: OutboxEntry[]): void {
    if (!this.storage) {
      this.memoryFallback = [...entries];
      return;
    }
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(entries));
    } catch {
      // Storage quota or privacy mode fallback: keep in memory for current session.
      this.memoryFallback = [...entries];
    }
  }
}
