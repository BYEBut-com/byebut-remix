import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock('@supabase/supabase-js', () => ({ createClient: createClientMock }));

import { GET } from './my-miners/route';

function configureSupabase({
  user = { id: 'authenticated-user' },
  authError = null,
  rows = [],
  queryError = null,
}: {
  user?: { id: string } | null;
  authError?: { status?: number } | null;
  rows?: Record<string, unknown>[] | null;
  queryError?: { code?: string } | null;
} = {}) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.order.mockReturnValue(query);
  query.limit.mockResolvedValue({ data: rows, error: queryError });

  const getUser = vi.fn().mockResolvedValue({ data: { user }, error: authError });
  createClientMock.mockReturnValue({ auth: { getUser }, from: vi.fn(() => query) });

  return { getUser, query };
}

describe('GET /api/v1/nft/my-miners', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable-test-key');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'must-not-be-used');
  });

  it('rejects unauthenticated requests before creating a database client', async () => {
    const response = await GET(new Request('http://localhost/api/v1/nft/my-miners'));

    expect(response.status).toBe(401);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('uses the authenticated owner, not caller-supplied user or wallet ids', async () => {
    const { getUser, query } = configureSupabase({
      rows: [
        {
          id: 'nft-1',
          token_id: 'token-1',
          name: 'Miner 1',
          rarity: 'Standard',
          certification_level: 'Silver',
          co2_kg: '12.5',
          energy_saved_kwh: '29.75',
          hours_disconnected: '30',
          daily_yield_kg: '0.01',
          daily_yield_usd: '0.5',
          estimated_roi: 12,
          purchase_price_usd: '62.5',
          current_value_usd: '68.75',
          status: 'active',
          token_uri: 'ipfs://token-1',
          image_url: null,
          blockchain_tx_hash: '0xabc',
          created_at: new Date().toISOString(),
        },
      ],
    });
    const request = new Request(
      'http://localhost/api/v1/nft/my-miners?userId=attacker&walletAddress=attacker-wallet',
      { headers: { cookie: 'byebut_session=valid-session' } }
    );

    const response = await GET(request);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(getUser).toHaveBeenCalledWith('valid-session');
    expect(createClientMock).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'publishable-test-key',
      expect.objectContaining({
        global: { headers: { Authorization: 'Bearer valid-session' } },
      })
    );
    expect(query.eq).toHaveBeenCalledWith('owner_id', 'authenticated-user');
    expect(query.eq).not.toHaveBeenCalledWith('user_id', 'attacker');
    expect(body.miners[0]).toMatchObject({ tokenId: 'token-1', priceUSD: 62.5, txHash: '0xabc' });
    expect(body.miners[0].walletOwner).toBeUndefined();
  });

  it('rejects an invalid session', async () => {
    configureSupabase({ user: null, authError: { status: 401 } });

    const response = await GET(
      new Request('http://localhost/api/v1/nft/my-miners', {
        headers: { authorization: 'Bearer invalid-session' },
      })
    );

    expect(response.status).toBe(401);
  });

  it('returns unavailable instead of demo miners when the NFT schema is missing', async () => {
    configureSupabase({ queryError: { code: 'PGRST205' } });

    const response = await GET(
      new Request('http://localhost/api/v1/nft/my-miners', {
        headers: { authorization: 'Bearer valid-session' },
      })
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: 'NFT_DATA_UNAVAILABLE' });
  });
});