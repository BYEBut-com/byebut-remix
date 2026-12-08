// @vitest-environment node

import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fromMock, agroServiceMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  agroServiceMock: {
    getAgroMacroIndicators: vi.fn(),
    getFieldWeather: vi.fn(),
    toIso3: vi.fn((c: string | null | undefined) => (c ? 'URY' : 'URY')),
  },
}));

const memberOrgId = '11111111-1111-4111-8111-111111111111';
const fieldId = '22222222-2222-4222-8222-222222222222';

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: { from: (...args: unknown[]) => fromMock(...args) },
}));

vi.mock('../services/agroService.js', () => agroServiceMock);

vi.mock('../middleware/auth.js', () => ({
  requireAuthDevBypass: (req: { user?: { id: string } }, _res: unknown, next: () => void) => {
    req.user = { id: 'user-1' };
    next();
  },
}));

import agroRoutes from './agro.js';

interface QueryState {
  table: string;
  filters: Array<[string, unknown]>;
  writes: unknown[];
}

interface TableResult {
  data?: unknown;
  count?: number;
  error?: { message: string } | null;
}

function createQuery(state: QueryState, result: TableResult) {
  const query: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of [
    'select',
    'eq',
    'not',
    'or',
    'in',
    'order',
    'limit',
    'insert',
    'update',
    'delete',
  ]) {
    query[method] = (...args) => {
      if (method === 'eq' || method === 'in') state.filters.push([String(args[0]), args[1]]);
      if (method === 'insert' || method === 'update') state.writes.push(args[0]);
      return query;
    };
  }
  query.single = async () => ({ data: result.data ?? null, error: result.error ?? null });
  query.maybeSingle = async () => ({ data: result.data ?? null, error: result.error ?? null });
  query.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve({
      data: result.data ?? [],
      count: result.count ?? null,
      error: result.error ?? null,
    }).then(resolve);
  return query;
}

