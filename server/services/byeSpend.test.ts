import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: { rpc: mocks.rpc, from: mocks.from },
}));

vi.mock('./logger.js', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import {
  BYE_SPEND_ITEMS,
  getSpendItem,
  SpendRequestSchema,
  spendBYE,
  getSpendHistory,
} from './byeSpend.js';

/** Mock de la cadena supabase.from() para bye_wallets / bye_spend_events. */
function mockFrom(table: string, result: { data?: unknown; error?: unknown }) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  Object.assign(builder, {
    select: chain,
    eq: chain,
    insert: chain,
    order: chain,
    limit: chain,
    single: vi.fn().mockResolvedValue(result),
    maybeSingle: vi.fn().mockResolvedValue(result),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve),
  });
  mocks.from.mockImplementation((t: string) => (t === table ? builder : builder));
  return builder;
}

describe('byeSpend — catálogo', () => {
  it('expone items con precios positivos', () => {
    expect(BYE_SPEND_ITEMS.length).toBeGreaterThan(0);
    for (const item of BYE_SPEND_ITEMS) {
      expect(item.unit_bye).toBeGreaterThan(0);
      expect(item.id).toMatch(/^[a-z_]+$/);
    }
  });

  it('getSpendItem resuelve y rechaza desconocidos', () => {
    expect(getSpendItem('oracle_prediction')?.unit_bye).toBe(2);
    expect(getSpendItem('no_existe')).toBeNull();
  });

  it('SpendRequestSchema valida item_id y quantity', () => {
    expect(SpendRequestSchema.parse({ item_id: 'oracle_prediction' }).quantity).toBe(1);
    expect(() => SpendRequestSchema.parse({ item_id: '' })).toThrow();
    expect(() => SpendRequestSchema.parse({ item_id: 'oracle_prediction', quantity: 0 })).toThrow();
    expect(() =>
      SpendRequestSchema.parse({ item_id: 'oracle_prediction', quantity: 1001 })
    ).toThrow();
  });
});

describe('spendBYE', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // bye_wallets existente → ensureWallet no inserta
    mockFrom('bye_wallets', {
      data: { wallet_address: 'a'.repeat(64), created_at: '2026-01-01' },
      error: null,
    });
  });

  it('delega en el RPC atómico con precio del catálogo (no del cliente)', async () => {
    mocks.rpc.mockResolvedValue({
      data: { ok: true, spend_id: 's1', tx_id: 't1', new_available: 8 },
      error: null,
    });

    const res = await spendBYE('user-1', {
      item_id: 'oracle_prediction',
      quantity: 3,
      reference_id: 'pred-123',
    });

    expect(res.ok).toBe(true);
    expect(res.new_available).toBe(8);
    expect(mocks.rpc).toHaveBeenCalledWith(
      'wallet_bye_spend_atomic',
      expect.objectContaining({
        p_user_id: 'user-1',
        p_amount_bye: 6, // 2 BYE × 3 — precio del catálogo
        p_item_id: 'oracle_prediction',
        p_quantity: 3,
        p_unit_price_bye: 2,
        p_reference_id: 'pred-123',
      })
    );
  });

  it('rechaza item desconocido sin tocar la DB', async () => {
    await expect(spendBYE('user-1', { item_id: 'trampa', quantity: 1 })).rejects.toThrow(
      'INVALID_ITEM'
    );
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('propaga INSUFFICIENT_BALANCE del RPC', async () => {
    mocks.rpc.mockResolvedValue({
      data: { ok: false, error: 'INSUFFICIENT_BALANCE', available: 1 },
      error: null,
    });
    await expect(spendBYE('user-1', { item_id: 'oracle_scenario', quantity: 1 })).rejects.toThrow(
      'SPEND_INSUFFICIENT_BALANCE'
    );
  });

  it('reporta already_spent como éxito idempotente', async () => {
    mocks.rpc.mockResolvedValue({
      data: { ok: true, already_spent: true, spend_id: 's9' },
      error: null,
    });
    const res = await spendBYE('user-1', {
      item_id: 'content_generation',
      reference_id: 'gen-1',
    });
    expect(res.ok).toBe(true);
    expect(res.already_spent).toBe(true);
  });
});

describe('getSpendHistory', () => {
  it('consulta bye_spend_events del usuario', async () => {
    const events = [{ id: 'e1', item_id: 'oracle_prediction', amount_bye: 2 }];
    const builder: Record<string, unknown> = {};
    const chain = () => builder;
    Object.assign(builder, {
      select: chain,
      eq: chain,
      order: chain,
      limit: vi.fn().mockResolvedValue({ data: events, error: null }),
      then: (resolve: (v: unknown) => unknown) =>
        Promise.resolve({ data: events, error: null }).then(resolve),
    });
    mocks.from.mockReturnValue(builder);

    const res = await getSpendHistory('user-1', 10);
    expect(res).toEqual(events);
  });
});
