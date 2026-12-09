/**
 * Agro Uruguay Service — open data agropecuario de Uruguay.
 *
 * Fuentes (todas sin API key, verificadas 2026-12-08):
 * - catalogodatos.gub.uy (CKAN API): MGAP, INIA, INUMET datasets
 * - INIA GRAS: balance hídrico de suelos por grilla (PAD/IBH/ANR) + estaciones
 * - INUMET WIS2 (w2b.inumet.gub.uy/oapi): observaciones horarias OGC
 * - granos.uy: pizarra diaria de granos (HTML server-rendered)
 * - UruguayAPI (proxy): precios de ganado USD/kg
 * - DIEA/MGAP: serie precio de la tierra (compraventas)
 * - MGAP/SNIG DICOSE: declaración jurada ganadera anual
 *
 * Todo se cachea en memoria; los datasets pesados (INIA grilla, DICOSE, INUMET)
 * usan TTL largo porque su cadencia de publicación es diaria/anual.
 */

import axios from 'axios';
import { logger } from './logger.js';

// ─── Cache en memoria ────────────────────────────────────────────────────────

const cache = new Map<string, { value: unknown; expiresAt: number }>();

async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;
  try {
    const value = await fetcher();
    cache.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  } catch (error) {
    logger.warn('[AgroUY] fetch failed', {
      key,
      error: error instanceof Error ? error.message : String(error),
    });
    return hit ? (hit.value as T) : null;
  }
}

const TTL_DAY = 24 * 60 * 60 * 1000;
const TTL_HOUR = 60 * 60 * 1000;
const TTL_SHORT = 15 * 60 * 1000;

const CKAN = 'https://catalogodatos.gub.uy/api/3/action';
const HTTP = axios.create({ timeout: 30000, headers: { 'User-Agent': 'ByeBut-AgroUY/1.0' } });

// ─── Parsing CSV mínimo (comillas, ; o ,) ─────────────────────────────────────

export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

export function parseCsv(text: string): string[][] {
  // Detecta delimitador por la primera línea
  const firstLine = text.slice(0, text.indexOf('\n') + 1 || 500);
  const delim =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  return parseDelimited(text, delim);
}

/** Parsea número con coma o punto decimal; los miles con punto se ignoran. */
export function parseNumber(raw: string | undefined | null): number | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).trim().replace(/\s/g, '');
  if (!cleaned) return null;
  // "1.234,56" → miles con punto + decimal coma; "1234.56" → decimal punto
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

// ─── CKAN helpers ────────────────────────────────────────────────────────────

export interface CkanResource {
  name?: string;
  url: string;
  format?: string;
}

export interface CkanPackage {
  id: string;
  name: string;
  title?: string;
  notes?: string;
  organization?: { name?: string; title?: string };
  resources: CkanResource[];
  metadata_modified?: string;
}

export async function ckanPackageShow(name: string): Promise<CkanPackage | null> {
  const res = await HTTP.get(`${CKAN}/package_show`, { params: { id: name } });
  const result = res.data?.result;
  if (!result?.id) return null;
  return result as CkanPackage;
}

export async function ckanSearch(params: {
  q?: string;
  organization?: string;
  rows?: number;
  start?: number;
  sort?: string;
}): Promise<{ count: number; results: CkanPackage[] }> {
  const res = await HTTP.get(`${CKAN}/package_search`, {
    params: {
      q: params.q ?? '',
      rows: Math.min(params.rows ?? 20, 50),
      start: params.start ?? 0,
      sort: params.sort ?? 'metadata_modified desc',
      ...(params.organization ? { fq: `organization:${params.organization}` } : {}),
    },
  });
  const result = res.data?.result;
  return { count: result?.count ?? 0, results: (result?.results ?? []) as CkanPackage[] };
}

