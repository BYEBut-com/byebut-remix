// @vitest-environment node

import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }));
const memberOrgId = '11111111-1111-4111-8111-111111111111';

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: (...args: unknown[]) => fromMock(...args) },
}));

vi.mock('../middleware/auth.js', () => ({
  requireAuthDevBypass: (req: { user?: { id: string } }, _res: unknown, next: () => void) => {
    req.user = { id: 'user-1' };
    next();
  },
}));

import sportsRoutes from './sports.js';

interface QueryState {
  table: string;
  filters: Array<[string, unknown]>;
  writes: unknown[];
}

function createQuery(state: QueryState, result: { data: unknown; count?: number }) {
  const query: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of ['select', 'eq', 'not', 'or', 'order', 'insert', 'update', 'delete']) {
    query[method] = (...args) => {
      if (method === 'eq') state.filters.push([String(args[0]), args[1]]);
      if (method === 'insert' || method === 'update') state.writes.push(args[0]);
      return query;
    };
  }
  query.single = async () => result;
  query.then = (resolve) => Promise.resolve({ ...result, error: null }).then(resolve);
  return query;
}

describe('Sports Hub organization authorization', () => {
  const itemQueries: QueryState[] = [];
  let app: express.Express;
  let memberOrgIds: string[];
  let ownedOrgIds: string[];

  beforeEach(() => {
    vi.clearAllMocks();
    itemQueries.length = 0;
    memberOrgIds = [memberOrgId];
    ownedOrgIds = [];
    fromMock.mockImplementation((table: string) => {
      const state = { table, filters: [] as Array<[string, unknown]>, writes: [] as unknown[] };
      if (table === 'sports_items') itemQueries.push(state);
      const data =
        table === 'organization_members'
          ? memberOrgIds.map((org_id) => ({ org_id }))
          : table === 'organizations'
            ? ownedOrgIds.map((id) => ({ id }))
            : [];
      return createQuery(state, { data, count: data.length });
    });
    app = express().use(express.json()).use(sportsRoutes);
  });

  it('uses verified membership instead of the caller-provided x-org-id', async () => {
    const response = await request(app)
      .get(`/items?org_id=${memberOrgId}`)
      .set('x-org-id', 'org-attacker');

    expect(response.status).toBe(200);
    expect(itemQueries[0]?.filters).toContainEqual(['org_id', memberOrgId]);
    expect(response.body.items).toEqual([]);
  });

  it('rejects an explicitly requested organization without membership', async () => {
    const response = await request(app).get('/items?org_id=org-foreign');

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('FORBIDDEN');
    expect(itemQueries).toHaveLength(0);
  });

  it('inserts records into the verified organization rather than a caller-controlled scope', async () => {
    const response = await request(app).post('/items').send({
      org_id: memberOrgId,
      name: 'Liga local',
      category: 'fútbol',
      status: 'activo',
      engagement: 0,
      revenue: 0,
    });

    expect(response.status).toBe(201);
    expect(itemQueries[0]?.writes[0]).toEqual([
      {
        org_id: memberOrgId,
        name: 'Liga local',
        category: 'fútbol',
        status: 'activo',
        engagement: 0,
        revenue: 0,
        data: {},
      },
    ]);
  });

  it('scopes updates by both record id and verified organization', async () => {
    const response = await request(app)
      .put(`/items/item-1?org_id=${memberOrgId}`)
      .send({ name: 'Liga actualizada' });

    expect(response.status).toBe(200);
    expect(itemQueries[0]?.filters).toContainEqual(['id', 'item-1']);
    expect(itemQueries[0]?.filters).toContainEqual(['org_id', memberOrgId]);
  });

  it('requires an explicit organization when the user has several', async () => {
    memberOrgIds = ['org-one', 'org-two'];

    const response = await request(app).get('/items');

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('ORGANIZATION_REQUIRED');
    expect(itemQueries).toHaveLength(0);
  });
});
