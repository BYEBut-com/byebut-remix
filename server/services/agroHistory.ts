/**
 * Agro History Service — persistencia de series temporales de open data agro.
 *
 * Fuentes → tabla `agro_open_data_points` (upsert por series_key + period_start):
 * - wb:              indicadores agro World Bank anuales (PIB agro %, US$, rinde)
 * - granos_uy:       pizarra diaria de granos (snapshot por día)
 * - cattle_acg:      ganado en pie USD/kg (snapshot por día)
 * - land_diea:       precio de la tierra por semestre (historia completa)
 * - inia_station:    precip/tmax/tmin diario por estación INIA (año en curso)
 * - inia_gras:       PAD/IBH/ANR por celda de grilla (últimos N años, on-demand)
 * - dicose:          unidades ganaderas por departamento y ejercicio
 * - datosuruguay:    PIB total trimestral + tipo de cambio USD
 * - inumet:          snapshot horario por estación (se conserva el último del día)
 *
 * Los syncs son idempotentes: re-correr pisa el mismo period_start.
 */

import axios from 'axios';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { toIso3 } from './agroService.js';
import {
  INIA_STATIONS,
  decodeIniaPeriod,
  getCattlePricesUY,
  getDicoseSummary,
  getGrainPricesUY,
  getIniaGrid,
  getIniaStationDaily,
  getInumetLatest,
  getLandPriceSeriesUY,
  haversineKm,
  type IniaMetric,
} from './agroUruguay.js';

// ─── Tipos ───────────────────────────────────────────────────────────────────

export interface OpenDataPoint {
  source: string;
  metric: string;
  dims?: Record<string, unknown>;
  value: number | null;
  unit?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  payload?: unknown;
}

const TABLE = 'agro_open_data_points';

function seriesKey(p: OpenDataPoint): string {
  const dims = Object.keys(p.dims ?? {})
    .sort()
    .map((k) => `${k}=${String((p.dims as Record<string, unknown>)[k])}`)
    .join('&');
  return `${p.source}|${p.metric}|${dims}`;
}

/** Upsert idempotente de puntos (chunks de 500). Devuelve filas afectadas.
 *  Dedupe defensivo por (series_key, period_start): Postgres rechaza el chunk
 *  entero si dos filas del mismo upsert comparten la clave de conflicto. */
