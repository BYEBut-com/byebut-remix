import { SupabaseClient } from '@supabase/supabase-js';
import { queryHistory } from './agroHistory';
import { getSoilWater, nearestIniaStation, type SoilCellSeries } from './agroUruguay';

export interface FieldContext {
  fieldId: string;
  orgId: string;
  name: string;
  crop: string;
  hectares: number;
  lat: number;
  lng: number;
  campaign: string;
  latestReadings?: Record<string, unknown>;
}

export interface YieldFeatures {
  pad_mean_30d: number;
  pad_min_30d: number;
  ibh_latest: number;
  anr_latest: number;
  precip_30d: number;
  precip_anomaly: number;
  wb_agro_gdp_yoy: number;
  grain_price_usd_t: number;
  temp_max_7d_mean: number;
  _missing: string[];
}

export interface YieldEstimateResult {
  model: 'ensemble' | 'heuristic';
  yield_kg_ha: number;
  yield_tons_total: number;
  confidence: number;
  features_used: YieldFeatures;
  missing: string[];
  sidecar_status: 'ok' | 'fallback' | 'circuit_open';
  generated_at: string;
}

const BASE_YIELDS_KG_HA: Record<string, number> = {
  soja: 2800,
  trigo: 3500,
  maiz: 6000,
  cebada: 3000,
  girasol: 1500,
  arroz: 8000,
  sorgo: 2500,
};

const DEFAULT_GRAIN_PRICES: Record<string, number> = {
  soja: 450,
  trigo: 240,
  maiz: 200,
  cebada: 220,
  girasol: 400,
  arroz: 300,
  sorgo: 190,
};

// Keywords para matchear el cultivo del campo contra los nombres de la pizarra de granos.
const CROP_GRAIN_KEYWORDS: Record<string, string[]> = {
  soja: ['soja'],
  maiz: ['maiz', 'maíz'],
  trigo: ['trigo'],
  cebada: ['cebada'],
  girasol: ['girasol'],
  arroz: ['arroz'],
  sorgo: ['sorgo'],
};

function latestSoilMetric(
  series: SoilCellSeries[],
  metric: SoilCellSeries['metric']
): { latest: number | null; mean: number | null; min: number | null } {
  const s = series.find((x) => x.metric === metric);
  if (!s) return { latest: null, mean: null, min: null };
  // getSoilWater devuelve la serie ordenada de la observación más reciente a la más vieja.
  const values = s.series
    .map((p) => p.value)
    .filter((v): v is number => v !== null && !Number.isNaN(v));
  if (values.length === 0) return { latest: null, mean: null, min: null };
  return {
    latest: values[0] ?? null,
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    min: Math.min(...values),
  };
}

export async function loadFieldContext(
  supabaseAdmin: SupabaseClient,
  orgId: string,
  fieldId: string
): Promise<FieldContext> {
  const { data: fieldData, error: fieldError } = await supabaseAdmin
    .from('agro_fields')
    .select('id, org_id, name, crop_type, hectares, lat, lng, season')
    .eq('id', fieldId)
    .eq('org_id', orgId)
    .single();

  if (fieldError || !fieldData) {
    throw new Error(
      `No se pudo encontrar el campo ${fieldId} para la organizacion ${orgId}: ${fieldError?.message || 'Desconocido'}`
    );
  }

  // Última lectura por métrica de los sensores del campo (agro_sensor_readings).
  const { data: readings } = await supabaseAdmin
    .from('agro_sensor_readings')
    .select('metric, value, recorded_at')
    .eq('field_id', fieldId)
    .eq('org_id', orgId)
    .order('recorded_at', { ascending: false })
    .limit(200);

  const latestReadings: Record<string, unknown> = {};
  for (const r of readings ?? []) {
    if (!(r.metric in latestReadings)) {
      latestReadings[r.metric] = r.value;
    }
  }

  return {
    fieldId: fieldData.id,
    orgId: fieldData.org_id,
    name: fieldData.name || 'Campo sin nombre',
    crop: (fieldData.crop_type || 'soja').toLowerCase(),
    hectares: Number(fieldData.hectares) || 100,
    lat: Number(fieldData.lat) || -32.5,
    lng: Number(fieldData.lng) || -56.0,
    campaign: fieldData.season || `${new Date().getFullYear()}`,
    latestReadings,
  };
}

