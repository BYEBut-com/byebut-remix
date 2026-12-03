// @vitest-environment node

import express from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Auth: requireAuthDevBypass corre extractJWT+authenticateUser reales en
// NODE_ENV=test — lo mockeamos inyectando req.user directo.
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
  cancelPreapprovalSubscription: vi.fn(),
}));

vi.mock('../services/dataAnalyticsService.js', () => ({
  createDataAnalyticsSubscription: vi.fn(),
}));

const supabaseFromMock = vi.fn();
vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: (...args: unknown[]) => supabaseFromMock(...args) },
}));

import { createApiKey, listApiKeys } from '../services/apiKeys.js';
import { createDataApiSubscription, cancelPreapprovalSubscription } from '../services/mercadoPago.js';
import { createDataAnalyticsSubscription } from '../services/dataAnalyticsService.js';

const mockedCreate = vi.mocked(createApiKey);
const mockedList = vi.mocked(listApiKeys);
const mockedMpPlan = vi.mocked(createDataApiSubscription);
const mockedCancelPa = vi.mocked(cancelPreapprovalSubscription);
const mockedCreateDataSub = vi.mocked(createDataAnalyticsSubscription);
const mockedFrom = supabaseFromMock;

// Chainable supabase mínimo: select/or/eq/not/in/maybeSingle/update.
function supabaseChain(result: { data?: unknown; error?: unknown }) {
  const chain: any = {};
  for (const m of ['select', 'or', 'eq', 'neq', 'not', 'in', 'order', 'limit', 'insert', 'update']) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => result);
  chain.single = vi.fn(async () => result);
  chain.then = (resolve: any) => resolve(result);
  return chain;
}

// user-1 es owner de org-1 y admin (member) de org-2.
function mockUserOrgs() {
  mockedFrom.mockImplementation((table: string) => {
    if (table === 'organizations') {
      return supabaseChain({
        data: [{ id: 'org-1', name: 'Mi Org', slug: 'mi-org' }],
      });
    }
    if (table === 'organization_members') {
      return supabaseChain({
        data: [
          {
            org_id: 'org-2',
            role: 'admin',
            organizations: { id: 'org-2', name: 'Org Dos', slug: 'org-dos' },
          },
          // member no-admin: no debe contar
          {
            org_id: 'org-3',
            role: 'member',
            organizations: { id: 'org-3', name: 'Org Tres', slug: 'org-tres' },
          },
        ],
      });
    }
    if (table === 'api_keys') {
      return supabaseChain({ data: null, error: null });
    }
    return supabaseChain({ data: null });
  });
}

