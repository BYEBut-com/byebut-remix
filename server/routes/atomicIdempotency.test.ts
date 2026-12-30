// @vitest-environment node
/**
 * Concurrency & Idempotency tests for atomic RPC endpoints:
 *   - POST /api/v1/tasacion-keys/checkout (Idempotency-Key + advisory lock RPC)
 *   - POST /api/v1/custody/shipments/:id/custody-transfer (custody_ingest_event_atomic)
 */

import express from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../middleware/auth.js', () => ({
  requireAuthDevBypass: (req: any, _res: any, next: any) => {
    req.user = { id: 'user-1', email: 'u@x.com', role: 'user' };
    next();
  },
}));

vi.mock('../services/apiKeys.js', () => ({
  createApiKey: vi.fn(),
  listApiKeys: vi.fn(),
  validateApiKey: vi.fn(),
}));

vi.mock('../services/mercadoPago.js', () => ({
  createDataApiSubscription: vi.fn(),
  createMediaforgePlanSubscription: vi.fn(),
  cancelPreapprovalSubscription: vi.fn(),
}));

vi.mock('../services/dataAnalyticsService.js', () => ({
  createDataAnalyticsSubscription: vi.fn(),
}));

const rpcStore = new Map<string, { status: string; response?: Record<string, unknown> }>();
const custodyStore = new Map<string, Record<string, unknown>>();

const supabaseFromMock = vi.fn();
const supabaseRpcMock = vi.fn();

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: {
    from: (...args: unknown[]) => supabaseFromMock(...args),
    rpc: (...args: unknown[]) => supabaseRpcMock(...args),
  },
}));

import { createDataApiSubscription } from '../services/mercadoPago.js';
import { createDataAnalyticsSubscription } from '../services/dataAnalyticsService.js';

const mockedMpPlan = vi.mocked(createDataApiSubscription);
const mockedCreateDataSub = vi.mocked(createDataAnalyticsSubscription);

function supabaseChain(result: { data?: unknown; error?: unknown }) {
  const chain: any = {};
  for (const m of [
    'select',
    'or',
    'eq',
    'neq',
    'not',
    'in',
    'like',
    'order',
    'limit',
    'insert',
    'update',
  ]) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => result);
  chain.single = vi.fn(async () => result);
  chain.then = (resolve: any) => resolve(result);
  return chain;
}

describe('atomic RPC idempotency & concurrency', () => {
  let app: express.Express;

  beforeAll(async () => {
    const tasacionMod = await import('./tasacionKeys.js');
    const custodyMod = await import('./custody.js');
    app = express();
    app.use(express.json());
    app.use('/api/v1/tasacion-keys', tasacionMod.default);
    app.use('/api/v1/custody', custodyMod.custodyRouter);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    rpcStore.clear();
    custodyStore.clear();

    supabaseFromMock.mockImplementation((table: string) => {
      if (table === 'organizations') {
        return supabaseChain({ data: [{ id: 'org-1', name: 'Org 1', slug: 'org-1' }] });
      }
      if (table === 'organization_members') {
        return supabaseChain({ data: [] });
      }
      if (table === 'data_analytics_subscriptions') {
        return supabaseChain({ data: null });
      }
      if (table === 'subscriptions') {
        return supabaseChain({ data: null, error: null });
      }
      if (table === 'shipments') {
        return supabaseChain({
          data: {
            id: 'ship-1',
            org_id: 'org-1',
            tracking_number: 'TRK-001',
            status: 'created',
            head_hash: null,
          },
        });
      }
      if (table === 'custody_events') {
        return supabaseChain({ data: null });
      }
      return supabaseChain({ data: null, error: null });
    });

    supabaseRpcMock.mockImplementation(async (fn: string, params: Record<string, unknown>) => {
      if (fn === 'checkout_acquire_idempotency_atomic') {
        const key = `${params.p_scope}:${params.p_org_id}:${params.p_idempotency_key}`;
        const existing = rpcStore.get(key);
        if (existing?.status === 'completed') {
          return { data: { ok: true, action: 'replay', response: existing.response }, error: null };
        }
        if (existing?.status === 'in_progress') {
          return { data: { ok: true, action: 'in_progress' }, error: null };
        }
        rpcStore.set(key, { status: 'in_progress' });
        return { data: { ok: true, action: 'acquired' }, error: null };
      }
      if (fn === 'checkout_complete_idempotency_atomic') {
        const key = `${params.p_scope}:${params.p_org_id}:${params.p_idempotency_key}`;
        rpcStore.set(key, {
          status: String(params.p_status),
          response: (params.p_response_json as Record<string, unknown>) ?? undefined,
        });
        return { data: { ok: true }, error: null };
      }
      if (fn === 'custody_ingest_event_atomic') {
        const key = `${params.p_shipment_id}:${params.p_idempotency_key}`;
        if (params.p_idempotency_key && custodyStore.has(key)) {
          const prev = custodyStore.get(key)!;
          return { data: { ...prev, ok: true, idempotent: true }, error: null };
        }
        const rec = {
          ok: true,
          idempotent: false,
          event: { id: 'ev-1', seq: params.p_seq, event_hash: params.p_event_hash },
          shipment_status: params.p_new_status,
          seq: params.p_seq,
          event_hash: params.p_event_hash,
        };
        if (params.p_idempotency_key) {
          custodyStore.set(key, rec);
        }
        return { data: rec, error: null };
      }
      return { data: null, error: null };
    });

    mockedCreateDataSub.mockResolvedValue({ id: 'dsub-1' } as any);
    mockedMpPlan.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { initPoint: 'https://mp.test/checkout', preapprovalPlanId: 'mp-1' } as any;
    });
  });

  it('prevents duplicate checkout creation on concurrent requests with same Idempotency-Key', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/tasacion-keys/checkout')
        .set('Idempotency-Key', 'idem-concurrent-1')
        .send({ org_id: 'org-1' }),
      request(app)
        .post('/api/v1/tasacion-keys/checkout')
        .set('Idempotency-Key', 'idem-concurrent-1')
        .send({ org_id: 'org-1' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(mockedMpPlan).toHaveBeenCalledTimes(1);

    // Retry after completion replays cached response without calling MP again
    const r3 = await request(app)
      .post('/api/v1/tasacion-keys/checkout')
      .set('Idempotency-Key', 'idem-concurrent-1')
      .send({ org_id: 'org-1' });
    expect(r3.status).toBe(200);
    expect(r3.body.idempotent).toBe(true);
    expect(mockedMpPlan).toHaveBeenCalledTimes(1);
  });

  it('replays custody-transfer atomically with the same Idempotency-Key', async () => {
    const first = await request(app)
      .post('/api/v1/custody/shipments/ship-1/custody-transfer')
      .set('Idempotency-Key', 'cust-idem-1')
      .send({ to_actor_id: 'carrier-2', to_actor_type: 'api_key' });
    expect(first.status).toBe(201);
    expect(supabaseRpcMock).toHaveBeenCalledWith(
      'custody_ingest_event_atomic',
      expect.objectContaining({
        p_shipment_id: 'ship-1',
        p_idempotency_key: 'cust-idem-1',
        p_to_actor_id: 'carrier-2',
      })
    );

    const replay = await request(app)
      .post('/api/v1/custody/shipments/ship-1/custody-transfer')
      .set('Idempotency-Key', 'cust-idem-1')
      .send({ to_actor_id: 'carrier-2', to_actor_type: 'api_key' });
    expect(replay.status).toBe(200);
    expect(replay.body.idempotent).toBe(true);
    expect(replay.body.event_hash).toBe(first.body.event_hash);
  });
});