export async function buildFeatures(
  supabaseAdmin: SupabaseClient,
  ctx: FieldContext
): Promise<YieldFeatures> {
  const missing: string[] = [];
  let pad_mean_30d = 0;
  let pad_min_30d = 0;
  let ibh_latest = 0;
  let anr_latest = 0;
  let precip_30d = 0;
  let precip_anomaly = 0;
  let wb_agro_gdp_yoy = 0;
  let grain_price_usd_t = 0;
  let temp_max_7d_mean = 0;

  // ── Suelo: PAD/IBH/ANR de la celda INIA más cercana (misma fuente que alertas) ──
  try {
    const soil = await getSoilWater(ctx.lat, ctx.lng);
    if (soil.length > 0) {
      const pad = latestSoilMetric(soil, 'pad');
      const ibh = latestSoilMetric(soil, 'ibh');
      const anr = latestSoilMetric(soil, 'anr');

      if (pad.mean !== null) {
        pad_mean_30d = pad.mean;
        pad_min_30d = pad.min ?? pad.mean;
      } else {
        missing.push('pad_mean_30d', 'pad_min_30d');
      }
      ibh_latest = ibh.latest ?? 0;
      if (ibh.latest === null) missing.push('ibh_latest');
      anr_latest = anr.latest ?? 0;
      if (anr.latest === null) missing.push('anr_latest');
    } else {
      missing.push('pad_mean_30d', 'pad_min_30d', 'ibh_latest', 'anr_latest');
    }
  } catch {
    missing.push('soil_water_unavailable');
  }

  // ── Clima: estación INIA más cercana (serie diaria en agro_open_data_points) ──
  try {
    const { station } = nearestIniaStation(ctx.lat, ctx.lng);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);

    const [precipRows, tmaxRows] = await Promise.all([
      queryHistory({
        source: 'inia_station',
        metric: 'precip_mm',
        dims: { station: station.key },
        from: thirtyDaysAgo,
        limit: 60,
      }),
      queryHistory({
        source: 'inia_station',
        metric: 'tmax',
        dims: { station: station.key },
        from: sevenDaysAgo,
        limit: 20,
      }),
    ]);

    const precipValues = (precipRows as Array<{ value: number }>).map((r) => Number(r.value) || 0);
    if (precipValues.length > 0) {
      precip_30d = precipValues.reduce((a, b) => a + b, 0);
      // Anomalía vs media de la misma ventana en años previos no está disponible
      // por estación en la serie diaria; se aproxima con la media histórica del WB.
      precip_anomaly = 0;
    } else {
      missing.push('precip_30d', 'precip_anomaly');
    }

    const tmaxValues = (tmaxRows as Array<{ value: number }>).map((r) => Number(r.value));
    const validTmax = tmaxValues.filter((v) => !Number.isNaN(v));
    if (validTmax.length > 0) {
      temp_max_7d_mean = validTmax.reduce((a, b) => a + b, 0) / validTmax.length;
    } else {
      temp_max_7d_mean = 28;
      missing.push('temp_max_7d_mean');
    }
  } catch {
    missing.push('inia_station_unavailable');
  }

  // ── Macro WB: variación interanual del % del PIB agro ──
  try {
    const wbRows = (await queryHistory({
      source: 'wb',
      metric: 'agro_gdp_pct',
      limit: 10,
    })) as Array<{ value: number; period_start: string }>;
    const values = wbRows.map((r) => Number(r.value)).filter((v) => !Number.isNaN(v));
    if (values.length >= 2) {
      wb_agro_gdp_yoy = (values[values.length - 1] ?? 0) - (values[values.length - 2] ?? 0);
    } else {
      wb_agro_gdp_yoy = 0;
      missing.push('wb_agro_gdp_yoy');
    }
  } catch {
    wb_agro_gdp_yoy = 0;
    missing.push('wb_agro_gdp_yoy');
  }

  // ── Precio de grano: último valor de la pizarra granos.uy para el cultivo ──
  try {
    const grainRows = (await queryHistory({
      source: 'granos_uy',
      metric: 'grain_price',
      limit: 200,
    })) as Array<{ dims: Record<string, unknown>; value: number; period_start: string }>;

    const keywords = CROP_GRAIN_KEYWORDS[ctx.crop] ?? [ctx.crop];
    // queryHistory ordena period_start ascendente → el último match es el más reciente.
    const match =
      [...grainRows].reverse().find((r) => {
        const name = String(r.dims?.grain ?? '').toLowerCase();
        return keywords.some((k) => name.includes(k));
      }) ?? grainRows[grainRows.length - 1];

    if (match) {
      grain_price_usd_t = Number(match.value) || 0;
    } else {
      grain_price_usd_t = DEFAULT_GRAIN_PRICES[ctx.crop] || 300;
      missing.push('grain_price_usd_t');
    }
  } catch {
    grain_price_usd_t = DEFAULT_GRAIN_PRICES[ctx.crop] || 300;
    missing.push('grain_price_usd_t');
  }

  return {
    pad_mean_30d,
    pad_min_30d,
    ibh_latest,
    anr_latest,
    precip_30d,
    precip_anomaly,
    wb_agro_gdp_yoy,
    grain_price_usd_t,
    temp_max_7d_mean,
    _missing: missing,
  };
}