export async function recordPoints(points: OpenDataPoint[]): Promise<number> {
  if (points.length === 0) return 0;
  const deduped = new Map<string, OpenDataPoint>();
  points.forEach((p, i) => {
    // period_start null → clave única por índice (no colapsar puntos sin fecha)
    deduped.set(`${seriesKey(p)}|${p.period_start ?? `#${i}`}`, p);
  });
  const unique = [...deduped.values()];
  let written = 0;
  for (let i = 0; i < unique.length; i += 500) {
    const chunk = unique.slice(i, i + 500).map((p) => ({
      source: p.source,
      metric: p.metric,
      dims: p.dims ?? {},
      series_key: seriesKey(p),
      value: p.value,
      unit: p.unit ?? null,
      period_start: p.period_start ?? null,
      period_end: p.period_end ?? null,
      payload: p.payload ?? null,
      synced_at: new Date().toISOString(),
    }));
    const { error } = await supabaseAdmin
      .from(TABLE)
      .upsert(chunk, { onConflict: 'series_key,period_start' });
    if (error) {
      logger.warn('[AgroHistory] upsert failed', { error: error.message, chunk: i });
      continue;
    }
    written += chunk.length;
  }
  return written;
}

// ─── World Bank: serie anual completa ────────────────────────────────────────

const WB_HISTORY_INDICATORS: Array<{ code: string; metric: string; unit: string; name: string }> = [
  { code: 'NV.AGR.TOTL.ZS', metric: 'agro_gdp_pct', unit: '%', name: 'Agro: valor agregado (% del PBI)' },
  { code: 'NV.AGR.TOTL.KD', metric: 'agro_gdp_usd', unit: 'US$ current', name: 'PIB agro (US$)' },
  { code: 'AG.YLD.CREL.KG', metric: 'cereal_yield', unit: 'kg/ha', name: 'Rinde de cereales' },
];

interface WbRow {
  date?: string;
  value?: number | null;
}

export async function syncWorldBankAgro(country?: string | null): Promise<number> {
  const iso3 = toIso3(country);
  const points: OpenDataPoint[] = [];
  for (const ind of WB_HISTORY_INDICATORS) {
    try {
      const res = await axios.get(
        `https://api.worldbank.org/v2/country/${iso3}/indicator/${ind.code}`,
        { params: { format: 'json', per_page: 100 }, timeout: 30000 }
      );
      const rows = (Array.isArray(res.data) && Array.isArray(res.data[1]) ? res.data[1] : []) as WbRow[];
      for (const r of rows) {
        if (!r.date || r.value === null || r.value === undefined) continue;
        points.push({
          source: 'wb',
          metric: ind.metric,
          dims: { country: iso3, indicator: ind.code, name: ind.name },
          value: r.value,
          unit: ind.unit,
          period_start: `${r.date}-01-01`,
          payload: { year: Number(r.date) },
        });
      }
    } catch (e) {
      logger.warn('[AgroHistory] WB sync failed', { indicator: ind.code, error: String(e) });
    }
  }
  return recordPoints(points);
}

// ─── Mercado: snapshots diarios ──────────────────────────────────────────────

function parseGrainDate(raw: string | null): string | null {
  if (!raw) return null;
  const m = raw.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export async function syncGrainPrices(): Promise<number> {
  const board = await getGrainPricesUY();
  if (!board) return 0;
  const today = new Date().toISOString().slice(0, 10);
  return recordPoints(
    board.grains.map((g) => ({
      source: 'granos_uy',
      metric: 'grain_price',
      dims: { grain: g.name },
      value: g.price,
      unit: 'USD/ton',
      period_start: parseGrainDate(g.date) ?? today,
      period_end: parseGrainDate(g.date) ?? today,
      payload: { trend: g.trend, variation: g.variation, updated_at: board.updated_at },
    }))
  );
}

export async function syncCattlePrices(): Promise<number> {
  const cattle = await getCattlePricesUY();
  if (!cattle) return 0;
  const today = new Date().toISOString().slice(0, 10);
  const points: OpenDataPoint[] = [];
  for (const [cat, items] of Object.entries(cattle.categories)) {
    for (const p of items) {
      points.push({
        source: 'cattle_acg',
        metric: 'cattle_price',
        dims: { category: cat, name: p.name },
        value: p.price,
        unit: 'USD/kg',
        period_start: today,
        payload: { description: p.description, currency: p.currency },
      });
    }
  }
  return recordPoints(points);
}

export async function syncLandPrices(): Promise<number> {
  const series = await getLandPriceSeriesUY();
  if (!series) return 0;
  return recordPoints(
    series.map((p) => ({
      source: 'land_diea',
      metric: 'land_price_per_ha',
      dims: { semester: p.semester, note: 'compraventas' },
      value: p.price_per_ha_uyu,
      unit: 'UYU/ha (nominal)',
      period_start: landPeriodStart(p.year, p.semester),
      payload: {
        monto_total_uyu: p.monto_total_uyu,
        superficie_total_ha: p.superficie_total_ha,
        operaciones: p.operaciones,
      },
    }))
  );
}

function landPeriodStart(year: number, semester: string): string {
  // Semestre uruguayo: 1 = Ene–Jun, 2 = Jul–Dic
  const sem = semester.trim();
  const isSecond = sem === '2' || /2|ii|segundo/i.test(sem);
  return `${year}-${isSecond ? '07' : '01'}-01`;
}

// ─── INIA estaciones: diario del año en curso ────────────────────────────────

export async function syncIniaStations(): Promise<number> {
  const points: OpenDataPoint[] = [];
  for (const st of INIA_STATIONS) {
    const days = await getIniaStationDaily(st.key);
    if (!days) continue;
    for (const d of days) {
      if (!d.fecha) continue;
      const iso = d.fecha.split('/').reverse().join('-'); // dd/mm/yyyy → yyyy-mm-dd
      const dims = { station: st.key, name: st.name };
      if (d.precip_mm !== null) {
        points.push({ source: 'inia_station', metric: 'precip_mm', dims, value: d.precip_mm, unit: 'mm', period_start: iso, period_end: iso });
      }
      if (d.tmax !== null) {
        points.push({ source: 'inia_station', metric: 'tmax', dims, value: d.tmax, unit: '°C', period_start: iso, period_end: iso });
      }
      if (d.tmin !== null) {
        points.push({ source: 'inia_station', metric: 'tmin', dims, value: d.tmin, unit: '°C', period_start: iso, period_end: iso });
      }
    }
  }
  return recordPoints(points);
}

// ─── INIA grilla: celda más cercana a unas coords (on-demand, últimos años) ──

const INIA_GRID_METRICS: IniaMetric[] = ['pad', 'ibh', 'anr'];

function iniaPeriodToDate(period: string): string | null {
  // "2026-03 década 2" → 2026-03-15 ; "2026-01 mensual" → 2026-01-01
  // (día distinto por tipo de período para no colisionar en el unique index)
  const m = period.match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  if (period.includes('mensual')) return `${m[1]}-${m[2]}-01`;
  const decade = period.includes('década 1') ? '05' : period.includes('década 2') ? '15' : period.includes('década 3') ? '25' : '15';
  return `${m[1]}-${m[2]}-${decade}`;
}

/**
 * Persiste la serie histórica de la celda INIA más cercana a (lat,lng).
 * Descarga los últimos `yearsBack` archivos anuales por métrica.
 */
export async function syncIniaCell(lat: number, lng: number, yearsBack = 3): Promise<number> {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: yearsBack }, (_, i) => currentYear - i);
  const points: OpenDataPoint[] = [];

  for (const metric of INIA_GRID_METRICS) {
    for (const year of years) {
      const grid = await getIniaGrid(metric, year);
      if (!grid) continue;
      const dataCols = grid.header.slice(3);
      let best: { values: number[]; cellLat: number; cellLng: number; dist: number } | null = null;
      for (const values of grid.rows.values()) {
        const cellLng = values[0] ?? 0;
        const cellLat = values[1] ?? 0;
        const dist = haversineKm(lat, lng, cellLat, cellLng);
        if (!best || dist < best.dist) best = { values, cellLat, cellLng, dist };
      }
      if (!best) continue;
      const dims = {
        metric,
        cell_lat: Number(best.cellLat.toFixed(4)),
        cell_lng: Number(best.cellLng.toFixed(4)),
      };
      dataCols.forEach((col, i) => {
        const value = best!.values[i + 2];
        if (value === null || value === undefined || Number.isNaN(value)) return;
        const period = decodeIniaPeriod(col) ?? col;
        const date = iniaPeriodToDate(period);
        if (!date) return;
        points.push({
          source: 'inia_gras',
          metric: `soil_${metric}`,
          dims,
          value,
          unit: metric === 'pad' ? '%' : metric === 'ibh' ? 'índice' : 'mm',
          period_start: date,
          period_end: date,
          payload: { period_label: period, year },
        });
      });
    }
  }
  return recordPoints(points);
}