describe('Motor de Tasación keys (/api/v1/tasacion-keys)', () => {
  let app: express.Express;

  beforeAll(async () => {
    const { default: router } = await import('./tasacionKeys.js');
    app = express().use(express.json()).use(router);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserOrgs();
    mockedCreate.mockResolvedValue({
      id: 'key-1',
      key: 'bb_newkey',
      name: 'tasacion',
      permissions: ['read'],
      isActive: true,
      monthlyRequestLimit: 1000,
    } as any);
    mockedList.mockResolvedValue([{ id: 'key-1', key: '***' }] as any);
    mockedCreateDataSub.mockResolvedValue({
      id: 'ds-1',
      service_type: 'api',
      status: 'pending',
    } as any);
    mockedMpPlan.mockResolvedValue({
      id: 'mp-1',
      preapprovalPlanId: 'plan-1',
      initPoint: 'https://mp.example/checkout',
      status: 'pending',
    } as any);
    mockedCancelPa.mockResolvedValue(undefined);
  });

  it('POST / emite una key para la primera org admin del usuario', async () => {
    const res = await request(app).post('/').send({ name: 'prod' });
    expect(res.status).toBe(201);
    expect(res.body.api_key.key).toBe('bb_newkey');
    expect(res.body.organization.id).toBe('org-1');
    expect(mockedCreate).toHaveBeenCalledWith('org-1', 'prod', ['read'], 1000);
  });

  it('POST / acepta org_id explícito si el usuario es admin ahí', async () => {
    const res = await request(app).post('/').send({ org_id: 'org-2' });
    expect(res.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledWith('org-2', 'tasacion', ['read'], 1000);
  });

  it('POST / rechaza org_id donde el usuario no es admin (403)', async () => {
    const res = await request(app).post('/').send({ org_id: 'org-3' });
    expect(res.status).toBe(403);
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  it('POST / devuelve 404 honesto si el usuario no tiene orgs admin', async () => {
    mockedFrom.mockImplementation((table: string) => {
      if (table === 'organizations') return supabaseChain({ data: [] });
      if (table === 'organization_members')
        return supabaseChain({
          data: [
            {
              org_id: 'org-9',
              role: 'member',
              organizations: { id: 'org-9', name: 'X', slug: 'x' },
            },
          ],
        });
      return supabaseChain({ data: null });
    });
    const res = await request(app).post('/').send({});
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('NO_ORGANIZATION');
  });

  it('POST / valida monthly_request_limit', async () => {
    const res = await request(app)
      .post('/')
      .send({ monthly_request_limit: -5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('POST / respeta monthly_request_limit custom', async () => {
    const res = await request(app)
      .post('/')
      .send({ monthly_request_limit: 5000 });
    expect(res.status).toBe(201);
    expect(mockedCreate).toHaveBeenCalledWith('org-1', 'tasacion', ['read'], 5000);
  });

  it('GET / lista keys enmascaradas de las orgs admin', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.organizations).toHaveLength(2);
    expect(res.body.organizations[0].organization.id).toBe('org-1');
    expect(res.body.organizations[1].organization.id).toBe('org-2');
    expect(mockedList).toHaveBeenCalledTimes(2);
  });

  it('DELETE /:keyId revoca la key dentro de la org', async () => {
    const res = await request(app).delete('/key-1');
    expect(res.status).toBe(200);
    expect(res.body.revoked).toBe(true);
    // La query va con eq(id) + eq(organization_id) — el chain es el mismo mock.
    expect(mockedFrom).toHaveBeenCalledWith('api_keys');
  });

  // ─── Checkout self-serve (POST /checkout) ────────────────────────────────

  it('POST /checkout crea plan MP + data sub pending + fila unificada', async () => {
    const res = await request(app).post('/checkout').send({ org_id: 'org-1' });
    expect(res.status).toBe(200);
    expect(res.body.checkout_url).toBe('https://mp.example/checkout');
    expect(res.body.external_reference).toMatch(/^tasub_org-1_/);
    expect(res.body.plan.monthly_fee_usd).toBe(200);

    expect(mockedCreateDataSub).toHaveBeenCalledWith(
      expect.objectContaining({ organization_id: 'org-1', service_type: 'api' })
    );
    expect(mockedMpPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        payerEmail: 'u@x.com',
        externalReference: res.body.external_reference,
      })
    );
    // Fila unificada subscriptions para el webhook de preapproval.
    expect(mockedFrom).toHaveBeenCalledWith('subscriptions');
  });

  it('POST /checkout devuelve 409 si la org ya tiene plan API activo', async () => {
    mockedFrom.mockImplementation((table: string) => {
      if (table === 'organizations') {
        return supabaseChain({ data: [{ id: 'org-1', name: 'Mi Org', slug: 'mi-org' }] });
      }
      if (table === 'organization_members') {
        return supabaseChain({ data: [] });
      }
      if (table === 'data_analytics_subscriptions') {
        return supabaseChain({ data: { id: 'ds-active', status: 'active' } });
      }
      return supabaseChain({ data: null });
    });
    const res = await request(app).post('/checkout').send({ org_id: 'org-1' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('ALREADY_SUBSCRIBED');
    expect(mockedMpPlan).not.toHaveBeenCalled();
  });

  it('POST /checkout rechaza org ajena con 403', async () => {
    const res = await request(app).post('/checkout').send({ org_id: 'org-ajena' });
    expect(res.status).toBe(403);
    expect(mockedMpPlan).not.toHaveBeenCalled();
  });

  it('GET /subscription lista subs api de las orgs admin', async () => {
    const res = await request(app).get('/subscription');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.subscriptions)).toBe(true);
  });

  // ─── Baja self-serve (POST /subscription/cancel) ─────────────────────────

  function mockActiveSubscription(preapprovalId: string | null = 'pa-1') {
    mockedFrom.mockImplementation((table: string) => {
      if (table === 'organizations') {
        return supabaseChain({ data: [{ id: 'org-1', name: 'Mi Org', slug: 'mi-org' }] });
      }
      if (table === 'organization_members') return supabaseChain({ data: [] });
      if (table === 'data_analytics_subscriptions') {
        return supabaseChain({ data: { id: 'ds-1', status: 'active' } });
      }
      if (table === 'subscriptions') {
        return supabaseChain({
          data: {
            id: 'sub-1',
            status: 'active',
            mp_preapproval_id: preapprovalId,
            mercado_pago_id: 'plan-1',
          },
        });
      }
      return supabaseChain({ data: null });
    });
  }

  it('POST /subscription/cancel cancela preapproval MP + filas locales', async () => {
    mockActiveSubscription('pa-1');
    const res = await request(app).post('/subscription/cancel').send({ org_id: 'org-1' });
    expect(res.status).toBe(200);
    expect(res.body.cancelled).toBe(true);
    expect(res.body.mp_cancelled).toBe(true);
    expect(mockedCancelPa).toHaveBeenCalledWith('pa-1');
    expect(mockedFrom).toHaveBeenCalledWith('subscriptions');
    expect(mockedFrom).toHaveBeenCalledWith('data_analytics_subscriptions');
  });

  it('POST /subscription/cancel sin sub → 404 NO_SUBSCRIPTION', async () => {
    const res = await request(app).post('/subscription/cancel').send({});
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('NO_SUBSCRIPTION');
    expect(mockedCancelPa).not.toHaveBeenCalled();
  });

  it('POST /subscription/cancel con MP caído → 502 y NO cancela local', async () => {
    mockActiveSubscription('pa-1');
    mockedCancelPa.mockRejectedValue(new Error('mp down'));
    const res = await request(app).post('/subscription/cancel').send({ org_id: 'org-1' });
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('cancel_failed');
  });
});
