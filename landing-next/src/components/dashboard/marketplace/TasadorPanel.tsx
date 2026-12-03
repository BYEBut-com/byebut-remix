'use client';

import { useCallback, useEffect, useState } from 'react';
import { Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

interface PriceStats {
  count: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
}

interface Comparable {
  title: string;
  price: number;
  currency: string;
  url: string;
  condition?: string | null;
  observed_at: string;
}

interface TasacionResponse {
  tasacion_id: string;
  query: string;
  country: string;
  currency: string;
  created_at: string;
  status: 'ok' | 'no_comparables';
  stats: PriceStats | null;
  comparables: Comparable[];
  certificate: { algo: string; hash: string; verify?: string };
}

interface SeriesItem {
  dataset_key: string;
  source: string;
  country: string;
  currency?: string | null;
  unit?: string | null;
  period_date?: string | null;
  observed_at: string;
  provenance: string;
  fields: Record<string, unknown>;
}

function fmtUYU(n: number): string {
  return `$${Math.round(n).toLocaleString('es-UY')} UYU`;
}

/**
 * Tasador — comparables de mercado Uruguay (ML UY) + índices oficiales.
 * Consume /api/v1/market-data/* (proxy Express → :8087). Los resultados
 * devueltos son observaciones reales persistidas; el certificado es un
 * hash sha256 del bundle, no una tasación oficial.
 */
export function TasadorPanel() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TasacionResponse | null>(null);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  const loadSeries = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/market-data/series');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { series?: SeriesItem[] };
      setSeries(data.series ?? []);
      setSeriesError(null);
    } catch {
      setSeriesError('No se pudieron cargar los índices oficiales.');
    }
  }, []);

  useEffect(() => {
    void loadSeries();
  }, [loadSeries]);

  const handleTasar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/market-data/tasacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), max_comparables: 10 }),
      });
      const data = (await res.json().catch(() => ({}))) as TasacionResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? `No se pudo tasar (HTTP ${res.status}).`);
      }
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al tasar.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const officialSeries = series.filter((s) => s.source === 'uy_indices');

  return (
    <div className="space-y-6">
      {/* ── Tasador ─────────────────────────────────────────── */}
      <div className={`p-5 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} border border-cyan-900/40`}>
        <div className="flex items-center gap-2 mb-1">
          <Search className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-bold text-white">Tasador de mercado — Uruguay</h3>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          Comparables observados en MercadoLibre Uruguay (UYU). Solo se usan publicaciones del
          mismo país y moneda — nunca se mezclan mercados.
        </p>

        <form onSubmit={handleTasar} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ej: pedestal lavatorio, bicicleta, iphone 13..."
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
          >
            {loading ? 'Tasando…' : 'Tasar'}
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-800/50 bg-red-950/30 p-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {result && (
          <div className="mt-5 space-y-4">
            {result.status === 'no_comparables' ? (
              <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">
                Todavía no hay comparables observados para «{result.query}». El índice se construye
                con cada búsqueda y con las fuentes configuradas — volvé a intentar más adelante.
              </p>
            ) : result.stats ? (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                    <p className="text-[10px] uppercase font-mono text-slate-500">Mediana</p>
                    <p className="text-lg font-bold text-emerald-400">
                      {fmtUYU(result.stats.median)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                    <p className="text-[10px] uppercase font-mono text-slate-500">Rango Q1–Q3</p>
                    <p className="text-lg font-bold text-white">
                      {fmtUYU(result.stats.q1)} – {fmtUYU(result.stats.q3)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                    <p className="text-[10px] uppercase font-mono text-slate-500">Min / Max</p>
                    <p className="text-sm font-semibold text-slate-300">
                      {fmtUYU(result.stats.min)} / {fmtUYU(result.stats.max)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                    <p className="text-[10px] uppercase font-mono text-slate-500">Comparables</p>
                    <p className="text-lg font-bold text-white">{result.stats.count}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-900/80 text-slate-400 text-left">
                        <th className="px-3 py-2 font-mono uppercase">Publicación</th>
                        <th className="px-3 py-2 font-mono uppercase">Precio</th>
                        <th className="px-3 py-2 font-mono uppercase">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.comparables.map((c, i) => (
                        <tr key={i} className="border-t border-slate-800/60">
                          <td className="px-3 py-2 text-slate-300 max-w-[280px] truncate">
                            {c.url ? (
                              <a
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:text-cyan-400"
                              >
                                {c.title}
                              </a>
                            ) : (
                              c.title
                            )}
                          </td>
                          <td className="px-3 py-2 font-semibold text-white">
                            {fmtUYU(c.price)}
                          </td>
                          <td className="px-3 py-2 text-slate-400 capitalize">
                            {c.condition ?? '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-emerald-900/40 bg-emerald-950/20 p-3">
                  <ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" />
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Certificado de observación{' '}
                    <span className="font-mono text-slate-300">
                      {result.certificate.hash.slice(0, 16)}…
                    </span>{' '}
                    · id{' '}
                    <span className="font-mono text-slate-300">{result.tasacion_id}</span>. Es un
                    hash de integridad del resultado — no es una tasación oficial ni un avalúo
                    profesional.
                  </p>
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>

      {/* ── Índices oficiales UY ────────────────────────────── */}
      <div className={`p-5 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} border border-slate-800`}>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Índices oficiales — Uruguay</h3>
          </div>
          <button
            onClick={() => void loadSeries()}
            className="text-[11px] text-cyan-400 hover:underline"
          >
            Actualizar
          </button>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          Series públicas agregadas (BCU, INE, ANCAP, MTOP, UTE, BPS) — fuente:{' '}
          <span className="font-mono">datosuruguay.com/api</span>, uso con atribución.
        </p>

        {seriesError && (
          <p className="text-xs text-slate-500">{seriesError}</p>
        )}
        {!seriesError && officialSeries.length === 0 && (
          <p className="text-xs text-slate-500">Cargando índices…</p>
        )}
        {officialSeries.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {officialSeries.slice(0, 18).map((s) => {
              const value =
                typeof s.fields.value === 'number' ? (s.fields.value as number) : null;
              const label = s.dataset_key.replace('uy_indices:', '').replace(/:[^:]+$/, '');
              return (
                <div
                  key={s.dataset_key}
                  className="rounded-xl bg-slate-900/60 border border-slate-800/80 p-3"
                >
                  <p className="text-[10px] uppercase font-mono text-slate-500 truncate" title={s.dataset_key}>
                    {label}
                  </p>
                  <p className="text-base font-bold text-white">
                    {value === null ? '—' : value.toLocaleString('es-UY')}
                    {s.unit ? (
                      <span className="text-[10px] text-slate-500 font-normal"> {s.unit}</span>
                    ) : null}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {s.period_date ?? s.observed_at.slice(0, 10)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
