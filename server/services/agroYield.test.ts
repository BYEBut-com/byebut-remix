import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildFeatures, fallbackYield, estimateYield } from './agroYield';
import { SupabaseClient } from '@supabase/supabase-js';

vi.mock('./agroHistory', () => ({
  queryHistory: vi.fn(),
}));

vi.mock('./agroUruguay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./agroUruguay')>();
  return {
    ...actual,
    getSoilWater: vi.fn(),
    nearestIniaStation: vi.fn(),
  };
});

import { queryHistory } from './agroHistory';
import { getSoilWater, nearestIniaStation } from './agroUruguay';

const CTX = {
  fieldId: 'f-1',
  orgId: 'org-1',
  name: 'Campo Test',
  crop: 'soja',
  hectares: 100,
  lat: -33.0,
  lng: -56.0,
  campaign: '2025/2026',
};

function soilSeries(metric: string, values: number[]) {
  return {
    metric,
    label: metric,
    unit: '',
    cell: { lat: -33, lng: -56 },
    distance_km: 1,
    year: 2026,
    // getSoilWater devuelve la serie del más reciente al más viejo
    series: values.map((value) => ({ period: '2026-01', value })),
    source: 'INIA-GRAS' as const,
  };
}

describe('agroYield service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (nearestIniaStation as any).mockReturnValue({
      station: { key: 'sg', name: 'Salto Grande' },
      distance_km: 10,
    });
    (getSoilWater as any).mockResolvedValue([
      soilSeries('pad', [40, 45, 50]),
      soilSeries('ibh', [0.6, 0.7]),
      soilSeries('anr', [5]),
    ]);
    (queryHistory as any).mockImplementation(async (params: any) => {
      if (params.source === 'wb') return [{ value: 4.5 }, { value: 4.9 }];
      if (params.source === 'granos_uy') {
        return [
          { dims: { grain: 'Trigo' }, value: 240, period_start: '2026-12-01' },
          { dims: { grain: 'Soja' }, value: 460, period_start: '2026-12-01' },
        ];
      }
      if (params.metric === 'precip_mm') return [{ value: 10 }, { value: 20 }];
      if (params.metric === 'tmax') return [{ value: 30 }, { value: 32 }];
      return [];
    });
  });

  it('construye features desde las fuentes reales y no marca missing', async () => {
    const features = await buildFeatures({} as unknown as SupabaseClient, CTX);

    expect(features.pad_mean_30d).toBeCloseTo((40 + 45 + 50) / 3);
    expect(features.pad_min_30d).toBe(40);
    expect(features.ibh_latest).toBe(0.6);
    expect(features.anr_latest).toBe(5);
    expect(features.precip_30d).toBe(30);
    expect(features.temp_max_7d_mean).toBe(31);
    expect(features.wb_agro_gdp_yoy).toBeCloseTo(0.4);
    expect(features.grain_price_usd_t).toBe(460);
    expect(features._missing).toEqual([]);
  });

  it('marca missing cuando no hay datos de suelo ni estación', async () => {
    (getSoilWater as any).mockResolvedValue([]);
    (queryHistory as any).mockResolvedValue([]);

    const features = await buildFeatures({} as unknown as SupabaseClient, CTX);

    expect(features._missing).toContain('pad_mean_30d');
    expect(features._missing).toContain('grain_price_usd_t');
    expect(features._missing).toContain('wb_agro_gdp_yoy');
  });

  it('fallbackYield es determinista según cultivo y features', () => {
    const features = {
      pad_mean_30d: 50,
      pad_min_30d: 40,
      ibh_latest: 0.5,
      anr_latest: 10,
      precip_30d: 100,
      precip_anomaly: 0,
      wb_agro_gdp_yoy: 2,
      grain_price_usd_t: 400,
      temp_max_7d_mean: 25,
      _missing: [],
    };

    const soja = fallbackYield(features, { ...CTX, crop: 'soja' });
    expect(soja.yield_kg_ha).toBe(2800);

    const maiz = fallbackYield(features, { ...CTX, crop: 'maiz' });
    expect(maiz.yield_kg_ha).toBe(6000);

    const heatWave = fallbackYield({ ...features, temp_max_7d_mean: 35 }, { ...CTX, crop: 'maiz' });
    expect(heatWave.yield_kg_ha).toBe(Math.round(6000 * 0.85));
  });

  it('estimateYield carga el campo, calcula features y devuelve heuristic+fallback', async () => {
    const fieldQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: {
                id: 'f-1',
                org_id: 'org-1',
                name: 'Campo Alfa',
                crop_type: 'soja',
                hectares: 200,
                lat: -32.0,
                lng: -55.0,
                season: '2025/2026',
              },
              error: null,
            }),
          }),
        }),
      }),
    };
    const readingsQuery = {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({ data: [] }),
            }),
          }),
        }),
      }),
    };
    const mockSupabase = {
      from: vi.fn((table: string) =>
        table === 'agro_fields' ? fieldQuery : readingsQuery
      ),
    } as unknown as SupabaseClient;

    const result = await estimateYield(mockSupabase, 'org-1', 'f-1');

    expect(result.model).toBe('heuristic');
    expect(result.sidecar_status).toBe('fallback');
    expect(result.yield_kg_ha).toBeGreaterThan(0);
    expect(result.yield_tons_total).toBeCloseTo((result.yield_kg_ha * 200) / 1000, 2);
    expect(result.generated_at).toBeTruthy();
  });
});