/** Último recurso CSV del paquete que matchee el patrón (por defecto el de mayor año en la URL). */
export function latestCsvResource(pkg: CkanPackage, namePattern?: RegExp): CkanResource | null {
  const csvs = (pkg.resources ?? []).filter(
    (r) =>
      r.format?.toUpperCase() === 'CSV' &&
      (!namePattern || namePattern.test(r.url) || namePattern.test(r.name ?? ''))
  );
  if (csvs.length === 0) return null;
  // El año se saca del nombre del recurso o del filename del URL — NUNCA del UUID
  // (los UUIDs de CKAN pueden contener secuencias tipo "2012").
  const yearOf = (r: CkanResource): number => {
    const fromName = r.name?.match(/(19|20)\d{2}/)?.[0];
    if (fromName) return Number(fromName);
    const matches = [...r.url.matchAll(/(19|20)\d{2}(?=\.csv)/g)];
    const last = matches[matches.length - 1];
    return last ? Number(last[1]) : 0;
  };
  csvs.sort((a, b) => yearOf(b) - yearOf(a) || (b.name ?? '').localeCompare(a.name ?? ''));
  return csvs[0] ?? null;
}

export async function fetchCsvRows(url: string): Promise<string[][]> {
  const res = await HTTP.get(url, { responseType: 'text', timeout: 60000 });
  return parseCsv(String(res.data));
}

// ─── INIA: balance hídrico de suelos por grilla ──────────────────────────────

export type IniaMetric = 'pad' | 'ibh' | 'anr';

const INIA_DATASETS: Record<
  IniaMetric,
  { dataset: string; pattern: RegExp; label: string; unit: string }
> = {
  pad: {
    dataset: 'inia-pad-por-grilla',
    pattern: /inia_gras_pad\d{4}\.csv/i,
    label: 'Agua disponible en suelo (PAD)',
    unit: '%',
  },
  ibh: {
    dataset: 'inia-ibh-por-grilla',
    pattern: /inia_gras_ibh\d{4}\.csv/i,
    label: 'Bienestar hídrico (IBH)',
    unit: 'índice',
  },
  anr: {
    dataset: 'inia-anr-por-grilla',
    pattern: /inia_gras_anr\d{4}\.csv/i,
    label: 'Agua no retenida (ANR)',
    unit: 'mm',
  },
};

export interface SoilCellSeries {
  metric: IniaMetric;
  label: string;
  unit: string;
  cell: { lat: number; lng: number };
  distance_km: number;
  year: number;
  /** Últimas ~12 observaciones decenales/mensuales de la celda más cercana. */
  series: Array<{ period: string; value: number | null }>;
  source: 'INIA-GRAS';
}

export function decodeIniaPeriod(col: string): string | null {
  const m = col.match(/^(\d{4})_(\d{2})(\d)$/);
  if (!m) return null;
  const [, year, month, decade] = m;
  const d = decade === '0' ? 'mensual' : `década ${decade}`;
  return `${year}-${month} ${d}`;
}

