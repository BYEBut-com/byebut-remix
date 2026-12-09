'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authenticatedFetch } from '@/lib/api';
import {
  CloudRain,
  Droplets,
  Landmark,
  MapPin,
  Package,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

// ─── Tipos (espejo de /api/v1/agro/uy/*) ─────────────────────────────────────

interface SoilCellSeries {
  metric: 'pad' | 'ibh' | 'anr';
  label: string;
  unit: string;
  cell: { lat: number; lng: number };
  distance_km: number;
  year: number;
  series: Array<{ period: string; value: number | null }>;
  source: string;
}

interface SoilWaterResponse {
  success: boolean;
  soil_water: SoilCellSeries[];
  nearest_inia_station: { station: { key: string; name: string }; distance_km: number };
}

interface StationSummary {
  station: { key: string; name: string; lat: number; lng: number; elevation_m: number };
  year: number;
  last_observation: {
    fecha: string;
    tmax: number | null;
    tmin: number | null;
    precip_mm: number | null;
  } | null;
  precip_7d_mm: number;
  precip_30d_mm: number;
  days_with_rain_30d: number;
  avg_tmax_30d: number | null;
  series_tail: Array<{
    fecha: string;
    tmax: number | null;
    tmin: number | null;
    precip_mm: number | null;
  }>;
  source: string;
}

interface InumetStationObs {
  wigos: string;
  lat: number;
  lng: number;
  elevation_m: number | null;
  report_time: string | null;
  vars: Record<string, { value: number | null; unit: string | null; description: string | null }>;
}

interface GrainPrice {
  name: string;
  price: number;
  unit: string;
  date: string | null;
  trend: 'up' | 'down' | 'flat';
  variation: number | null;
}

interface MarketUY {
  grains: { updated_at: string | null; grains: GrainPrice[]; source: string } | null;
  cattle: {
    categories: Record<
      string,
      Array<{
        category: string;
        name: string;
        price: number;
        currency: string;
        unit: string;
        description: string | null;
      }>
    >;
    source: string;
  } | null;
  land: {
    points: Array<{
      year: number;
      semester: string;
      monto_total_uyu: number | null;
      superficie_total_ha: number | null;
      operaciones: number | null;
      price_per_ha_uyu: number | null;
    }>;
    source: string;
    note: string;
  } | null;
}

interface DicoseSummary {
  ejercicio: number | null;
  by_department: Array<{
    dept_code: number;
    dept: string;
    unidades_ganaderas: number;
    superficie_ganadera_ha: number;
    tenedores: number;
  }>;
  totals: { unidades_ganaderas: number; superficie_ganadera_ha: number; tenedores: number };
  dataset: string;
  source: string;
}

interface DatasetItem {
  id: string;
  name: string;
  title: string;
  organization: string | null;
  modified: string | null;
  resources: Array<{ name: string | null; format: string; url: string }>;
}

interface HistoryPoint {
  source: string;
  metric: string;
  dims: Record<string, unknown>;
  value: number | null;
  unit: string | null;
  period_start: string | null;
  period_end: string | null;
  payload?: unknown;
  synced_at?: string;
}

interface HistorySeries {
  source: string;
  metric: string;
  dims: Record<string, unknown>;
  unit: string | null;
  count: number;
}

const SOURCE_LABELS: Record<string, string> = {
  granos_uy: 'Pizarra de granos',
  cattle_acg: 'Ganado en pie (ACG)',
  land_diea: 'Precio de la tierra (DIEA)',
  inia_station: 'Estaciones INIA',
  inia_gras: 'Balance hídrico INIA',
  dicose: 'DICOSE/SNIG',
  datosuruguay: 'datosUruguay',
  inumet: 'INUMET',
  wb: 'World Bank',
};

const METRIC_LABELS: Record<string, string> = {
  grain_price: 'Precio de granos',
  cattle_price: 'Precio de ganado',
  land_price_per_ha: 'Precio tierra $/ha',
  livestock_units: 'Unidades ganaderas',
  livestock_units_total: 'Unidades ganaderas (total)',
  precip_mm: 'Precipitación',
  tmax: 'Temperatura máx',
  tmin: 'Temperatura mín',
  temperature: 'Temperatura',
  humidity: 'Humedad relativa',
  wind_speed: 'Velocidad de viento',
  precip_hourly: 'Precipitación horaria',
  soil_pad: 'Agua disponible suelo (PAD)',
  soil_ibh: 'Bienestar hídrico (IBH)',
  soil_anr: 'Agua no retenida (ANR)',
  agro_gdp_pct: 'PIB agro (% del PBI)',
  agro_gdp_usd: 'PIB agro (US$)',
  cereal_yield: 'Rinde de cereales',
  gdp_nominal: 'PIB total',
  gdp_annual_12m: 'PIB — crecimiento 12m',
  exchange_rate_usd: 'Tipo de cambio USD',
};

interface FieldOption {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

type Tab = 'suelo' | 'mercado' | 'ganaderia' | 'datos' | 'historia';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'suelo', label: 'Suelo y clima INIA' },
  { key: 'mercado', label: 'Mercado UY' },
  { key: 'ganaderia', label: 'Ganadería DICOSE' },
  { key: 'datos', label: 'Datos abiertos' },
  { key: 'historia', label: 'Historia' },
];

