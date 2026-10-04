/**
 * ByeBut Backend - Subscription Event Emitter
 *
 * EventEmitter nativo Node.js para manejar GraphQL subscriptions sin
 * dependencias externas (graphql-subscriptions, graphql-ws no instalados).
 *
 * Patrón: Async Generator + EventEmitter.
 * Cada resolver de Subscription llama a `getAsyncIterator(topic)` y
 * recibe un AsyncIterator que se completa cuando el cliente desconecta.
 *
 * Uso:
 *   import { subscriptionEmitter, getAsyncIterator, publishSubscriptionEvent } from './subscriptionEventEmitter.js';
 *
 * Publicar evento:
 *   publishSubscriptionEvent('realTimeMetricsUpdated:org-123', { payload });
 *
 * Suscribirse (en resolver):
 *   subscribe: (_, { organizationId }) =>
 *     getAsyncIterator(`realTimeMetricsUpdated:${organizationId}`)
 */

import { EventEmitter } from 'node:events';

// ─── Tipos ───────────────────────────────────────────────────────────────────

export interface SubscriptionEvent<T = unknown> {
  topic: string;
  payload: T;
  timestamp: string;
}

export type SubscriptionTopic =
  | `realTimeMetricsUpdated:${string}`
  | `deviceStatusChange:${string}`
  | `screenTimeUpdate:${string}`;

// ─── Singleton Emitter ────────────────────────────────────────────────────────

class SubscriptionEventEmitter extends EventEmitter {
  /** Active iterator count per topic — for observability */
  private readonly _activeSubs = new Map<string, number>();

  constructor() {
    super();
    // Allow many concurrent subscribers (1 per connected client per topic)
    this.setMaxListeners(500);
  }

  /** Count of active subscribers for a given topic */
  activeSubscriberCount(topic: string): number {
    return this._activeSubs.get(topic) ?? 0;
  }

  /** Register a subscriber (called by getAsyncIterator) */
  _incrementSub(topic: string): void {
    this._activeSubs.set(topic, (this._activeSubs.get(topic) ?? 0) + 1);
  }

  /** Unregister a subscriber (called on iterator cleanup) */
  _decrementSub(topic: string): void {
    const current = this._activeSubs.get(topic) ?? 0;
    if (current <= 1) {
      this._activeSubs.delete(topic);
    } else {
      this._activeSubs.set(topic, current - 1);
    }
  }

  /** All currently active topics */
  activeTopics(): string[] {
    return Array.from(this._activeSubs.keys());
  }
}

export const subscriptionEmitter = new SubscriptionEventEmitter();

// ─── Async Iterator Factory ───────────────────────────────────────────────────

/**
 * Returns an AsyncIterator that yields payloads published to `topic`.
 * The iterator completes when `return()` is called (client disconnects).
 *
 * @param topic - e.g. `realTimeMetricsUpdated:org-123`
 */
export function getAsyncIterator<T = unknown>(
  topic: string,
): AsyncIterableIterator<T> {
  const pullQueue: Array<(value: IteratorResult<T>) => void> = [];
  const pushQueue: T[] = [];
  let done = false;

  function pushValue(payload: T): void {
    if (done) return;
    if (pullQueue.length > 0) {
      // Consumer is waiting — resolve immediately
      const resolve = pullQueue.shift()!;
      resolve({ value: payload, done: false });
    } else {
      // Buffer until consumer catches up (max 50 items to avoid memory leak)
      if (pushQueue.length < 50) {
        pushQueue.push(payload);
      }
    }
  }

  function handler(event: SubscriptionEvent<T>): void {
    pushValue(event.payload);
  }

  subscriptionEmitter.on(topic, handler);
  subscriptionEmitter._incrementSub(topic);

  return {
    next(): Promise<IteratorResult<T>> {
      if (pushQueue.length > 0) {
        return Promise.resolve({ value: pushQueue.shift()!, done: false });
      }
      if (done) {
        return Promise.resolve({ value: undefined as unknown as T, done: true });
      }
      return new Promise<IteratorResult<T>>((resolve) => {
        pullQueue.push(resolve);
      });
    },

    return(): Promise<IteratorResult<T>> {
      done = true;
      subscriptionEmitter.off(topic, handler);
      subscriptionEmitter._decrementSub(topic);
      // Drain pending pull waiters
      for (const resolve of pullQueue) {
        resolve({ value: undefined as unknown as T, done: true });
      }
      pullQueue.length = 0;
      return Promise.resolve({ value: undefined as unknown as T, done: true });
    },

    throw(err?: unknown): Promise<IteratorResult<T>> {
      done = true;
      subscriptionEmitter.off(topic, handler);
      subscriptionEmitter._decrementSub(topic);
      return Promise.reject(err);
    },

    [Symbol.asyncIterator]() {
      return this;
    },
  };
}

// ─── Publish Helper ───────────────────────────────────────────────────────────

/**
 * Publish a payload to all subscribers of `topic`.
 * Safe to call even when there are 0 subscribers.
 *
 * @param topic - must match the topic used in getAsyncIterator
 * @param payload - the data to deliver
 */
export function publishSubscriptionEvent<T = unknown>(
  topic: string,
  payload: T,
): void {
  const event: SubscriptionEvent<T> = {
    topic,
    payload,
    timestamp: new Date().toISOString(),
  };
  subscriptionEmitter.emit(topic, event);
}

// ─── Topic Builders (type-safe helpers) ──────────────────────────────────────

export const Topics = {
  realTimeMetrics: (organizationId: string) =>
    `realTimeMetricsUpdated:${organizationId}` as const,

  deviceStatus: (organizationId: string) =>
    `deviceStatusChange:${organizationId}` as const,

  screenTime: (organizationId: string) =>
    `screenTimeUpdate:${organizationId}` as const,
} as const;