// ─── DICOSE: unidades ganaderas por depto y ejercicio ─────────────────────────

export async function syncDicose(): Promise<number> {
  const summary = await getDicoseSummary();
  if (!summary) return 0;
  const period = summary.ejercicio ? `${summary.ejercicio}-12-31` : null;
  const points: OpenDataPoint[] = summary.by_department.map((d) => ({
    source: 'dicose',
    metric: 'livestock_units',
    dims: { dept_code: d.dept_code, dept: d.dept },
    value: d.unidades_ganaderas,
    unit: 'unidades ganaderas',
    period_start: period,
    period_end: period,
    payload: {
      superficie_ganadera_ha: d.superficie_ganadera_ha,
      tenedores: d.tenedores,
      ejercicio: summary.ejercicio,
    },
  }));
  // Total nacional como serie aparte
  points.push({
    source: 'dicose',
    metric: 'livestock_units_total',
    dims: { scope: 'national' },
    value: summary.totals.unidades_ganaderas,
    unit: 'unidades ganaderas',
    period_start: period,
    period_end: period,
    payload: { ejercicio: summary.ejercicio, tenedores: summary.totals.tenedores },
  });
  return recordPoints(points);
}

// ─── datosuruguay: PIB total + tipo de cambio ────────────────────────────────