const CHART_COLORS = [
  '#34d399',
  '#38bdf8',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb923c',
  '#4ade80',
  '#22d3ee',
  '#e879f9',
  '#facc15',
];

const fmtInt = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : Math.round(n).toLocaleString('es-UY');
const fmt1 = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('es-UY', { maximumFractionDigits: 1 });

async function getJson<T>(path: string): Promise<T> {
  const res = await authenticatedFetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

// ─── Componente ──────────────────────────────────────────────────────────────

export function AgroUruguayPanel({ fields }: { fields: FieldOption[] }) {
  const [tab, setTab] = useState<Tab>('suelo');
  const [fieldId, setFieldId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Suelo
  const [soil, setSoil] = useState<SoilWaterResponse | null>(null);
  const [stations, setStations] = useState<StationSummary[]>([]);
  const [inumet, setInumet] = useState<InumetStationObs[] | null>(null);
  // Mercado
  const [market, setMarket] = useState<MarketUY | null>(null);
  // Ganadería
  const [dicose, setDicose] = useState<DicoseSummary | null>(null);
  // Datos
  const [datasets, setDatasets] = useState<DatasetItem[] | null>(null);
  const [datasetQuery, setDatasetQuery] = useState('agro');
  // Historia
  const [histSeries, setHistSeries] = useState<HistorySeries[] | null>(null);
  const [histSource, setHistSource] = useState('wb');
  const [histMetric, setHistMetric] = useState('agro_gdp_pct');
  const [histPoints, setHistPoints] = useState<HistoryPoint[] | null>(null);
  const [histPivotKey, setHistPivotKey] = useState('grain');
  const [histLoading, setHistLoading] = useState(false);

  const geoFields = fields.filter((f) => f.lat !== null && f.lng !== null);
  const effectiveFieldId = fieldId || geoFields[0]?.id || '';

  const loadSuelo = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const qs = effectiveFieldId ? `field_id=${effectiveFieldId}` : 'lat=-33.0&lng=-56.0';
        const soilRes = await getJson<SoilWaterResponse>(`/api/v1/agro/uy/soil-water?${qs}`);
        if (signal?.aborted) return;
        setSoil(soilRes);

        const key = soilRes.nearest_inia_station?.station?.key;
        const stRes = await getJson<{ success: boolean; summary: StationSummary | null }>(
          `/api/v1/agro/uy/inia-stations/${key}/latest`
        );
        if (signal?.aborted) return;
        setStations(stRes.summary ? [stRes.summary] : []);

        const inumetRes = await getJson<{ success: boolean; stations: InumetStationObs[] }>(
          '/api/v1/agro/uy/inumet/latest'
        );
        if (signal?.aborted) return;
        setInumet(inumetRes.stations ?? []);
      } catch (e) {
        if (!signal?.aborted)
          setError(e instanceof Error ? e.message : 'Error cargando datos de suelo');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [effectiveFieldId]
  );

  const loadMercado = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getJson<{ success: boolean; market: MarketUY }>('/api/v1/agro/uy/market');
      setMarket(res.market);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando mercado');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadGanaderia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getJson<{ success: boolean; dicose: DicoseSummary }>(
        '/api/v1/agro/uy/livestock'
      );
      setDicose(res.dicose);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando DICOSE');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDatasets = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getJson<{ success: boolean; datasets: DatasetItem[] }>(
        `/api/v1/agro/uy/datasets?q=${encodeURIComponent(q)}&organization=mgap`
      );
      setDatasets(res.datasets);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error buscando datasets');
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── Historia ───
  const histMetrics = useMemo(() => {
    if (!histSeries) return [] as string[];
    return [...new Set(histSeries.filter((s) => s.source === histSource).map((s) => s.metric))];
  }, [histSeries, histSource]);

  const histPivotKeys = useMemo(() => {
    if (!histSeries) return [] as string[];
    const keys = new Set<string>();
    for (const s of histSeries) {
      if (s.source === histSource && s.metric === histMetric) {
        Object.keys(s.dims).forEach((k) => keys.add(k));
      }
    }
    return [...keys];
  }, [histSeries, histSource, histMetric]);

  const loadHistoria = useCallback(async () => {
    setHistLoading(true);
    try {
      if (!histSeries) {
        const res = await getJson<{ success: boolean; series: HistorySeries[] }>(
          '/api/v1/agro/uy/history/series'
        );
        setHistSeries(res.series ?? []);
      }
      const res = await getJson<{ success: boolean; points: HistoryPoint[] }>(
        `/api/v1/agro/uy/history?source=${histSource}&metric=${histMetric}&limit=5000`
      );
      setHistPoints(res.points ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando historia');
    } finally {
      setHistLoading(false);
    }
  }, [histSeries, histSource, histMetric]);

  // Datos pivotados para recharts: [{period, serie1: v, serie2: v...}]
  const histChartData = useMemo(() => {
    if (!histPoints)
      return { rows: [] as Array<Record<string, number | string | null>>, series: [] as string[] };
    const key = histPivotKeys.includes(histPivotKey) ? histPivotKey : (histPivotKeys[0] ?? 'name');
    const byPeriod = new Map<string, Record<string, number | string | null>>();
    const names = new Set<string>();
    for (const p of histPoints) {
      if (!p.period_start || p.value === null || p.value === undefined) continue;
      const name = String(
        p.dims?.[key] ?? p.dims?.name ?? p.dims?.grain ?? p.dims?.station ?? p.metric
      );
      names.add(name);
      const row = byPeriod.get(p.period_start) ?? { period: p.period_start };
      row[name] = p.value;
      byPeriod.set(p.period_start, row);
    }
    const rows = [...byPeriod.values()].sort((a, b) =>
      String(a.period).localeCompare(String(b.period))
    );
    return { rows: rows as Array<Record<string, number | string | null>>, series: [...names] };
  }, [histPoints, histPivotKey, histPivotKeys]);

  useEffect(() => {
    const ac = new AbortController();
    if (tab === 'suelo') void loadSuelo(ac.signal);
    else if (tab === 'mercado') void loadMercado();
    else if (tab === 'ganaderia') void loadGanaderia();
    else if (tab === 'datos' && datasets === null) void loadDatasets(datasetQuery);
    else if (tab === 'historia') void loadHistoria();
    return () => ac.abort();
  }, [tab, effectiveFieldId, histSource, histMetric]);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-white">Open Data Uruguay</h2>
          <p className="text-xs text-slate-400">
            INIA · INUMET · MGAP/DICOSE · precios de granos y tierra — fuentes oficiales
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === t.key
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {geoFields.length > 0 && tab === 'suelo' && (
        <div className="mb-4 flex items-center gap-2 text-xs text-slate-400">
          <MapPin className="h-3.5 w-3.5" />
          <label htmlFor="uy-field">Campo de referencia:</label>
          <select
            id="uy-field"
            value={effectiveFieldId}
            onChange={(e) => setFieldId(e.target.value)}
            className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-white"
          >
            {geoFields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading && (
        <p className="py-6 text-center text-sm text-slate-400">Cargando datos abiertos…</p>
      )}
      {error && <p className="py-4 text-center text-sm text-red-400">{error}</p>}

      {/* ─── TAB: SUELO Y CLIMA INIA ─── */}
      {!loading && !error && tab === 'suelo' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Balance hídrico grilla INIA */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">
                Balance hídrico de suelos (INIA-GRAS)
              </h3>
            </div>
            {soil && soil.soil_water.length > 0 ? (
              <div className="space-y-4">
                {soil.soil_water.map((s) => (
                  <div key={s.metric}>
                    <div className="mb-1 flex items-baseline justify-between text-xs">
                      <span className="text-slate-300">
                        {s.label} <span className="text-slate-500">({s.unit})</span>
                      </span>
                      <span className="text-slate-500">
                        celda {s.cell.lat.toFixed(2)},{s.cell.lng.toFixed(2)} · {s.distance_km} km
                      </span>
                    </div>
                    <div className="flex items-end gap-1">
                      {s.series.map((p, i) => {
                        const max = Math.max(...s.series.map((x) => x.value ?? 0), 1);
                        const h = Math.max(8, Math.round(((p.value ?? 0) / max) * 48));
                        return (
                          <div key={i} className="group relative flex flex-1 flex-col items-center">
                            <div
                              className="w-full rounded-t bg-sky-500/80"
                              style={{ height: h }}
                              title={`${p.period}: ${fmt1(p.value)} ${s.unit}`}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                      <span>{s.series[0]?.period}</span>
                      <span>{s.series[s.series.length - 1]?.period}</span>
                    </div>
                  </div>
                ))}
                <p className="text-[10px] text-slate-500">
                  Grilla 30×30 km · fuente: {soil.soil_water[0]?.source} ·{' '}
                  {soil.soil_water[0]?.year}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Sin datos de balance hídrico para esta zona.</p>
            )}
          </div>

          {/* Estación INIA más cercana */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <CloudRain className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Estación agro-meteorológica INIA</h3>
            </div>
            {stations.length > 0 && stations[0] ? (
              <StationCard s={stations[0]} nearestKm={soil?.nearest_inia_station?.distance_km} />
            ) : (
              <p className="text-xs text-slate-500">Estación no disponible.</p>
            )}

            {/* INUMET horaria */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <h4 className="mb-2 text-xs font-semibold text-slate-300">
                INUMET — red horaria nacional
              </h4>
              {inumet && inumet.length > 0 ? (
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-950 text-slate-500">
                      <tr>
                        <th className="py-1 pr-2">Estación</th>
                        <th className="py-1 pr-2">Temp</th>
                        <th className="py-1 pr-2">Humedad</th>
                        <th className="py-1 pr-2">Viento</th>
                        <th className="py-1">Reporte</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inumet.slice(0, 15).map((o) => (
                        <tr key={o.wigos} className="border-t border-slate-800/60 text-slate-300">
                          <td className="py-1 pr-2 font-mono text-[10px]">{o.wigos}</td>
                          <td className="py-1 pr-2">
                            {o.vars.air_temperature?.value != null
                              ? `${fmt1(o.vars.air_temperature.value)}°C`
                              : '—'}
                          </td>
                          <td className="py-1 pr-2">
                            {o.vars.relative_humidity?.value != null
                              ? `${Math.round(o.vars.relative_humidity.value)}%`
                              : '—'}
                          </td>
                          <td className="py-1 pr-2">
                            {o.vars.wind_speed?.value != null
                              ? `${fmt1(o.vars.wind_speed.value)} km/h`
                              : '—'}
                          </td>
                          <td className="py-1 text-slate-500">
                            {o.report_time
                              ? new Date(o.report_time).toLocaleString('es-UY', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  day: '2-digit',
                                  month: '2-digit',
                                })
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Sin observaciones recientes de INUMET.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: MERCADO UY ─── */}
      {!loading && !error && tab === 'mercado' && market && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Pizarra de granos */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Pizarra de granos</h3>
              {market.grains?.updated_at && (
                <span className="text-[10px] text-slate-500">{market.grains.updated_at}</span>
              )}
            </div>
            {market.grains && market.grains.grains.length > 0 ? (
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="py-1">Grano</th>
                    <th className="py-1">Precio USD/t</th>
                    <th className="py-1">Var.</th>
                    <th className="py-1">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {market.grains.grains.map((g) => (
                    <tr key={g.name} className="border-t border-slate-800/60 text-slate-200">
                      <td className="py-1.5 font-medium">{g.name}</td>
                      <td className="py-1.5">{g.price.toLocaleString('es-UY')}</td>
                      <td className="py-1.5">
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs ${
                            g.trend === 'up'
                              ? 'text-emerald-400'
                              : g.trend === 'down'
                                ? 'text-red-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {g.trend === 'up' ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : g.trend === 'down' ? (
                            <TrendingDown className="h-3 w-3" />
                          ) : null}
                          {g.variation !== null
                            ? `${g.variation > 0 ? '+' : ''}${g.variation}`
                            : '—'}
                        </span>
                      </td>
                      <td className="py-1.5 text-xs text-slate-500">{g.date ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-xs text-slate-500">Pizarra no disponible.</p>
            )}
          </div>

          {/* Ganado + tierra */}
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
              <h3 className="mb-2 text-sm font-semibold text-white">Ganado en pie</h3>
              {market.cattle ? (
                <div className="space-y-2">
                  {Object.entries(market.cattle.categories).map(([cat, items]) => (
                    <div key={cat}>
                      <p className="text-[10px] font-semibold uppercase text-slate-500">{cat}</p>
                      {items.slice(0, 4).map((p) => (
                        <div key={p.name} className="flex justify-between text-xs text-slate-300">
                          <span>{p.name}</span>
                          <span className="font-mono">
                            {p.price.toLocaleString('es-UY')} {p.currency}/
                            {p.unit.replace('USD/', '')}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <p className="text-[10px] text-slate-500">Fuente: {market.cattle.source}</p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Precios de ganado no disponibles.</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
              <div className="mb-2 flex items-center gap-1.5">
                <Landmark className="h-3.5 w-3.5 text-amber-400" />
                <h3 className="text-sm font-semibold text-white">Precio de la tierra</h3>
              </div>
              {market.land && market.land.points.length > 0 ? (
                <>
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500">
                      <tr>
                        <th className="py-1">Año</th>
                        <th className="py-1">$/ha</th>
                        <th className="py-1">Operaciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {market.land.points.slice(-5).map((p) => (
                        <tr
                          key={`${p.year}-${p.semester}`}
                          className="border-t border-slate-800/60 text-slate-300"
                        >
                          <td className="py-1">
                            {p.year} {p.semester}
                          </td>
                          <td className="py-1 font-mono">
                            {p.price_per_ha_uyu ? fmtInt(p.price_per_ha_uyu) : '—'}
                          </td>
                          <td className="py-1">{fmtInt(p.operaciones)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-2 text-[10px] text-slate-500">{market.land.note}</p>
                </>
              ) : (
                <p className="text-xs text-slate-500">Serie de precio de tierra no disponible.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: GANADERÍA DICOSE ─── */}
      {!loading && !error && tab === 'ganaderia' && dicose && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <Kpi label="Ejercicio" value={dicose.ejercicio ? String(dicose.ejercicio) : '—'} />
            <Kpi label="Unidades ganaderas" value={fmtInt(dicose.totals.unidades_ganaderas)} />
            <Kpi
              label="Superficie ganadera (ha)"
              value={fmtInt(dicose.totals.superficie_ganadera_ha)}
            />
            <Kpi label="Tenedores" value={fmtInt(dicose.totals.tenedores)} />
          </div>
          <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-950 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Departamento</th>
                  <th className="px-3 py-2 text-right">Unid. ganaderas</th>
                  <th className="px-3 py-2 text-right">Sup. ganadera (ha)</th>
                  <th className="px-3 py-2 text-right">Tenedores</th>
                </tr>
              </thead>
              <tbody>
                {dicose.by_department.map((d) => (
                  <tr key={d.dept_code} className="border-t border-slate-800/60 text-slate-300">
                    <td className="px-3 py-1.5">{d.dept}</td>
                    <td className="px-3 py-1.5 text-right font-mono">
                      {fmtInt(d.unidades_ganaderas)}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono">
                      {fmtInt(d.superficie_ganadera_ha)}
                    </td>
                    <td className="px-3 py-1.5 text-right">{fmtInt(d.tenedores)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-slate-500">
            Fuente: {dicose.source} · dataset {dicose.dataset} · declaración jurada anual SNIG
          </p>
        </div>
      )}

      {/* ─── TAB: DATOS ABIERTOS CKAN ─── */}
      {!loading && !error && tab === 'datos' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              value={datasetQuery}
              onChange={(e) => setDatasetQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadDatasets(datasetQuery)}
              placeholder="Buscar datasets (ej: suelo, ganado, clima)"
              className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder:text-slate-500"
            />
            <button
              onClick={() => void loadDatasets(datasetQuery)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
            >
              Buscar
            </button>
          </div>
          {datasets && datasets.length > 0 ? (
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {datasets.map((d) => (
                <details
                  key={d.id}
                  className="rounded-lg border border-slate-800 bg-slate-950/50 p-3"
                >
                  <summary className="flex cursor-pointer items-center justify-between text-sm">
                    <span className="font-medium text-white">{d.title}</span>
                    <span className="text-xs text-slate-500">
                      {d.organization ?? '—'} ·{' '}
                      {d.modified ? new Date(d.modified).toLocaleDateString('es-UY') : ''}
                    </span>
                  </summary>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {d.resources.slice(0, 8).map((r, i) => (
                      <a
                        key={i}
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[10px] text-sky-300 hover:bg-slate-700"
                      >
                        <Package className="h-3 w-3" />
                        {r.name ?? r.format} · {r.format}
                      </a>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <p className="py-4 text-center text-sm text-slate-500">
              Sin datasets para esa búsqueda.
            </p>
          )}
          <p className="text-[10px] text-slate-500">
            Catálogo: catalogodatos.gub.uy (CKAN) — búsqueda scoped a MGAP; cambiá la query para
            INIA/INUMET.
          </p>
        </div>
      )}

      {/* ─── TAB: HISTORIA ─── */}
      {!loading && !error && tab === 'historia' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={histSource}
              onChange={(e) => {
                setHistSource(e.target.value);
                const first = histSeries?.find((s) => s.source === e.target.value);
                if (first) {
                  setHistMetric(first.metric);
                  const dk = Object.keys(first.dims)[0];
                  if (dk) setHistPivotKey(dk);
                }
              }}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
            >
              {[...new Set((histSeries ?? []).map((s) => s.source))].map((src) => (
                <option key={src} value={src}>
                  {SOURCE_LABELS[src] ?? src}
                </option>
              ))}
            </select>
            <select
              value={histMetric}
              onChange={(e) => setHistMetric(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
            >
              {histMetrics.map((m) => (
                <option key={m} value={m}>
                  {METRIC_LABELS[m] ?? m}
                </option>
              ))}
            </select>
            {histPivotKeys.length > 1 && (
              <select
                value={histPivotKey}
                onChange={(e) => setHistPivotKey(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-sm text-white"
                title="Agrupar serie por"
              >
                {histPivotKeys.map((k) => (
                  <option key={k} value={k}>
                    por {k}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => void loadHistoria()}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
            >
              Actualizar
            </button>
            {histLoading && <span className="text-xs text-slate-500">cargando…</span>}
          </div>

          {histChartData.rows.length > 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
              <ResponsiveContainer width="100%" height={320}>
                <LineChart
                  data={histChartData.rows}
                  margin={{ top: 8, right: 16, bottom: 8, left: 0 }}
                >
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="period"
                    tick={{ fill: '#64748b', fontSize: 10 }}
                    tickFormatter={(v: string) => v.slice(0, 7)}
                    minTickGap={40}
                  />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={55} />
                  <Tooltip
                    contentStyle={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      fontSize: 12,
                    }}
                    labelFormatter={(v) => String(v)}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {histChartData.series.slice(0, 12).map((name, i) => (
                    <Line
                      key={name}
                      type="monotone"
                      dataKey={name}
                      stroke={CHART_COLORS[i % CHART_COLORS.length]}
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
              <p className="mt-2 text-[10px] text-slate-500">
                {histChartData.rows.length} puntos · {histChartData.series.length} series
                {histChartData.series.length > 12 ? ' (se muestran 12)' : ''} · fuente:{' '}
                {SOURCE_LABELS[histSource] ?? histSource}
              </p>
            </div>
          ) : (
            !histLoading && (
              <p className="py-6 text-center text-sm text-slate-500">
                Sin datos históricos para esta serie todavía — se acumulan con cada sync.
              </p>
            )
          )}
        </div>
      )}
    </section>
  );
}

function StationCard({ s, nearestKm }: { s: StationSummary; nearestKm?: number }) {
  const last = s.last_observation;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-sm font-medium text-white">{s.station.name}</p>
        {nearestKm !== undefined && (
          <span className="text-[10px] text-slate-500">a {nearestKm} km del campo</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-slate-800/60 p-2">
          <p className="text-[10px] text-slate-500">Lluvia 7d</p>
          <p className="text-sm font-semibold text-sky-300">{fmt1(s.precip_7d_mm)} mm</p>
        </div>
        <div className="rounded-md bg-slate-800/60 p-2">
          <p className="text-[10px] text-slate-500">Lluvia 30d</p>
          <p className="text-sm font-semibold text-sky-300">{fmt1(s.precip_30d_mm)} mm</p>
        </div>
        <div className="rounded-md bg-slate-800/60 p-2">
          <p className="text-[10px] text-slate-500">Días con lluvia (30d)</p>
          <p className="text-sm font-semibold text-white">{s.days_with_rain_30d}</p>
        </div>
      </div>
      {last && (
        <p className="mt-2 text-[11px] text-slate-400">
          Última obs {last.fecha}: {last.tmax != null ? `máx ${fmt1(last.tmax)}°C` : '—'}
          {last.tmin != null ? ` · mín ${fmt1(last.tmin)}°C` : ''}
          {last.precip_mm != null ? ` · ${fmt1(last.precip_mm)} mm` : ''}
        </p>
      )}
      {s.series_tail.length > 0 && (
        <div className="mt-2 flex items-end gap-0.5">
          {s.series_tail.slice(-14).map((d, i) => {
            const p = d.precip_mm ?? 0;
            const h = Math.min(28, Math.round(p * 2.8));
            return (
              <div
                key={i}
                className="flex-1 rounded-t bg-sky-500/70"
                style={{ height: Math.max(3, h) }}
                title={`${d.fecha}: ${fmt1(p)} mm`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/50 px-4 py-2">
      <p className="text-[10px] uppercase text-slate-500">{label}</p>
      <p className="text-lg font-semibold text-white">{value}</p>
    </div>
  );
}
