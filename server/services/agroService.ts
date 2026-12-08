/**
 * Agro Service — lógica de dominio del Agro Hub.
 *
 * Fuentes externas sin API key:
 * - World Bank Open Data: PIB agro (% del PBI), tierra arable, rinde de cereales.
 * - Open-Meteo: clima actual + pronóstico para coordenadas de campo.
 *
 * Datos internos (Supabase): agro_fields, agro_sensor_readings,
 * agro_trace_events, agro_items — consultados desde las rutas.
 */

import axios from 'axios';
import { logger } from './logger.js';

// ─── Cache en memoria con TTL ────────────────────────────────────────────────

const cache = new Map<string, { value: unknown; expiresAt: number }>();
const TTL_MACRO_MS = 6 * 60 * 60 * 1000; // indicadores WB: cambian anualmente
const TTL_WEATHER_MS = 10 * 60 * 1000; // clima: 10 minutos

async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T | null> {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;
  try {
    const value = await fetcher();
    cache.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  } catch (error) {
    logger.warn('[AgroService] fetch failed', {
      key,
      error: error instanceof Error ? error.message : String(error),
    });
    return hit ? (hit.value as T) : null;
  }
}

// ─── Normalización de país → ISO3 (World Bank) ───────────────────────────────

const ISO2_TO_ISO3: Record<string, string> = {
  UY: 'URY', AR: 'ARG', BR: 'BRA', CL: 'CHL', CO: 'COL', MX: 'MEX',
  ES: 'ESP', US: 'USA', PY: 'PRY', BO: 'BOL', PE: 'PER', EC: 'ECU',
  VE: 'VEN', GT: 'GTM', CR: 'CRI', PA: 'PAN', DO: 'DOM', CU: 'CUB',
  HN: 'HND', NI: 'NIC', SV: 'SLV', FR: 'FRA', DE: 'DEU', IT: 'ITA',
  PT: 'PRT', GB: 'GBR', CN: 'CHN', IN: 'IND', AU: 'AUS', NZ: 'NZL',
  ZA: 'ZAF', MA: 'MAR', EG: 'EGY', TR: 'TUR', JP: 'JPN', KR: 'KOR',
};

const COUNTRY_NAMES_TO_ISO3: Record<string, string> = {
  uruguay: 'URY', argentina: 'ARG', brasil: 'BRA', brazil: 'BRA',
  chile: 'CHL', colombia: 'COL', mexico: 'MEX', méxico: 'MEX',
  españa: 'ESP', spain: 'ESP', 'united states': 'USA', eeuu: 'USA',
  paraguay: 'PRY', bolivia: 'BOL', peru: 'PER', perú: 'PER',
  ecuador: 'ECU', venezuela: 'VEN', 'costa rica': 'CRI',
};

/** Normaliza un país (ISO2, ISO3 o nombre) al código ISO3 que usa World Bank. */
export function toIso3(country: string | null | undefined): string {
  if (!country) return 'URY'; // default del producto (Mercado regional)
  const cleaned = country.trim();
  if (!cleaned) return 'URY';
  const upper = cleaned.toUpperCase();
  if (ISO2_TO_ISO3[upper]) return ISO2_TO_ISO3[upper];
  if (/^[A-Z]{3}$/.test(upper)) return upper;
  return COUNTRY_NAMES_TO_ISO3[cleaned.toLowerCase()] ?? 'URY';
}

// ─── World Bank: indicadores macro agro ──────────────────────────────────────

export interface AgroMacroIndicator {
  code: string;
  name: string;
  value: number | null;
  unit: string;
  year: number | null;
  source: 'worldbank';
}

const WB_INDICATORS: Array<{ code: string; name: string; unit: string }> = [
  { code: 'NV.AGR.TOTL.ZS', name: 'Agro: valor agregado (% del PBI)', unit: '%' },
  { code: 'AG.LND.AGRI.ZS', name: 'Tierra arable (% del total)', unit: '%' },
  { code: 'AG.YLD.CREL.KG', name: 'Rinde de cereales (kg/ha)', unit: 'kg/ha' },
];

interface WbIndicatorRow {
  indicator?: { id?: string; value?: string };
  country?: { id?: string; value?: string };
  date?: string;
  value?: number | null;
}

async function fetchWbIndicator(iso3: string, code: string): Promise<AgroMacroIndicator | null> {
  const baseUrl = 'https://api.worldbank.org';
  const response = await axios.get(`${baseUrl}/v2/country/${iso3}/indicator/${code}`, {
    params: { format: 'json', per_page: 5, date: '2019:2025' },
    timeout: 20000,
    headers: { 'User-Agent': 'ByeBut-AgroService/1.0' },
  });
  const payload = response.data as [unknown, WbIndicatorRow[]?] | WbIndicatorRow[];
  const rows = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
  const latest = rows
    .filter((row) => row.value !== null && row.value !== undefined)
    .sort((a, b) => Number(b.date) - Number(a.date))[0];
  const meta = WB_INDICATORS.find((i) => i.code === code);
  return {
    code,
    name: latest?.indicator?.value ?? meta?.name ?? code,
    value: latest?.value ?? null,
    unit: meta?.unit ?? '',
    year: latest?.date ? Number(latest.date) : null,
    source: 'worldbank',
  };
}

/** Indicadores macro del sector agro para un país (cache 6h). */
export async function getAgroMacroIndicators(country: string | null | undefined): Promise<AgroMacroIndicator[]> {
  const iso3 = toIso3(country);
  const result = await cached<AgroMacroIndicator[]>(`agro:wb:${iso3}`, TTL_MACRO_MS, async () => {
    const results = await Promise.all(
      WB_INDICATORS.map((ind) => fetchWbIndicator(iso3, ind.code).catch(() => null))
    );
    return results.filter((r): r is AgroMacroIndicator => r !== null);
  });
  return result ?? [];
}

// ─── Open-Meteo: clima para coordenadas de campo ─────────────────────────────

export interface AgroWeather {
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    temperature_2m: number | null;
    relative_humidity_2m: number | null;
    precipitation: number | null;
    wind_speed_10m: number | null;
    weather_code: number | null;
    time: string | null;
  } | null;
  daily: {
    time: string[];
    precipitation_sum: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
  } | null;
  source: 'open-meteo';
  fetched_at: string;
}

export async function getFieldWeather(
  lat: number,
  lng: number
): Promise<AgroWeather | null> {
  return cached(`agro:wx:${lat.toFixed(3)}:${lng.toFixed(3)}`, TTL_WEATHER_MS, async () => {
    const response = await axios.get('https://api.open-meteo.com/v1/forecast', {
      params: {
        latitude: lat,
        longitude: lng,
        current:
          'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code',
        daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min',
        timezone: 'auto',
        forecast_days: 7,
      },
      timeout: 15000,
    });
    const data = response.data as Record<string, unknown>;
    return {
      latitude: lat,
      longitude: lng,
      timezone: String(data.timezone ?? 'UTC'),
      current: (data.current as AgroWeather['current']) ?? null,
      daily: (data.daily as AgroWeather['daily']) ?? null,
      source: 'open-meteo',
      fetched_at: new Date().toISOString(),
    } satisfies AgroWeather;
  });
}
