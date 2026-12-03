// @vitest-environment node

import express from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks de la capa de billing/auth (api_keys + supabase + analytics) ──────
// El sidecar NO se mockea: levantamos un HTTP server real y apuntamos
// RUST_PREDICTION_SIDECAR_URL (mismo patrón que mediaForge.test.ts).

vi.mock('../services/apiKeys.js', () => ({
  validateApiKey: vi.fn(),
  createApiKey: vi.fn(),
  rotateApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  listApiKeys: vi.fn(),
}));

const supabaseFromMock = vi.fn();
vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: (...args: unknown[]) => supabaseFromMock(...args) },
}));

vi.mock('../services/dataAnalyticsService.js', () => ({
  trackAPIUsage: vi.fn(async () => undefined),
}));

// Sesión JWT: requireAuthDevBypass corre extractJWT+authenticateUser reales
// en NODE_ENV=test — lo mockeamos inyectando req.user directo (mismo patrón
// que tasacionKeys.test.ts).
vi.mock('../middleware/auth.js', () => ({
  requireAuthDevBypass: (req: any, _res: any, next: any) => {
    req.user = { id: 'user-1', email: 'u@x.com', role: 'user' };
    next();
  },
}));

import { validateApiKey } from '../services/apiKeys.js';

const mockedValidateApiKey = vi.mocked(validateApiKey);
const mockedFrom = supabaseFromMock;

// Chainable mínimo de supabase-js para /usage (select→eq→maybeSingle).
function supabaseChain(result: { data: unknown }) {
  const chain: any = {};
  for (const m of ['select', 'eq', 'neq', 'in', 'or', 'not', 'order', 'limit', 'update', 'insert']) {
    chain[m] = vi.fn(() => chain);
  }
  chain.maybeSingle = vi.fn(async () => result);
  chain.single = vi.fn(async () => result);
  chain.then = (resolve: any) => resolve(result);
  return chain;
}

const VALID_KEY_RESULT = {
  valid: true,
  organizationId: 'org-test-1',
  organization: { id: 'org-test-1', name: 'Test Org', plan_tier: 'api' },
  permissions: ['read', 'write'],
  apiKeyId: 'key-1',
  requestsThisMonth: 1,
  monthlyRequestLimit: 1000,
};

const VALID_BUSINESS_CONTEXT = {
  segment: 'enterprise',
  market_tier: 'MidMarket',
  regulatory_requirements: ['SOC2'],
  user_base_metrics: {
    total_users: 5000,
    active_users_30d: 2500,
    churn_rate_pct: 4.2,
    ltv_usd: 480,
    cac_usd: 95,
  },
  revenue_model: 'Subscription',
  current_mrr_usd: 25000,
  growth_target_pct: 15,
};

