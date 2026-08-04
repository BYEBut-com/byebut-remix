/**
 * ByeBut Backend – Nonce Store
 *
 * In-memory replay-protection store for Ed25519-signed heartbeat/ack nonces.
 *
 * Security properties:
 *  - Each nonce is scoped to its device_id, so a nonce from device A
 *    cannot be replayed against device B.
 *  - Nonces are retained for NONCE_WINDOW_MS (5 minutes), which must be
 *    >= the timestamp-skew window (60 s) to guarantee no replay is possible
 *    within the validity window of a legitimate request.
 *  - Expired entries are purged lazily on every write and by a background
 *    interval, keeping memory bounded even under high device counts.
 *  - forceEvict(deviceId) removes ALL nonces for a device immediately —
 *    useful when a device is reset/re-paired (invalidates all outstanding
 *    signed messages from the old key material).
 *
 * NOTE: This implementation is single-process. If you run multiple backend
 * replicas behind a load balancer, replace this with a Redis-backed store
 * (SET NX with TTL) to prevent cross-replica replay.
 */

import { logger } from './logger.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** How long a nonce is remembered (must be > timestamp skew window). */
const NONCE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

/** How often the background GC sweeps the store. */
const GC_INTERVAL_MS = 60 * 1000; // 1 minute

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

/** Composite key: "<device_id>:<nonce>" */
type NonceKey = string;

/** Unix-ms timestamp of when the nonce was first seen */
type SeenAt = number;

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

export class NonceStore {
  private readonly store = new Map<NonceKey, SeenAt>();
  private gcTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Start background GC so the map doesn't grow unbounded
    this.gcTimer = setInterval(() => this.gc(), GC_INTERVAL_MS);
    // Allow the process to exit even if this timer is still running
    if (this.gcTimer.unref) {
      this.gcTimer.unref();
    }
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /**
   * Check whether `nonce` has been seen for `deviceId` in the last
   * NONCE_WINDOW_MS, then record it.
   *
   * @returns `true` if the nonce is a replay (caller MUST reject the request)
   */
  checkAndInsert(deviceId: string, nonce: string): boolean {
    const key: NonceKey = `${deviceId}:${nonce}`;
    const now = Date.now();

    const seenAt = this.store.get(key);
    if (seenAt !== undefined && now - seenAt < NONCE_WINDOW_MS) {
      logger.warn('[NonceStore] Replay detected', {
        deviceId,
        // Log only the first 8 chars of the nonce — enough for debugging,
        // not enough to reconstruct the full value.
        nonce_prefix: nonce.slice(0, 8),
        seenAt,
        ageMs: now - seenAt,
      });
      return true; // replay
    }

    // Opportunistic GC before inserting
    this.gc();
    this.store.set(key, now);
    return false; // fresh nonce
  }

  /**
   * Remove ALL nonces belonging to `deviceId` from the store immediately.
   *
   * Call this when a device is:
   *  - re-paired (new key material issued)
   *  - deleted by the parent
   *  - force-reconciled (clears stale signed messages from the old session)
   *
   * @returns number of nonces evicted
   */
  forceEvict(deviceId: string): number {
    const prefix = `${deviceId}:`;
    let evicted = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        evicted++;
      }
    }
    if (evicted > 0) {
      logger.info('[NonceStore] Force-evicted nonces for device', { deviceId, evicted });
    }
    return evicted;
  }

  /**
   * Return the number of active (non-expired) nonces recorded for a given device.
   * Useful for monitoring endpoints and rate-limit heuristics.
   */
  deviceNonceCount(deviceId: string): number {
    const prefix = `${deviceId}:`;
    const now = Date.now();
    let count = 0;
    for (const [key, seenAt] of this.store) {
      if (key.startsWith(prefix) && now - seenAt < NONCE_WINDOW_MS) {
        count++;
      }
    }
    return count;
  }

  /**
   * Snapshot of store health for monitoring/debug endpoints.
   * Does NOT include raw nonce values to avoid accidental secret leakage.
   */
  stats(): { totalEntries: number; windowMs: number } {
    return {
      totalEntries: this.store.size,
      windowMs: NONCE_WINDOW_MS,
    };
  }

  /** Current number of tracked nonces (for tests). */
  get size(): number {
    return this.store.size;
  }

  /** Tear down the GC timer (useful in tests). */
  destroy(): void {
    if (this.gcTimer) {
      clearInterval(this.gcTimer);
      this.gcTimer = null;
    }
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  /** Remove all entries older than NONCE_WINDOW_MS. */
  private gc(): void {
    const cutoff = Date.now() - NONCE_WINDOW_MS;
    let pruned = 0;
    for (const [key, seenAt] of this.store) {
      if (seenAt < cutoff) {
        this.store.delete(key);
        pruned++;
      }
    }
    if (pruned > 0) {
      logger.debug('[NonceStore] GC pruned expired nonces', {
        pruned,
        remaining: this.store.size,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const nonceStore = new NonceStore();