const DU_BASE = 'https://datosuruguay.com/api/v1';

async function fetchDatosUruguay(path: string): Promise<Array<{ date: string; series: string; value: number | null }>> {
  const res = await axios.get(`${DU_BASE}${path}`, { timeout: 30000 });
  const data = res.data?.data;
  return Array.isArray(data) ? data : [];
}

export async function syncDatosUruguay(): Promise<number> {
  const points: OpenDataPoint[] = [];
  try {
    const gdp = await fetchDatosUruguay('/gdp');
    for (const r of gdp) {
      if (!r.date || r.value === null || r.value === undefined) continue;
      points.push({
        source: 'datosuruguay',
        metric: r.series === 'nominal' ? 'gdp_nominal' : `gdp_${r.series}`,
        dims: { series: r.series },
        value: r.value,
        unit: r.series === 'nominal' ? 'M UYU' : '%',
        period_start: r.date,
        payload: { note: 'PIB total Uruguay (no desagregado por sector)' },
      });
    }
  } catch (e) {
    logger.warn('[AgroHistory] datosuruguay gdp failed', { error: String(e) });
  }
  try {
    const fx = await fetchDatosUruguay('/exchange-rates/usd');
    for (const r of fx) {
      if (!r.date || r.value === null || r.value === undefined) continue;
      points.push({
        source: 'datosuruguay',
        metric: 'exchange_rate_usd',
        dims: { series: r.series },
        value: r.value,
        unit: 'UYU/USD',
        period_start: r.date,
        payload: {},
      });
    }
  } catch (e) {
    logger.warn('[AgroHistory] datosuruguay fx failed', { error: String(e) });
  }
  return recordPoints(points);
}

// ─── INUMET: snapshot horario (último reporte por estación por día) ──────────

export async function syncInumet(): Promise<number> {
  const stations = await getInumetLatest(24);
  if (stations.length === 0) return 0;
  const today = new Date().toISOString().slice(0, 10);
  const points: OpenDataPoint[] = [];
  const wanted: Record<string, { metric: string; unit: string }> = {
    air_temperature: { metric: 'temperature', unit: '°C' },
    relative_humidity: { metric: 'humidity', unit: '%' },
    wind_speed: { metric: 'wind_speed', unit: 'm/s' },
    precipitation_amount: { metric: 'precip_hourly', unit: 'mm' },
  };
  for (const st of stations) {
    for (const [varName, cfg] of Object.entries(wanted)) {
      const v = st.vars[varName]?.value;
      if (v === null || v === undefined) continue;
      points.push({
        source: 'inumet',
        metric: cfg.metric,
        dims: { station: st.wigos, lat: st.lat, lng: st.lng },
        value: v,
        unit: cfg.unit,
        period_start: today,
        period_end: today,
        payload: { report_time: st.report_time },
      });
    }
  }
  return recordPoints(points);
}

// ─── Orquestación: qué sincronizar y cuándo ──────────────────────────────────

export const HISTORY_SOURCES = [
  'wb',
  'granos_uy',
  'cattle_acg',
  'land_diea',
  'inia_station',
  'dicose',
  'datosuruguay',
  'inumet',
] as const;

/** TTL de re-sync por fuente (datos públicos de cadencia conocida). */
const SOURCE_TTL_MS: Record<string, number> = {
  granos_uy: 20 * 3600_000,
  cattle_acg: 20 * 3600_000,
  inumet: 20 * 3600_000,
  datosuruguay: 20 * 3600_000,
  inia_station: 12 * 3600_000,
  land_diea: 7 * 24 * 3600_000,
  dicose: 7 * 24 * 3600_000,
  wb: 7 * 24 * 3600_000,
};

const syncFns: Record<string, () => Promise<number>> = {
  wb: () => syncWorldBankAgro('URY'),
  granos_uy: syncGrainPrices,
  cattle_acg: syncCattlePrices,
  land_diea: syncLandPrices,
  inia_station: syncIniaStations,
  dicose: syncDicose,
  datosuruguay: syncDatosUruguay,
  inumet: syncInumet,
};