describe('Motor de Tasación API (/api/v1/tasacion)', () => {
  let upstream: Server;
  let app: express.Express;
  let sidecarHandler: (req: any, res: any) => void;
  const originalPredUrl = process.env.RUST_PREDICTION_SIDECAR_URL;
  const receivedUpstream: { path?: string; body?: any }[] = [];

  beforeAll(async () => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        let parsed: any = raw;
        try {
          parsed = JSON.parse(raw);
        } catch {
          /* leave raw */
        }
        receivedUpstream.push({ path: req.url, body: parsed });
        sidecarHandler(req, res);
      });
    });
    await new Promise<void>((resolve, reject) => {
      upstream.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    const { port } = upstream.address() as AddressInfo;
    process.env.RUST_PREDICTION_SIDECAR_URL = `http://127.0.0.1:${port}`;

    const { default: router } = await import('./tasacion.js');
    app = express().use(express.json()).use(router);
  });

  afterAll(async () => {
    if (originalPredUrl === undefined) delete process.env.RUST_PREDICTION_SIDECAR_URL;
    else process.env.RUST_PREDICTION_SIDECAR_URL = originalPredUrl;
    if (upstream.listening) {
      await new Promise<void>((resolve, reject) =>
        upstream.close((e) => (e ? reject(e) : resolve()))
      );
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    receivedUpstream.length = 0;
    mockedValidateApiKey.mockResolvedValue({ ...VALID_KEY_RESULT } as any);
    mockedFrom.mockImplementation(() => supabaseChain({ data: null }));
  });

  it('GET / (catálogo) es público y no requiere API key', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Motor de Tasación API');
    const paths = res.body.endpoints.map((e: any) => e.path);
    expect(paths).toEqual(
      expect.arrayContaining(['/forecast', '/domains', '/predict', '/accuracy', '/usage'])
    );
    // Nunca exponer términos internos al cliente.
    expect(JSON.stringify(res.body)).not.toMatch(/predictor|sidecar|swarm/i);
  });

  it('rechaza requests sin API key con 401 UNAUTHORIZED', async () => {
    const res = await request(app).post('/predict').send({ domain: 'Finance', features: {} });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('UNAUTHORIZED');
    expect(mockedValidateApiKey).not.toHaveBeenCalled();
  });

  it('acepta X-Tasacion-Key como credencial', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"ok"}');
    };
    const res = await request(app).get('/domains').set('X-Tasacion-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(mockedValidateApiKey).toHaveBeenCalledWith('bb_valid');
  });

  it('rechaza API key inválida con 401 INVALID_API_KEY', async () => {
    mockedValidateApiKey.mockResolvedValue({ valid: false } as any);
    const res = await request(app).get('/accuracy').set('X-API-Key', 'bb_invalid');
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('INVALID_API_KEY');
  });

  it('devuelve 429 QUOTA_EXCEEDED con Retry-After cuando la cuota mensual está agotada', async () => {
    mockedValidateApiKey.mockResolvedValue({
      valid: false,
      quotaExceeded: true,
      organizationId: 'org-test-1',
      apiKeyId: 'key-1',
      requestsThisMonth: 1000,
      monthlyRequestLimit: 1000,
      usageResetsAt: new Date(Date.now() + 86_400_000).toISOString(),
    } as any);
    const res = await request(app).get('/usage').set('X-API-Key', 'bb_quota');
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('QUOTA_EXCEEDED');
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('POST /forecast proxea a unified/predict con scope+context validados', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          predictions: [{ id: 'p1', confidence: 0.82 }],
          metadata: { scope: 'Comprehensive' },
        })
      );
    };

    const res = await request(app)
      .post('/forecast')
      .set('X-API-Key', 'bb_valid')
      .send({ scope: 'Comprehensive', context: VALID_BUSINESS_CONTEXT });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.forecast.predictions).toHaveLength(1);
    expect(res.body.usage.monthly_request_limit).toBe(1000);

    // Contrato upstream real: path y body del sidecar.
    expect(receivedUpstream[0]?.path).toBe('/api/v1/predictions/unified/predict');
    expect(receivedUpstream[0]?.body).toMatchObject({
      scope: 'Comprehensive',
      context: { segment: 'enterprise', market_tier: 'MidMarket' },
    });
  });

  it('POST /forecast rechaza scope inválido con 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .post('/forecast')
      .set('X-API-Key', 'bb_valid')
      .send({ scope: 'Everything', context: VALID_BUSINESS_CONTEXT });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('POST /predict proxea a ensemble/predict con domain+features', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          status: 'ok',
          domain: 'EnergySystems',
          members: [{ method: 'energy_physics_v1', outcomes: { lcoe_usd_mwh: 58.18 } }],
          fused: { impact: 0.5, cost: 0.4, time_hours: 0.3 },
        })
      );
    };

    const res = await request(app)
      .post('/predict')
      .set('X-API-Key', 'bb_valid')
      .send({
        domain: 'EnergySystems',
        features: { capex_usd_per_kw: 1200, capacity_factor: 0.25 },
      });

    expect(res.status).toBe(200);
    expect(res.body.prediction.status).toBe('ok');
    expect(res.body.prediction.domain).toBe('EnergySystems');
    expect(receivedUpstream[0]?.path).toBe('/api/v1/predictions/ensemble/predict');
    expect(receivedUpstream[0]?.body).toMatchObject({
      domain: 'EnergySystems',
      features: { capex_usd_per_kw: 1200, capacity_factor: 0.25 },
    });
  });

  it('POST /predict no expone internals: sin members, weights_used ni method_id', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          status: 'ok',
          domain: 'EnergySystems',
          members: [
            {
              method_id: 'energy_physics_v1',
              predicted_impact: 0.5,
              confidence: 0.9,
              outcomes: { lcoe_usd_mwh: 58.18 },
            },
          ],
          fused: {
            predicted_impact: 0.5,
            predicted_cost: 0.4,
            predicted_time_hours: 0.3,
            confidence_pct: 72,
            member_count: 3,
            contradictory: false,
            outcomes: { lcoe_usd_mwh: 58.18 },
            weights_used: { impact: { energy_physics_v1: 0.7 } },
          },
        })
      );
    };

    const res = await request(app)
      .post('/predict')
      .set('X-API-Key', 'bb_valid')
      .send({ domain: 'EnergySystems', features: { capacity_factor: 0.25 } });

    expect(res.status).toBe(200);
    const prediction = res.body.prediction;
    // Resultados precisos pasan intactos.
    expect(prediction.fused.outcomes.lcoe_usd_mwh).toBe(58.18);
    expect(prediction.fused.predicted_impact).toBe(0.5);
    expect(prediction.fused.confidence_pct).toBe(72);
    // Internals sellados.
    expect(prediction.members).toBeUndefined();
    expect(prediction.fused.weights_used).toBeUndefined();
    expect(JSON.stringify(prediction)).not.toMatch(/method_id|energy_physics_v1|weights_used/);
  });

  it('POST /predict traduce no_backends → no_data sin jerga', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          status: 'no_backends',
          domain: 'Astrology2',
          note: 'Ningún backend pudo predecir (cold-start de ml_v1).',
        })
      );
    };
    const res = await request(app)
      .post('/predict')
      .set('X-API-Key', 'bb_valid')
      .send({ domain: 'Finance', features: {} });
    expect(res.status).toBe(200);
    expect(res.body.prediction.status).toBe('no_data');
    expect(res.body.prediction.note).not.toMatch(/backend|ml_v1/i);
  });

  it('POST /forecast no expone methodology ni sources_used', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          predictions: [
            {
              id: 'p1',
              title: 'Escalar infra',
              impact_score: 80,
              methodology: { formula: 'x*y', formula_reference: 'internal', is_proven: true },
              confidence_interval: { value: 0.8, interval: [0.7, 0.9], sample_size: 10, method: 'statistical_confidence_interval' },
            },
          ],
          metadata: {
            sources_used: ['code_analysis', 'market_research'],
            confidence_score: 0.8,
            business_alignment_score: 0.7,
            total_predictions: 1,
            generated_at: '2026-12-01T00:00:00Z',
          },
        })
      );
    };
    const res = await request(app)
      .post('/forecast')
      .set('X-API-Key', 'bb_valid')
      .send({ scope: 'Comprehensive', context: VALID_BUSINESS_CONTEXT });
    expect(res.status).toBe(200);
    const p = res.body.forecast.predictions[0];
    expect(p.methodology).toBeUndefined();
    expect(p.confidence_interval.method).toBeUndefined();
    expect(p.confidence_interval.value).toBe(0.8);
    expect(res.body.forecast.metadata.sources_used).toBeUndefined();
    expect(res.body.forecast.metadata.confidence_score).toBe(0.8);
    expect(JSON.stringify(res.body.forecast)).not.toMatch(/statistical_confidence_interval|methodology/);
  });

  it('GET /domains no expone predictor_name', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          timing: { sample_count: 5, metrics: { predictor_name: 'timing_stats', mae: 0.1 } },
          fatigue: { sample_count: 3, metrics: { predictor_name: 'fatigue_ema', mae: 0.2 } },
          timestamp: '2026-12-01T00:00:00Z',
        })
      );
    };
    const res = await request(app).get('/domains').set('X-API-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(res.body.domains.timing.metrics.mae).toBe(0.1);
    expect(JSON.stringify(res.body.domains)).not.toMatch(/predictor_name|timing_stats|fatigue_ema/);
  });

  it('POST /predict rechaza dominio fuera del enum con 400', async () => {
    const res = await request(app)
      .post('/predict')
      .set('X-API-Key', 'bb_valid')
      .send({ domain: 'Astrology', features: {} });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it('GET /domains proxea a domain/metrics del sidecar', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({ status: 'ok', domains: { Finance: { predictions: 10 } } })
      );
    };
    const res = await request(app).get('/domains').set('X-API-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(res.body.domains.status).toBe('ok');
    expect(receivedUpstream[0]?.path).toBe('/api/v1/predictions/domain/metrics');
  });

  it('GET /accuracy proxea a learning/metrics del sidecar', async () => {
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({ status: 'ok', global: { accuracy: 0.71 }, by_domain: {} })
      );
    };
    const res = await request(app).get('/accuracy').set('X-API-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(res.body.accuracy.global.accuracy).toBe(0.71);
    expect(receivedUpstream[0]?.path).toBe('/api/v1/predictions/learning/metrics');
  });

  it('devuelve 503 engine_unavailable cuando el sidecar está caído', async () => {
    sidecarHandler = (_req, res) => res.destroy();
    const res = await request(app)
      .post('/predict')
      .set('X-API-Key', 'bb_valid')
      .send({ domain: 'Finance', features: {} });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('engine_unavailable');
  });

  it('GET /usage reporta quota de la API key', async () => {
    mockedFrom.mockImplementation((table: string) =>
      table === 'api_keys'
        ? supabaseChain({
            data: {
              requests_this_month: 7,
              monthly_request_limit: 1000,
              usage_reset_at: '2026-12-01T00:00:00Z',
              request_count: 42,
            },
          })
        : supabaseChain({ data: null })
    );
    const res = await request(app).get('/usage').set('X-API-Key', 'bb_valid');
    expect(res.status).toBe(200);
    expect(res.body.usage.requests_this_month).toBe(7);
    expect(res.body.usage.monthly_request_limit).toBe(1000);
    expect(res.body.usage.total_requests_lifetime).toBe(42);
    expect(res.body.billing_reference.plan).toBe('apiAccess');
  });

  // ─── Sesión JWT (/session/*) — dashboards autenticados por usuario ──────

  // user-1 es owner de org-1 y member de org-2.
  function mockSessionOrgs() {
    mockedFrom.mockImplementation((table: string) => {
      if (table === 'organizations') {
        return supabaseChain({
          data: [{ id: 'org-1', name: 'Mi Org' }],
        });
      }
      if (table === 'organization_members') {
        return supabaseChain({
          data: [
            {
              org_id: 'org-2',
              role: 'member',
              organizations: { id: 'org-2', name: 'Org Dos' },
            },
          ],
        });
      }
      return supabaseChain({ data: null });
    });
  }

  it('POST /session/predict proxea al ensemble con JWT (sin API key)', async () => {
    mockSessionOrgs();
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({ status: 'ok', fused: { lcoe_usd_mwh: 58.18 } })
      );
    };
    const res = await request(app)
      .post('/session/predict')
      .send({ domain: 'EnergySystems', features: { capacity_factor: 0.25 } });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.prediction.fused.lcoe_usd_mwh).toBe(58.18);
    expect(res.body.organization.id).toBe('org-1');
    expect(receivedUpstream[0]?.path).toBe('/api/v1/predictions/ensemble/predict');
    expect(mockedValidateApiKey).not.toHaveBeenCalled();
  });

  it('GET /session/accuracy proxea a learning/metrics', async () => {
    mockSessionOrgs();
    sidecarHandler = (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({ status: 'ok', by_domain: { EnergySystems: { accuracy: 0.8 } } })
      );
    };
    const res = await request(app).get('/session/accuracy');
    expect(res.status).toBe(200);
    expect(res.body.accuracy.by_domain.EnergySystems.accuracy).toBe(0.8);
  });

  it('POST /session/predict con org_id ajeno → 403 FORBIDDEN', async () => {
    mockSessionOrgs();
    const res = await request(app)
      .post('/session/predict')
      .send({ domain: 'Finance', features: {}, org_id: 'org-ajena' });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('FORBIDDEN');
  });

  it('POST /session/predict sin orgs → 404 NO_ORGANIZATION', async () => {
    mockedFrom.mockImplementation(() => supabaseChain({ data: null }));
    const res = await request(app)
      .post('/session/predict')
      .send({ domain: 'Finance', features: {} });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('NO_ORGANIZATION');
  });

  it('POST /session/predict con engine caído → 503 engine_unavailable', async () => {
    mockSessionOrgs();
    sidecarHandler = (_req, res) => res.destroy();
    const res = await request(app)
      .post('/session/predict')
      .send({ domain: 'Finance', features: {} });
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('engine_unavailable');
  });
});