describe('Agro Hub', () => {
  const queries: QueryState[] = [];
  let app: express.Express;
  let memberOrgIds: string[];
  let tableResults: Record<string, TableResult>;

  beforeEach(() => {
    vi.clearAllMocks();
    queries.length = 0;
    memberOrgIds = [memberOrgId];
    tableResults = {};
    agroServiceMock.getAgroMacroIndicators.mockResolvedValue([
      {
        code: 'NV.AGR.TOTL.ZS',
        name: 'Agro % PBI',
        value: 6.5,
        unit: '%',
        year: 2024,
        source: 'worldbank',
      },
    ]);
    agroServiceMock.getFieldWeather.mockResolvedValue({ current: { temperature_2m: 21 } });

    fromMock.mockImplementation((table: string) => {
      const state: QueryState = { table, filters: [], writes: [] };
      queries.push(state);
      let result: TableResult;
      if (table === 'organization_members') {
        result = { data: memberOrgIds.map((org_id) => ({ org_id })) };
      } else if (table === 'organizations') {
        result = { data: [{ id: memberOrgId, name: 'Estancia Test', country: 'UY' }] };
      } else {
        result = tableResults[table] ?? { data: [], count: 0 };
      }
      return createQuery(state, result);
    });

    app = express().use(express.json()).use(agroRoutes);
  });

  it('rechaza org ajena en fields', async () => {
    const res = await request(app).get('/fields?org_id=org-foreign');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('FORBIDDEN');
  });

  it('crea un campo scopeado a la org verificada', async () => {
    tableResults.agro_fields = { data: { id: fieldId, name: 'Lote Norte' } };
    const res = await request(app).post('/fields').send({
      org_id: memberOrgId,
      name: 'Lote Norte',
      crop_type: 'soja',
      hectares: 120,
      lat: -34.9,
      lng: -56.16,
    });
    expect(res.status).toBe(201);
    const fieldQuery = queries.find((q) => q.table === 'agro_fields');
    expect(fieldQuery?.writes[0]).toMatchObject({
      org_id: memberOrgId,
      name: 'Lote Norte',
      crop_type: 'soja',
      hectares: 120,
    });
  });

  it('valida payload de campo (name requerido)', async () => {
    const res = await request(app).post('/fields').send({ org_id: memberOrgId, hectares: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION');
  });

  it('ingesta lecturas en bulk y valida field_id de la org', async () => {
    tableResults.agro_fields = { data: [{ id: fieldId }] };
    tableResults.agro_sensor_readings = { data: [{ id: 'r1' }, { id: 'r2' }] };
    const res = await request(app)
      .post('/readings')
      .send({
        org_id: memberOrgId,
        readings: [
          { metric: 'soil_moisture', value: 32.5, unit: '%', field_id: fieldId, source: 'device' },
          { metric: 'air_temperature', value: 24, unit: '°C' },
        ],
      });
    expect(res.status).toBe(201);
    expect(res.body.inserted).toBe(2);
    const readingsQuery = queries.find((q) => q.table === 'agro_sensor_readings');
    const inserted = readingsQuery?.writes[0] as Array<Record<string, unknown>>;
    expect(inserted[0]).toMatchObject({
      org_id: memberOrgId,
      metric: 'soil_moisture',
      source: 'device',
    });
  });

  it('rechaza lectura con field_id ajeno', async () => {
    tableResults.agro_fields = { data: [] }; // el field no pertenece a la org
    const res = await request(app).post('/readings').send({
      org_id: memberOrgId,
      metric: 'ndvi',
      value: 0.6,
      field_id: fieldId,
    });
    expect(res.status).toBe(403);
  });

  it('overview agrega campos, items, sensores y mercado', async () => {
    tableResults.agro_fields = {
      data: [
        {
          id: fieldId,
          name: 'Lote Norte',
          status: 'active',
          hectares: 100,
          lat: -34.9,
          lng: -56.1,
          crop_type: 'soja',
        },
      ],
    };
    tableResults.agro_items = {
      data: [{ id: 'i1', name: 'Lote', status: 'active', revenue: 500 }],
    };
    tableResults.agro_sensor_readings = {
      data: [
        {
          id: 'r1',
          metric: 'soil_moisture',
          value: 30,
          unit: '%',
          recorded_at: '2026-12-08T00:00:00Z',
        },
      ],
    };
    tableResults.agro_trace_events = { count: 7 };

    const res = await request(app).get(`/overview?org_id=${memberOrgId}`);
    expect(res.status).toBe(200);
    expect(res.body.metrics.fields_active).toBe(1);
    expect(res.body.metrics.total_hectares).toBe(100);
    expect(res.body.metrics.trace_events_total).toBe(7);
    expect(res.body.latest_by_metric.soil_moisture.value).toBe(30);
    expect(res.body.market.indicators[0].code).toBe('NV.AGR.TOTL.ZS');
    expect(agroServiceMock.getAgroMacroIndicators).toHaveBeenCalledWith('UY');
    expect(agroServiceMock.getFieldWeather).toHaveBeenCalledWith(-34.9, -56.1);
  });

  it('trace crea evento con org verificada', async () => {
    tableResults.agro_fields = { data: [{ id: fieldId }] };
    tableResults.agro_trace_events = { data: { id: 'e1', lot_code: 'L-1', event_type: 'harvest' } };
    const res = await request(app).post('/trace').send({
      org_id: memberOrgId,
      lot_code: 'L-1',
      field_id: fieldId,
      event_type: 'harvest',
      notes: 'Cosecha de soja',
    });
    expect(res.status).toBe(201);
    const traceQuery = queries.find((q) => q.table === 'agro_trace_events' && q.writes.length);
    expect(traceQuery?.writes[0]).toMatchObject({
      org_id: memberOrgId,
      lot_code: 'L-1',
      event_type: 'harvest',
    });
  });

  it('trace rechaza event_type inválido', async () => {
    const res = await request(app).post('/trace').send({
      org_id: memberOrgId,
      lot_code: 'L-1',
      event_type: 'invented_event',
    });
    expect(res.status).toBe(400);
  });
});