async function lastSyncedAt(source: string): Promise<number> {
  const { data } = await supabaseAdmin
    .from(TABLE)
    .select('synced_at')
    .eq('source', source)
    .order('synced_at', { ascending: false })
    .limit(1);
  const ts = data?.[0]?.synced_at;
  return ts ? new Date(ts).getTime() : 0;
}

/** Sincroniza las fuentes cuyo último sync es más viejo que su TTL. */
export async function ensureHistorySynced(sources?: string[]): Promise<Record<string, number>> {
  const wanted = sources ?? [...HISTORY_SOURCES];
  const results: Record<string, number> = {};
  await Promise.all(
    wanted.map(async (source) => {
      const fn = syncFns[source];
      if (!fn) return;
      const last = await lastSyncedAt(source);
      if (Date.now() - last < (SOURCE_TTL_MS[source] ?? 24 * 3600_000)) {
        results[source] = -1; // fresco, no se tocó
        return;
      }
      try {
        results[source] = await fn();
      } catch (e) {
        logger.warn('[AgroHistory] sync failed', { source, error: String(e) });
        results[source] = -2;
      }
    })
  );
  return results;
}

/** Sync forzado de una o todas las fuentes. */
export async function syncHistory(sources?: string[]): Promise<Record<string, number>> {
  const wanted = sources ?? [...HISTORY_SOURCES];
  const results: Record<string, number> = {};
  for (const source of wanted) {
    const fn = syncFns[source];
    if (!fn) continue;
    try {
      results[source] = await fn();
    } catch (e) {
      logger.warn('[AgroHistory] forced sync failed', { source, error: String(e) });
      results[source] = -1;
    }
  }
  return results;
}

// ─── Consultas ───────────────────────────────────────────────────────────────

export async function queryHistory(params: {
  source?: string;
  metric?: string;
  dims?: Record<string, unknown>;
  from?: string;
  to?: string;
  limit?: number;
}) {
  const limit = Math.min(params.limit ?? 2000, 5000);
  const base = () => {
    let q = supabaseAdmin
      .from(TABLE)
      .select('source,metric,dims,value,unit,period_start,period_end,payload,synced_at')
      .order('period_start', { ascending: true });
    if (params.source) q = q.eq('source', params.source);
    if (params.metric) q = q.eq('metric', params.metric);
    if (params.from) q = q.gte('period_start', params.from);
    if (params.to) q = q.lte('period_start', params.to);
    if (params.dims) {
      for (const [k, v] of Object.entries(params.dims)) {
        q = q.filter(`dims->>${k}`, 'eq', String(v));
      }
    }
    return q;
  };
  // PostgREST capa en ~1000 filas por request → paginar
  const rows: unknown[] = [];
  const PAGE = 1000;
  for (let offset = 0; offset < limit; offset += PAGE) {
    const { data, error } = await base().range(offset, Math.min(offset + PAGE, limit) - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE || rows.length >= limit) break;
  }
  return rows.slice(0, limit);
}

/** Series disponibles para el picker del dashboard (dedupe en JS).
 *  Pagina porque PostgREST capa las respuestas en ~1000 filas. */
export async function listHistorySeries() {
  const all: Array<{ source: string; metric: string; dims: unknown; unit: string | null }> = [];
  const PAGE = 1000;
  for (let offset = 0; offset < 50000; offset += PAGE) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('source,metric,dims,unit')
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  const seen = new Map<string, { source: string; metric: string; dims: Record<string, unknown>; unit: string | null; count: number }>();
  for (const row of all) {
    const dims = (row.dims ?? {}) as Record<string, unknown>;
    const key = `${row.source}|${row.metric}|${JSON.stringify(Object.keys(dims).sort().reduce((o, k) => ({ ...o, [k]: dims[k] }), {}))}`;
    const cur = seen.get(key);
    if (cur) cur.count++;
    else seen.set(key, { source: row.source, metric: row.metric, dims, unit: row.unit, count: 1 });
  }
  return [...seen.values()].sort((a, b) => a.source.localeCompare(b.source) || a.metric.localeCompare(b.metric));
}
