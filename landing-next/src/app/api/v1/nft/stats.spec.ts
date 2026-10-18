import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock('@supabase/supabase-js', () => ({ createClient: createClientMock }));

import { GET } from './stats/route';

function makeQuery(result: { data: unknown; count: number | null; error: { code: string } | null }) {
  const query: Record<string, unknown> = {};
  query.select = vi.fn(() => query);
  query.not = vi.fn(() => query);
  query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return query;
}

function configureSupabase({ missingSessions = false } = {}) {
  const results: Record<string, { data: unknown; count: number | null; error: { code: string } | null }> = {
    screen_time_sessions: {
      data: [],
      count: 0,
      error: missingSessions ? { code: 'PGRST205' } : null,
    },
    devices_unified: { data: null, count: 0, error: null },
    carbon_nfts: { data: null, count: 0, error: null },
    carbon_nft_listings: { data: [], count: 0, error: null },
  };

  const from = vi.fn((table: string) => makeQuery(results[table]));
  createClientMock.mockReturnValue({ from });
  return { from };
}

describe('GET /api/v1/nft/stats', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-test-key');
  });

  it('returns unavailable when database configuration is missing', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    const response = await GET();

    expect(response.status).toBe(503);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it('returns unavailable instead of fallback metrics when a required table is absent', async () => {
    configureSupabase({ missingSessions: true });

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: 'NFT_STATS_UNAVAILABLE' });
  });

  it('returns zeroes for empty live tables instead of demo baselines', async () => {
    const { from } = configureSupabase();

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(from).toHaveBeenCalledTimes(5);
    expect(body.stats).toMatchObject({
      totalCO2AvoidedKg: 0,
      totalMinersMinted: 0,
      totalVolumeUSD: 0,
      equivalentTreesPlanted: 0,
      hoursDisconnectedTotal: 0,
      verifiedOnChainCount: 0,
      activeDevicesTracked: 0,
      totalSessionsRecorded: 0,
    });
  });
});