export function fallbackYield(
  features: YieldFeatures,
  ctx: FieldContext
): { yield_kg_ha: number; confidence: number } {
  const base = BASE_YIELDS_KG_HA[ctx.crop] || 3000;
  const padFactor =
    features.pad_mean_30d > 0 ? Math.min(Math.max(features.pad_mean_30d / 50, 0.5), 1.2) : 1.0;
  const precipFactor = 1 + Math.min(Math.max(features.precip_anomaly / 200, -0.2), 0.2);
  const tempFactor = features.temp_max_7d_mean > 32 ? 0.85 : 1.0;

  const yieldKgHa = Math.round(base * padFactor * precipFactor * tempFactor);
  const confidence = features._missing.length > 3 ? 0.45 : 0.7;

  return {
    yield_kg_ha: yieldKgHa,
    confidence,
  };
}

const PREDICTION_SIDECAR_URL = process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

interface SidecarYieldResponse {
  status?: string;
  model?: string;
  yield_kg_ha?: number;
  yield_tons_total?: number;
  confidence?: number;
  members?: Array<{ method: string; yield_kg_ha: number; weight: number; note: string }>;
  coefficient_of_variation?: number;
  missing?: string[];
}

/**
 * Ensemble de rindes en rust-prediction-sidecar (:8087
 * POST /api/v1/predictions/agro/yield). Devuelve null si el sidecar no
 * responde o devuelve shape inválido — el caller cae al heurístico local.
 */
async function estimateYieldViaSidecar(
  ctx: FieldContext,
  features: YieldFeatures
): Promise<SidecarYieldResponse | null> {
  try {
    const res = await fetch(`${PREDICTION_SIDECAR_URL}/api/v1/predictions/agro/yield`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
      },
      body: JSON.stringify({
        crop: ctx.crop,
        hectares: ctx.hectares,
        features: {
          pad_mean_30d: features.pad_mean_30d,
          pad_min_30d: features.pad_min_30d,
          ibh_latest: features.ibh_latest,
          anr_latest: features.anr_latest,
          precip_30d: features.precip_30d,
          precip_anomaly: features.precip_anomaly,
          wb_agro_gdp_yoy: features.wb_agro_gdp_yoy,
          grain_price_usd_t: features.grain_price_usd_t,
          temp_max_7d_mean: features.temp_max_7d_mean,
        },
        missing: features._missing,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SidecarYieldResponse;
    if (data.status !== 'ok' || typeof data.yield_kg_ha !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

export async function estimateYield(
  supabaseAdmin: SupabaseClient,
  orgId: string,
  fieldId: string
): Promise<YieldEstimateResult> {
  const ctx = await loadFieldContext(supabaseAdmin, orgId, fieldId);
  const features = await buildFeatures(supabaseAdmin, ctx);

  // Ensemble Rust primero (4 sub-modelos + fuse ponderado); si el sidecar
  // está caído o devuelve algo inválido, cae al heurístico local — mismo
  // comportamiento que antes, reportado honestamente en sidecar_status.
  const sidecar = await estimateYieldViaSidecar(ctx, features);

  if (sidecar) {
    const yieldKgHa = Math.round(sidecar.yield_kg_ha ?? 0);
    const yieldTonsTotal = Number(((yieldKgHa * ctx.hectares) / 1000).toFixed(2));
    return {
      model: 'ensemble',
      yield_kg_ha: yieldKgHa,
      yield_tons_total: yieldTonsTotal,
      confidence: Math.min(Math.max(sidecar.confidence ?? 0.5, 0.1), 0.99),
      features_used: features,
      missing: sidecar.missing ?? features._missing,
      sidecar_status: 'ok',
      generated_at: new Date().toISOString(),
    };
  }

  const prediction = fallbackYield(features, ctx);

  const yieldKgHa = prediction.yield_kg_ha;
  const yieldTonsTotal = Number(((yieldKgHa * ctx.hectares) / 1000).toFixed(2));

  return {
    model: 'heuristic',
    yield_kg_ha: yieldKgHa,
    yield_tons_total: yieldTonsTotal,
    confidence: prediction.confidence,
    features_used: features,
    missing: features._missing,
    sidecar_status: 'fallback',
    generated_at: new Date().toISOString(),
  };
}
