/**
 * Unit Tests for Layer 2 Subscription Payment Endpoint
 * POST /api/v1/layer2/subscription/pay
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Express } from 'express';
import layer2WalletRouter from './layer2Wallet.js';
import { errorHandler } from '../middleware/errorHandler.js';

// Mock layer2BridgeService
vi.mock('../services/layer2BridgeService.js', () => ({
  createLayer2Wallet: vi.fn(),
  getLayer2Balance: vi.fn(),
  executeLayer2Transfer: vi.fn(),
  executeLayer2Stake: vi.fn(),
  getLayer2MerkleRoot: vi.fn(),
  bridgeWalletState: vi.fn(),
  verifyBridgeReceipt: vi.fn(),
}));

// Mock Supabase
vi.mock('../services/supabaseClient.js', () => {
  return {
    verifySupabaseToken: vi.fn(async (token: string) => {
      if (token === 'valid-user-jwt') {
        return {
          id: '11111111-1111-1111-1111-111111111111',
          email: 'payer@example.com',
          role: 'authenticated',
          aud: 'authenticated',
        };
      }
      return null;
    }),
    supabaseAdmin: {
      from: vi.fn(),
      rpc: vi.fn(),
    },
  };
});

import * as layer2BridgeService from '../services/layer2BridgeService.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

describe('POST /api/v1/layer2/subscription/pay', () => {
  let app: Express;
  const testUserId = '11111111-1111-1111-1111-111111111111';
  const testWalletAddress = 'a'.repeat(64);

  beforeEach(() => {
    vi.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use('/api/v1/layer2', layer2WalletRouter);
    app.use(errorHandler);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app)
      .post('/api/v1/layer2/subscription/pay')
      .send({ plan_tier: 'basic', billing_cycle: 'monthly' });

    expect(res.status).toBe(401);
  });

  it('rejects invalid plan tier with 400', async () => {
    const res = await request(app)
      .post('/api/v1/layer2/subscription/pay')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({ plan_tier: 'invalid-tier' });

    expect(res.status).toBe(400);
  });

  // Mock chain helpers para el flujo off-chain (Postgres ledger + RPC atómico)
  const walletTableMock = (table: string, opts: { walletExists: boolean }) => {
    if (table === 'bye_wallets') {
      const walletData = opts.walletExists
        ? { wallet_address: testWalletAddress, created_at: new Date().toISOString() }
        : null;
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: walletData, error: null }),
          })),
        })),
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { wallet_address: testWalletAddress, created_at: new Date().toISOString() },
              error: null,
            }),
          })),
        })),
      };
    }
    if (table === 'subscriptions') {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            order: vi.fn(() => ({
              limit: vi.fn(() => ({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              })),
            })),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          })),
        })),
      };
    }
    return null;
  };

  const mockWalletTables = (opts: { walletExists: boolean }) => {
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      return walletTableMock(table, opts) ?? {};
    });
  };

  const mockPayRpc = (result: Record<string, unknown>) => {
    (supabaseAdmin.rpc as any).mockResolvedValue({ data: result, error: null });
  };

  it('provisions wallet on demand and rejects with INSUFFICIENT_BALANCE when balance is zero', async () => {
    mockWalletTables({ walletExists: false });
    mockPayRpc({ ok: false, error: 'INSUFFICIENT_BALANCE', available: 0, required: 69.9 });

    const res = await request(app)
      .post('/api/v1/layer2/subscription/pay')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({ plan_tier: 'basic', billing_cycle: 'monthly' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith(
      'wallet_pay_subscription_atomic',
      expect.objectContaining({ p_user_id: testUserId, p_amount_bye: 69.9 })
    );
  });

  it('rejects payment if user has insufficient $BYE balance with 400', async () => {
    mockWalletTables({ walletExists: true });
    mockPayRpc({ ok: false, error: 'INSUFFICIENT_BALANCE', available: 10, required: 69.9 });

    const res = await request(app)
      .post('/api/v1/layer2/subscription/pay')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({ plan_tier: 'basic', billing_cycle: 'monthly' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INSUFFICIENT_BALANCE');
  });

  it('successfully executes subscription payment with $BYE via atomic RPC', async () => {
    mockWalletTables({ walletExists: true });
    mockPayRpc({
      ok: true,
      tx_id: 'tx-uuid-1234',
      subscription_id: 'sub-existing-uuid',
      new_available: 430.1,
    });

    const res = await request(app)
      .post('/api/v1/layer2/subscription/pay')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({ plan_tier: 'basic', billing_cycle: 'monthly' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.subscription_id).toBe('sub-existing-uuid');
    expect(res.body.plan_type).toBe('family-monthly');
    expect(res.body.amount_bye).toBe(69.9);
    expect(res.body.equivalent_usd).toBe(6.99);
    expect(res.body.tx_id).toBe('tx-uuid-1234');
    expect(res.body.new_balance).toBe(430.1);
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith(
      'wallet_pay_subscription_atomic',
      expect.objectContaining({
        p_plan_type: 'family-monthly',
        p_billing_cycle: 'monthly',
        p_max_devices: expect.any(Number),
      })
    );
  });
});

describe('POST /api/v1/layer2/bridge/settle-l1', () => {
  let app: Express;
  const testUserId = '11111111-1111-1111-1111-111111111111';
  const testReceiptHash = 'BRIDGE_RECEIPT_11111111-1111-1111-1111-111111111111_1727700000_abcdef1234567890';
  const validEvmAddress = '0x1234567890123456789012345678901234567890';

  beforeEach(() => {
    vi.clearAllMocks();

    app = express();
    app.use(express.json());
    app.use('/api/v1/layer2', layer2WalletRouter);
    app.use(errorHandler);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app)
      .post('/api/v1/layer2/bridge/settle-l1')
      .send({
        receipt_hash: testReceiptHash,
        target_chain: 'base',
        l1_recipient_address: validEvmAddress,
      });

    expect(res.status).toBe(401);
  });

  it('rejects invalid EVM address with 400', async () => {
    const res = await request(app)
      .post('/api/v1/layer2/bridge/settle-l1')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({
        receipt_hash: testReceiptHash,
        target_chain: 'base',
        l1_recipient_address: 'invalid-address',
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects nonexistent receipt with 404', async () => {
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === 'layer2_bridge_receipts') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({ data: null, error: new Error('Not found') }),
            })),
          })),
        };
      }
      return {};
    });

    const res = await request(app)
      .post('/api/v1/layer2/bridge/settle-l1')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({
        receipt_hash: testReceiptHash,
        target_chain: 'base',
        l1_recipient_address: validEvmAddress,
      });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('RECEIPT_NOT_FOUND');
  });

  it('rejects already settled receipt with 400', async () => {
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === 'layer2_bridge_receipts') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'receipt-uuid-1',
                  user_id: testUserId,
                  receipt_hash: testReceiptHash,
                  status: 'confirmed',
                  offchain_tx_id: '0xprevious_tx_hash',
                },
                error: null,
              }),
            })),
          })),
        };
      }
      return {};
    });

    const res = await request(app)
      .post('/api/v1/layer2/bridge/settle-l1')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({
        receipt_hash: testReceiptHash,
        target_chain: 'base',
        l1_recipient_address: validEvmAddress,
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('ALREADY_SETTLED');
  });

  it('successfully settles bridge receipt on-chain', async () => {
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === 'layer2_bridge_receipts') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'receipt-uuid-1',
                  user_id: testUserId,
                  receipt_hash: testReceiptHash,
                  status: 'confirmed',
                  offchain_tx_id: null,
                },
                error: null,
              }),
            })),
          })),
          update: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({ error: null }),
          })),
        };
      }
      return {};
    });

    const res = await request(app)
      .post('/api/v1/layer2/bridge/settle-l1')
      .set('Authorization', 'Bearer valid-user-jwt')
      .send({
        receipt_hash: testReceiptHash,
        target_chain: 'base',
        l1_recipient_address: validEvmAddress,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.receipt_hash).toBe(testReceiptHash);
    expect(res.body.target_chain).toBe('base');
    expect(res.body.l1_recipient_address).toBe(validEvmAddress);
    expect(res.body.l1_tx_hash).toMatch(/^0x[a-f0-9]{64}$/);
    expect(res.body.status).toBe('settled');
  });
});