export async function getIniaGrid(
  metric: IniaMetric,
  year?: number
): Promise<{ header: string[]; rows: Map<string, number[]> } | null> {
  const cfg = INIA_DATASETS[metric];
  const pattern = year ? new RegExp(`inia_gras_${metric}${year}\\.csv`, 'i') : cfg.pattern;
  const cacheKey = year ? `uy:inia:grid:${metric}:${year}` : `uy:inia:grid:${metric}`;
  return cached(cacheKey, TTL_DAY, async () => {
    const pkg = await ckanPackageShow(cfg.dataset);
    const res = pkg ? latestCsvResource(pkg, pattern) : null;
    if (!res) return null;
    const rows = await fetchCsvRows(res.url);
    const header = rows[0] ?? [];
    if (rows.length < 2 || header.length < 4) return null;
    const map = new Map<string, number[]>();
    for (const r of rows.slice(1)) {
      if (r.length < 3) continue;
      const id = r[0];
      const lng = parseNumber(r[1]);
      const lat = parseNumber(r[2]);
      if (id === undefined || lng === null || lat === null) continue;
      // Guardamos coords en columnas extra lógicas: values = [lng, lat, ...data]
      map.set(id, [lng, lat, ...r.slice(3).map((v) => parseNumber(v) ?? NaN)]);
    }
    return { header, rows: map };
  });
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** PAD/IBH/ANR para la celda INIA más cercana a unas coordenadas. */
export async function getSoilWater(lat: number, lng: number): Promise<SoilCellSeries[]> {
  const out: SoilCellSeries[] = [];
  for (const metric of ['pad', 'ibh', 'anr'] as IniaMetric[]) {
    const cfg = INIA_DATASETS[metric];
    const grid = await getIniaGrid(metric);
    if (!grid) continue;

    // Columnas de datos = header[3..] (id, Longitud, Latitud primero).
    // values = [lng, lat, ...data desde header[3]] → header[3+i] vive en values[i+2].
    const dataCols = grid.header.slice(3).map((h, i) => ({ col: h, idx: i + 2 }));

    let best: { id: string; values: number[]; dist: number } | null = null;
    for (const [id, values] of grid.rows) {
      const cellLng = values[0] ?? 0;
      const cellLat = values[1] ?? 0;
      const dist = haversineKm(lat, lng, cellLat, cellLng);
      if (!best || dist < best.dist) best = { id, values, dist };
    }
    if (!best) continue;

    // Últimas 12 columnas con datos
    const series = dataCols
      .map((d, i) => ({
        period: decodeIniaPeriod(d.col) ?? d.col,
        value: best!.values[d.idx] ?? null,
      }))
      .filter((s) => s.value !== null && !Number.isNaN(s.value))
      .slice(-12)
      .reverse();

    const year = Number(
      grid.header[grid.header.length - 1]?.match(/^(\d{4})_/)?.[1] ?? new Date().getFullYear()
    );
    out.push({
      metric,
      label: cfg.label,
      unit: cfg.unit,
      cell: { lat: best.values[1] ?? 0, lng: best.values[0] ?? 0 },
      distance_km: Math.round(best.dist * 10) / 10,
      year,
      series,
      source: 'INIA-GRAS',
    });
  }
  return out;
}

// ─── INIA: estaciones agro-meteorológicas ────────────────────────────────────

export interface IniaStation {
  key: string;
  name: string;
  lat: number;
  lng: number;
  elevation_m: number;
  dataset: string;
}

export const INIA_STATIONS: IniaStation[] = [
  {
    key: 'sg',
    name: 'Salto Grande',
    lat: -31.2727778,
    lng: -57.8908333,
    elevation_m: 47,
    dataset: 'inia-precipitacion-temps-extremas-sg',
  },
  {
    key: 'le',
    name: 'La Estanzuela',
    lat: -34.3372222,
    lng: -57.6922222,
    elevation_m: 72,
    dataset: 'inia-precipitacion-temps-extremas-le',
  },
  {
    key: 'lb',
    name: 'Las Brujas',
    lat: -34.67,
    lng: -56.34,
    elevation_m: 40,
    dataset: 'inia-precipitacion-temps-extremas-lb',
  },
  {
    key: 'tyt',
    name: 'Treinta y Tres',
    lat: -33.275,
    lng: -54.1722222,
    elevation_m: 22,
    dataset: 'inia-precipitacion-temps-extremas-tyt',
  },
  {
    key: 'tb',
    name: 'Tacuarembó',
    lat: -31.7088889,
    lng: -55.8266667,
    elevation_m: 115,
    dataset: 'inia-precipitacion-temps-extremas-tb',
  },
];

export function nearestIniaStation(
  lat: number,
  lng: number
): { station: IniaStation; distance_km: number } {
  let best = INIA_STATIONS[0]!;
  let bestDist = Infinity;
  for (const s of INIA_STATIONS) {
    const d = haversineKm(lat, lng, s.lat, s.lng);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return { station: best, distance_km: Math.round(bestDist * 10) / 10 };
}

export interface StationDaily {
  fecha: string;
  tmax: number | null;
  tmin: number | null;
  precip_mm: number | null;
}

export interface StationSummary {
  station: IniaStation;
  year: number;
  last_observation: StationDaily | null;
  precip_7d_mm: number;
  precip_30d_mm: number;
  days_with_rain_30d: number;
  avg_tmax_30d: number | null;
  series_tail: StationDaily[];
  source: 'INIA';
}

/** Serie diaria completa de una estación INIA para un año (fecha, tmax, tmin, precip). */
export async function getIniaStationDaily(
  stationKey: string,
  year?: number
): Promise<StationDaily[] | null> {
  const station = INIA_STATIONS.find((s) => s.key === stationKey);
  if (!station) return null;
  const y = year ?? new Date().getFullYear();
  return cached(`uy:inia:station-daily:${station.key}:${y}`, TTL_HOUR, async () => {
    const pkg = await ckanPackageShow(station.dataset);
    const res = pkg ? latestCsvResource(pkg, new RegExp(`${station.key}_${y}\\.csv$`, 'i')) : null;
    if (!res) return null;
    const rows = await fetchCsvRows(res.url);
    const header = rows[0]?.map((h) => h.trim().toLowerCase());
    return rows
      .slice(1)
      .map((r) => {
        const obj: Record<string, string> = {};
        header?.forEach((h, i) => {
          obj[h] = r[i] ?? '';
        });
        return {
          fecha: obj.fecha ?? '',
          tmax: parseNumber(obj.temperaturamaxima),
          tmin: parseNumber(obj.temperaturaminima),
          precip_mm: parseNumber(obj.pluviometro),
        };
      })
      .filter((d) => d.fecha);
  });
}

/** Últimas observaciones diarias de una estación INIA (año en curso). */
export async function getIniaStationSummary(stationKey: string): Promise<StationSummary | null> {
  const station = INIA_STATIONS.find((s) => s.key === stationKey);
  if (!station) return null;
  const year = new Date().getFullYear();
  return cached(`uy:inia:station:${station.key}:${year}`, TTL_HOUR, async () => {
    const days = (await getIniaStationDaily(station.key, year)) ?? [];
    if (days.length === 0) return null;

    const last30 = days.slice(-30);
    const last7 = days.slice(-7);
    const precip = (arr: StationDaily[]) => arr.reduce((s, d) => s + (d.precip_mm ?? 0), 0);
    const tmaxes = last30.map((d) => d.tmax).filter((v): v is number => v !== null);
    return {
      station,
      year,
      last_observation: days[days.length - 1] ?? null,
      precip_7d_mm: Math.round(precip(last7) * 10) / 10,
      precip_30d_mm: Math.round(precip(last30) * 10) / 10,
      days_with_rain_30d: last30.filter((d) => (d.precip_mm ?? 0) > 0.2).length,
      avg_tmax_30d: tmaxes.length
        ? Math.round((tmaxes.reduce((a, b) => a + b, 0) / tmaxes.length) * 10) / 10
        : null,
      series_tail: days.slice(-14),
      source: 'INIA',
    } satisfies StationSummary;
  });
}

// ─── INUMET WIS2: observaciones horarias recientes ───────────────────────────

const WIS2_COLLECTION = 'urn:wmo:md:uy-inumet:surface-based-observations.synop';
const WIS2_URL = `https://w2b.inumet.gub.uy/oapi/collections/${WIS2_COLLECTION}/items`;

export interface InumetStationObs {
  wigos: string;
  lat: number;
  lng: number;
  elevation_m: number | null;
  report_time: string | null;
  vars: Record<string, { value: number | null; unit: string | null; description: string | null }>;
}

const WIS2_VARS_OF_INTEREST = new Set([
  'air_temperature',
  'dew_point_temperature',
  'relative_humidity',
  'precipitation_amount',
  'wind_speed',
  'wind_direction',
  'pressure',
  'maximum_temperature_at_height_and_over_period_specified',
  'minimum_temperature_at_height_and_over_period_specified',
]);

/** Observaciones más recientes por estación INUMET (ventana de horas hacia atrás). */
export async function getInumetLatest(hoursBack = 12): Promise<InumetStationObs[]> {
  const since = new Date(Date.now() - hoursBack * 3600_000).toISOString().slice(0, 19) + 'Z';
  return (
    (await cached(`uy:inumet:${since.slice(0, 13)}`, TTL_HOUR, async () => {
      const res = await HTTP.get(WIS2_URL, {
        params: {
          f: 'json',
          limit: 1000,
          datetime: `${since}/${new Date().toISOString().slice(0, 19)}Z`,
        },
      });
      const features = res.data?.features ?? [];
      const byStation = new Map<string, InumetStationObs>();
      for (const f of features) {
        const p = f.properties ?? {};
        const wigos = String(p.wigos_station_identifier ?? '');
        if (!wigos || !p.name || !WIS2_VARS_OF_INTEREST.has(String(p.name))) continue;
        const [lng, lat, elev] = Array.isArray(f.geometry?.coordinates)
          ? f.geometry.coordinates
          : [null, null, null];
        let obs = byStation.get(wigos);
        if (!obs) {
          obs = {
            wigos,
            lat: typeof lat === 'number' ? lat : 0,
            lng: typeof lng === 'number' ? lng : 0,
            elevation_m: typeof elev === 'number' ? elev : null,
            report_time: null,
            vars: {},
          };
          byStation.set(wigos, obs);
        }
        const rt = p.reportTime ?? p.phenomenonTime ?? '';
        if (rt > (obs.report_time ?? '')) obs.report_time = rt;
        obs.vars[String(p.name)] = {
          value: typeof p.value === 'number' ? p.value : null,
          unit: typeof p.units === 'string' ? p.units : null,
          description: typeof p.description === 'string' ? p.description : null,
        };
      }
      return [...byStation.values()].sort((a, b) =>
        (b.report_time ?? '').localeCompare(a.report_time ?? '')
      );
    })) ?? []
  );
}

// ─── Mercado UY: pizarra granos + ganado + tierra ─────────────────────────────

export interface GrainPrice {
  name: string;
  price: number;
  unit: 'USD/ton';
  date: string | null;
  trend: 'up' | 'down' | 'flat';
  variation: number | null;
}

export interface GrainBoard {
  updated_at: string | null;
  grains: GrainPrice[];
  cme_reference?: { name: string; price_usd_ton: number | null; note: string }[];
  source: 'granos.uy';
}

/** Pizarra diaria de granos de granos.uy (HTML server-rendered). */
export async function getGrainPricesUY(): Promise<GrainBoard | null> {
  return cached('uy:market:granos', TTL_HOUR, async () => {
    const res = await HTTP.get('https://granos.uy/', { responseType: 'text', timeout: 20000 });
    const html = String(res.data);
    const grains: GrainPrice[] = [];

    const filaRe =
      /pizarra-tabla__fila[\s\S]*?<strong>([^<]+)<\/strong>[\s\S]*?<small>Precios en USD\/ton · ([\d/]+)<\/small>[\s\S]*?pizarra-tabla__precio">([\d.,]+)<[\s\S]*?tendencia--(sube|baja|igual)"[\s\S]*?<span class="valor">([+\-\d.,]+)<\/span>/g;
    let m: RegExpExecArray | null;
    while ((m = filaRe.exec(html)) !== null) {
      grains.push({
        name: (m[1] ?? '').trim(),
        date: m[2] ?? null,
        price: parseNumber(m[3]) ?? 0,
        trend: m[4] === 'sube' ? 'up' : m[4] === 'baja' ? 'down' : 'flat',
        variation: parseNumber(m[5]),
        unit: 'USD/ton',
      });
    }

    const updatedMatch = html.match(/Última actualización:\s*<strong>([^<]+)<\/strong>/);
    if (grains.length === 0) return null;
    return {
      updated_at: updatedMatch?.[1]?.trim() ?? null,
      grains,
      source: 'granos.uy',
    } satisfies GrainBoard;
  });
}

export interface CattlePrice {
  category: string;
  name: string;
  price: number;
  currency: string;
  unit: 'USD/kg';
  description: string | null;
}

/** Precios de ganado Uruguay (proxy UruguayAPI → ACG). */
export async function getCattlePricesUY(): Promise<{
  categories: Record<string, CattlePrice[]>;
  source: string;
} | null> {
  return cached('uy:market:cattle', TTL_HOUR, async () => {
    const res = await HTTP.get('https://uruguayapi.onrender.com/api/v1/cattle/prices', {
      timeout: 20000,
    });
    const data = res.data as Record<
      string,
      Record<string, { price?: string; currency?: string; description?: string }>
    >;
    const categories: Record<string, CattlePrice[]> = {};
    for (const [cat, items] of Object.entries(data ?? {})) {
      if (!items || typeof items !== 'object') continue;
      categories[cat] = Object.entries(items)
        .map(([name, info]) => ({
          category: cat,
          name,
          price: parseNumber(info?.price) ?? 0,
          currency: info?.currency ?? 'USD',
          unit: 'USD/kg' as const,
          description: info?.description ?? null,
        }))
        .filter((p) => p.price > 0);
    }
    if (Object.keys(categories).length === 0) return null;
    return { categories, source: 'UruguayAPI/ACG' };
  });
}

export interface LandPricePoint {
  year: number;
  semester: string;
  monto_total_uyu: number | null;
  superficie_total_ha: number | null;
  operaciones: number | null;
  price_per_ha_uyu: number | null;
}

/** Parsea el CSV completo de compraventas de tierra (todos los semestres).
 *  El archivo es por departamento (sin columna depto — implícita por posición):
 *  se agrega a nivel nacional sumando monto y superficie por (año, semestre).
 *  Formato de línea: ano,"Sem",monto_ent,monto_dec,sup_ent,sup_dec,cuenta
 *  donde los decimales son centavos (coma decimal → 2 dígitos). */
export async function getLandPriceSeriesUY(): Promise<LandPricePoint[] | null> {
  return cached('uy:market:land:full', TTL_DAY, async () => {
    const pkg = await ckanPackageShow('mgap-serie-precio-de-la-tierra-compraventas');
    const res = pkg ? latestCsvResource(pkg, /semestre-ao-y-departamento\.csv$/i) : null;
    if (!res) return null;
    const text = String((await HTTP.get(res.url, { responseType: 'text', timeout: 30000 })).data);
    const lines = text.split(/\r?\n/).filter((l) => l.trim());

    interface Acc {
      monto: number;
      sup: number;
      ops: number;
      deptRows: number;
    }
    const bySemester = new Map<string, Acc>();
    for (const line of lines.slice(1)) {
      const parts = line.split(',');
      if (parts.length !== 7) continue;
      const year = Number(parts[0]);
      const semester = parts[1]?.replace(/"/g, '').trim() ?? '';
      const monto = Number(parts[2]) + Number(parts[3] ?? 0) / 100;
      const sup = Number(parts[4]) + Number(parts[5] ?? 0) / 100;
      const ops = Number(parts[6]);
      if (!Number.isFinite(year) || !semester || !Number.isFinite(monto) || !Number.isFinite(sup))
        continue;
      const key = `${year}|${semester}`;
      const cur = bySemester.get(key) ?? { monto: 0, sup: 0, ops: 0, deptRows: 0 };
      cur.monto += monto;
      cur.sup += sup;
      cur.ops += Number.isFinite(ops) ? ops : 0;
      cur.deptRows += 1;
      bySemester.set(key, cur);
    }

    const points: LandPricePoint[] = [...bySemester.entries()]
      .map(([key, a]) => {
        const [yearStr, semester = ''] = key.split('|');
        const year = Number(yearStr);
        return {
          year,
          semester,
          monto_total_uyu: Math.round(a.monto),
          superficie_total_ha: Math.round(a.sup * 100) / 100,
          operaciones: a.ops,
          price_per_ha_uyu: a.sup > 0 ? Math.round(a.monto / a.sup) : null,
        };
      })
      .sort(
        (a, b) =>
          a.year - b.year || a.semester.localeCompare(b.semester, undefined, { numeric: true })
      );

    return points.length > 0 ? points : null;
  });
}

/** Serie precio de la tierra — compraventas DIEA/MGAP (últimos semestres). */
export async function getLandPricesUY(limit = 8): Promise<{
  points: LandPricePoint[];
  source: string;
  note: string;
} | null> {
  const all = await getLandPriceSeriesUY();
  if (!all) return null;
  return {
    points: all.slice(-limit),
    source: 'DIEA/MGAP — Catálogo de Datos Abiertos',
    note: 'Montos nominales en pesos uruguayos; precio/ha = monto ÷ superficie del semestre.',
  };
}

export async function getMarketUY() {
  const [grains, cattle, land] = await Promise.all([
    getGrainPricesUY(),
    getCattlePricesUY(),
    getLandPricesUY(),
  ]);
  return { grains, cattle, land };
}

// ─── DICOSE/SNIG: declaración jurada ganadera ────────────────────────────────

const DEPARTAMENTOS_UY: Record<number, string> = {
  1: 'Artigas',
  2: 'Canelones',
  3: 'Cerro Largo',
  4: 'Colonia',
  5: 'Durazno',
  6: 'Flores',
  7: 'Florida',
  8: 'Lavalleja',
  9: 'Maldonado',
  10: 'Montevideo',
  11: 'Paysandú',
  12: 'Río Negro',
  13: 'Rivera',
  14: 'Rocha',
  15: 'Salto',
  16: 'San José',
  17: 'Soriano',
  18: 'Tacuarembó',
  19: 'Treinta y Tres',
};

export interface LivestockDept {
  dept_code: number;
  dept: string;
  unidades_ganaderas: number;
  superficie_ganadera_ha: number;
  tenedores: number;
}

export interface DicoseSummary {
  ejercicio: number | null;
  by_department: LivestockDept[];
  totals: { unidades_ganaderas: number; superficie_ganadera_ha: number; tenedores: number };
  dataset: string;
  source: 'MGAP/SNIG DICOSE';
}

/** Resumen DICOSE del ejercicio más reciente (agregado por departamento). */
export async function getDicoseSummary(): Promise<DicoseSummary | null> {
  return cached('uy:dicose:latest', TTL_DAY, async () => {
    const search = await ckanSearch({ organization: 'mgap', q: 'DICOSE', rows: 5 });
    const pkg = search.results[0];
    if (!pkg) return null;
    const res = (pkg.resources ?? []).find(
      (r) =>
        r.format?.toUpperCase() === 'CSV' &&
        /datos generales/i.test(r.name ?? '') &&
        !/metadatos/i.test(r.name ?? '')
    );
    if (!res) return null;

    const rows = await fetchCsvRows(res.url);
    const header = rows[0] ?? [];
    const idx = {
      ejercicio: header.findIndex((h) => /Ejercicio/i.test(h)),
      dept: header.findIndex((h) => /DepartamentoCodigo/i.test(h)),
      ug: header.findIndex((h) => /UnidadesGanaderas/i.test(h)),
      sg: header.findIndex((h) => /SuperficieGanadera/i.test(h)),
      tenedores: header.findIndex((h) => /CantidadTenedores/i.test(h)),
    };
    if (idx.dept < 0 || idx.ug < 0) return null;

    const byDept = new Map<number, LivestockDept>();
    let ejercicio: number | null = null;
    for (const r of rows.slice(1)) {
      const deptCode = Number(r[idx.dept]);
      if (!Number.isFinite(deptCode) || deptCode < 1 || deptCode > 19) continue;
      const ex = idx.ejercicio >= 0 ? Number(r[idx.ejercicio]) : NaN;
      if (Number.isFinite(ex)) ejercicio = ex;
      const ug = parseNumber(r[idx.ug]) ?? 0;
      const sg = idx.sg >= 0 ? (parseNumber(r[idx.sg]) ?? 0) : 0;
      const ten = idx.tenedores >= 0 ? (parseNumber(r[idx.tenedores]) ?? 0) : 0;
      const cur = byDept.get(deptCode) ?? {
        dept_code: deptCode,
        dept: DEPARTAMENTOS_UY[deptCode] ?? `Depto ${deptCode}`,
        unidades_ganaderas: 0,
        superficie_ganadera_ha: 0,
        tenedores: 0,
      };
      cur.unidades_ganaderas += ug;
      cur.superficie_ganadera_ha += sg;
      cur.tenedores += ten;
      byDept.set(deptCode, cur);
    }

    const list = [...byDept.values()].sort((a, b) => b.unidades_ganaderas - a.unidades_ganaderas);
    return {
      ejercicio,
      by_department: list,
      totals: {
        unidades_ganaderas: list.reduce((s, d) => s + d.unidades_ganaderas, 0),
        superficie_ganadera_ha: Math.round(list.reduce((s, d) => s + d.superficie_ganadera_ha, 0)),
        tenedores: list.reduce((s, d) => s + d.tenedores, 0),
      },
      dataset: pkg.name,
      source: 'MGAP/SNIG DICOSE',
    } satisfies DicoseSummary;
  });
}

// ─── Búsqueda genérica CKAN ──────────────────────────────────────────────────

export async function searchAgroDatasets(params: {
  q?: string;
  organization?: string;
  rows?: number;
}) {
  return ckanSearch({
    q: params.q ?? 'agro',
    organization: params.organization,
    rows: params.rows ?? 20,
  });
}
