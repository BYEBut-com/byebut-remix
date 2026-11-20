/**
 * Unit Tests for Layer 2 Wallet endpoints (off-chain ledger + RPC atómico)
 * POST /api/v1/layer2/transfer
 * POST /api/v1/layer2/stake
 * GET  /api/v1/layer2/transfers
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express, { Express } from 'express';
import layer2WalletRouter from './layer2Wallet.js';
import { errorHandler } from '../middleware/errorHandler.js';

// Mock Supabase
vi.mock('../services/supabaseClient.js', () => {
  return {
    verifySupabaseToken: vi.fn(async (token: string) => {
      if (token === 'valid-user-jwt') {
        return {
          id: '11111111-1111-1111-1111-111111111111',
          email: 'user@example.com',
          role: 'authenticated',
          aud: 'authenticated',
        };
      }
      if (token === 'other-user-jwt') {
        return {
          id: '22222222-2222-2222-2222-222222222222',
          email: 'other@example.com',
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

import { supabaseAdmin } from '../services/supabaseClient.js';

describe('Layer 2 Wallet (off-chain atomic ledger)', () => {
  let app: Express;
  const testUserId = '11111111-1111-1111-1111-111111111111';
  const testWalletAddress = 'a'.repeat(64);
  const recipientAddress = 'b'.repeat(64);

  const walletTableMock = (table: string, opts: { walletExists?: boolean } = {}) => {
    const walletExists = opts.walletExists !== false;
    if (table === 'bye_wallets') {
      const walletData = walletExists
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
    return null;
  };

  const mockBaseTables = (opts: { walletExists?: boolean; recipientUserId?: string | null } = {}) => {
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      const base = walletTableMock(table, opts);
      if (base) return base;
      if (table === 'bye_wallets' && opts.recipientUserId !== undefined) {
        // ya cubierto arriba; placeholder
      }
      return {};
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    app = express();
    app.use(express.json());
    app.use('/api/v1/layer2', layer2WalletRouter);
    app.use(errorHandler);
    mockBaseTables();
  });

  describe('POST /transfer', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app)
        .post('/api/v1/layer2/transfer')
        .send({ to_address: recipientAddress, amount: 10 });
      expect(res.status).toBe(401);
    });

    it('rejects invalid address format with 400', async () => {
      const res = await request(app)
        .post('/api/v1/layer2/transfer')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ to_address: 'not-an-address', amount: 10 });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    });

    it('rejects self-transfer without calling the RPC', async () => {
      const res = await request(app)
        .post('/api/v1/layer2/transfer')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ to_address: testWalletAddress, amount: 10 });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('SELF_TRANSFER');
      expect(supabaseAdmin.rpc).not.toHaveBeenCalled();
    });

    it('executes transfer via atomic RPC and returns tx_id', async () => {
      // recipient lookup → no wallet found (to_user_id null)
      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'bye_wallets') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { wallet_address: testWalletAddress, user_id: testUserId },
                  error: null,
                }),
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
        return {};
      });
      // OJO: el lookup del recipient usa la misma tabla; el mock devuelve la
      // wallet del usuario para ambas queries → to_user_id = testUserId.
      // Para este test alcanza: el RPC recibe p_to_user y decide.
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: { ok: true, tx_id: 'tx-abc-123', from: testWalletAddress, available: 90 },
        error: null,
      });

      const res = await request(app)
        .post('/api/v1/layer2/transfer')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ to_address: recipientAddress, amount: 10 });

      expect(res.status).toBe(200);
      expect(res.body.tx_id).toBe('tx-abc-123');
      expect(res.body.from).toBe(testWalletAddress);
      expect(res.body.to).toBe(recipientAddress);
      expect(res.body.amount).toBe(10);
      expect(supabaseAdmin.rpc).toHaveBeenCalledWith(
        'wallet_transfer_atomic',
        expect.objectContaining({
          p_from_user: testUserId,
          p_to_address: recipientAddress,
          p_amount: 10,
        })
      );
    });

    it('maps INSUFFICIENT_BALANCE from RPC to 400', async () => {
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: { ok: false, error: 'INSUFFICIENT_BALANCE', available: 5 },
        error: null,
      });

      const res = await request(app)
        .post('/api/v1/layer2/transfer')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ to_address: recipientAddress, amount: 100 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INSUFFICIENT_BALANCE');
    });

    it('returns 500 when the RPC itself fails', async () => {
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: null,
        error: { message: 'connection lost' },
      });

      const res = await request(app)
        .post('/api/v1/layer2/transfer')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ to_address: recipientAddress, amount: 10 });

      expect(res.status).toBe(500);
    });

    it('double-spend is impossible: every transfer goes through the atomic RPC (no TS-side balance read-then-write)', async () => {
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: { ok: false, error: 'INSUFFICIENT_BALANCE', available: 0 },
        error: null,
      });

      // Dos transfers concurrentes del mismo monto: ambas llegan al RPC,
      // que serializa por advisory lock y decide atómicamente.
      const [r1, r2] = await Promise.all([
        request(app)
          .post('/api/v1/layer2/transfer')
          .set('Authorization', 'Bearer valid-user-jwt')
          .send({ to_address: recipientAddress, amount: 50 }),
        request(app)
          .post('/api/v1/layer2/transfer')
          .set('Authorization', 'Bearer valid-user-jwt')
          .send({ to_address: recipientAddress, amount: 50 }),
      ]);

      expect(supabaseAdmin.rpc).toHaveBeenCalledTimes(2);
      expect(supabaseAdmin.rpc).toHaveBeenCalledWith(
        'wallet_transfer_atomic',
        expect.anything()
      );
      // En este mock ambas fallan por saldo; en producción el lock garantiza
      // que a lo sumo UNA de dos transfers que juntas exceden el saldo pase.
      expect([r1.status, r2.status]).toEqual([400, 400]);
    });
  });

  describe('POST /stake', () => {
    it('executes stake via atomic RPC and returns position_id', async () => {
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: { ok: true, position_id: 'pos-uuid-1', staked_amount: 25, available: 75 },
        error: null,
      });

      const res = await request(app)
        .post('/api/v1/layer2/stake')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ amount: 25 });

      expect(res.status).toBe(200);
      expect(res.body.position_id).toBe('pos-uuid-1');
      expect(res.body.staked_amount).toBe(25);
      expect(supabaseAdmin.rpc).toHaveBeenCalledWith(
        'wallet_stake_atomic',
        expect.objectContaining({ p_user_id: testUserId, p_amount: 25 })
      );
    });

    it('maps INSUFFICIENT_BALANCE from stake RPC to 400', async () => {
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: { ok: false, error: 'INSUFFICIENT_BALANCE', available: 3 },
        error: null,
      });

      const res = await request(app)
        .post('/api/v1/layer2/stake')
        .set('Authorization', 'Bearer valid-user-jwt')
        .send({ amount: 100 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('INSUFFICIENT_BALANCE');
    });
  });

  describe('GET /transfers', () => {
    it('returns sent and received transfers for the user', async () => {
      (supabaseAdmin.from as any).mockImplementation((table: string) => {
        if (table === 'wallet_transfers') {
          return {
            select: vi.fn(() => ({
              or: vi.fn(() => ({
                order: vi.fn(() => ({
                  limit: vi.fn().mockResolvedValue({
                    data: [
                      {
                        id: 't1',
                        user_id: testUserId,
                        to_user_id: null,
                        from_address: testWalletAddress,
                        to_address: recipientAddress,
                        amount_bye: 10,
                        tx_id: 'tx1',
                        status: 'completed',
                        created_at: '2026-11-17T00:00:00Z',
                      },
                      {
                        id: 't2',
                        user_id: 'other',
                        to_user_id: testUserId,
                        from_address: recipientAddress,
                        to_address: testWalletAddress,
                        amount_bye: 5,
                        tx_id: 'tx2',
                        status: 'completed',
                        created_at: '2026-11-16T00:00:00Z',
                      },
                    ],
                    error: null,
                  }),
                })),
              })),
            })),
          };
        }
        return {};
      });

      const res = await request(app)
        .get('/api/v1/layer2/transfers?limit=10')
        .set('Authorization', 'Bearer valid-user-jwt');

      expect(res.status).toBe(200);
      expect(res.body.transfers).toHaveLength(2);
      expect(res.body.transfers[0].direction).toBe('sent');
      expect(res.body.transfers[0].counterparty_address).toBe(recipientAddress);
      expect(res.body.transfers[1].direction).toBe('received');
      expect(res.body.transfers[1].counterparty_address).toBe(recipientAddress);
    });
  });
});
