'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Users,
  Percent,
  Activity,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  Clock,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

interface IndicatorValue {
  value: number | string;
  date?: string;
  last_updated?: string;
  [key: string]: any;
}

interface CategoryData {
  [seriesKey: string]: IndicatorValue;
}

interface FxData {
  [currency: string]: {
    rate?: number;
    value?: number;
    last_updated?: string;
  };
}

interface IndicatorsResponse {
  generated_at?: string;
  cache_ttl_secs?: number;
  source?: string;
  indicators?: {
    inflation?: CategoryData;
    labor?: CategoryData;
    tpm?: CategoryData;
    gdp?: CategoryData;
    fx?: FxData;
    [category: string]: any;
  };
  errors?: string[];
}

export default function UruguayIndicatorsPage() {
  const [data, setData] = useState<IndicatorsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showAllSeries, setShowAllSeries] = useState<boolean>(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  const fetchIndicators = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(buildApiUrl('/api/v1/uy/indicators'));
      if (!res.ok) {
        throw new Error(`Error HTTP: ${res.status}`);
      }
      const json: IndicatorsResponse = await res.json();
      setData(json);
      setLastRefreshed(new Date());
    } catch (err: any) {
      setError(err.message || 'No se pudieron cargar los indicadores económicos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIndicators();
  }, []);

  const formatNumber = (val: number | string | undefined, decimals: number = 2) => {
    if (val === undefined || val === null || val === '') return '—';
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (isNaN(num)) return String(val);
    return new Intl.NumberFormat('es-UY', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(num);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('es-UY', { year: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  const indicators = data?.indicators || {};
  const inflation = indicators.inflation || {};
  const labor = indicators.labor || {};
  const tpm = indicators.tpm || {};
  const gdp = indicators.gdp || {};
  const fx = indicators.fx || {};

  const ipc12m = inflation['annual_12m_total_country'];
  const desempleo = labor['unemployment_rate'];
  const ocupacion = labor['employment_rate'];
  const actividad = labor['activity_rate'];
  const tpmRate = tpm['rate'];
  const pibNominal = gdp['nominal'];

  const usd = fx['usd'] || fx['USD'];
  const eur = fx['eur'] || fx['EUR'];
  const brl = fx['brl'] || fx['BRL'];

  const hasErrors = data?.errors && data.errors.length > 0;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500 selection:text-zinc-950">
      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/50 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-sky-500 flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <BarChart3 className="w-5 h-5 text-zinc-950 font-bold" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-lg tracking-tight">
                  Indicadores económicos de Uruguay
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hidden sm:inline-block">
                  datosuruguay.com · CC-BY-4.0
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                {data?.generated_at
                  ? `Actualizado: ${new Date(data.generated_at).toLocaleString('es-UY')}`
                  : 'Actualización sujeta a la fuente de datos'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={fetchIndicators}
              disabled={loading}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium transition disabled:opacity-50 border border-zinc-700/50 shadow-sm"
              title="Actualizar datos"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`}
              />
              <span className="hidden md:inline">Actualizar</span>
            </button>
            <Link
              href="/factcheck"
              className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-medium border border-emerald-500/30 transition"
            >
              <span>FactCheck</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <section className="rounded-2xl border border-emerald-500/20 bg-zinc-900/80 p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">
            ByeBut en Uruguay
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-100">
            Planes locales e información pública
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">
            Los planes familiares publicados muestran precios en UYU y su checkout se procesa por
            Mercado Pago. Revisá precios, condiciones y medios disponibles antes de contratar. Para
            consultas sobre alcance y disponibilidad, escribinos.
          </p>
          <div className="mt-5 flex flex-wrap gap-4 text-sm">
            <Link href="/pricing" className="font-semibold text-emerald-400 hover:underline">
              Ver planes y condiciones
            </Link>
            <Link href="/contact" className="font-semibold text-emerald-400 hover:underline">
              Contactar
            </Link>
            <Link href="/privacy-center" className="font-semibold text-emerald-400 hover:underline">
              Centro de transparencia
            </Link>
          </div>
        </section>

        {/* Error Banners */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm">Error de conexión</h3>
              <p className="text-xs mt-0.5 text-rose-300/80">{error}</p>
            </div>
          </div>
        )}

        {hasErrors && data?.errors && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm">Avisos del servidor</h3>
              <ul className="text-xs mt-1 space-y-1 list-disc list-inside text-amber-300/80">
                {data.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Cotizaciones FX Section */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3 flex items-center space-x-2">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <span>Cotizaciones de Monedas (UYU)</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: 'Dólar (USD)', data: usd },
              { label: 'Euro (EUR)', data: eur },
              { label: 'Real (BRL)', data: brl },
            ].map((item, idx) => {
              const rateVal = item.data?.rate ?? item.data?.value;
              return (
                <div
                  key={idx}
                  className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative overflow-hidden group hover:border-zinc-700 transition"
                >
                  <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-bl-full pointer-events-none group-hover:bg-emerald-500/10 transition"></div>
                  <span className="text-xs font-medium text-zinc-400">{item.label}</span>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-3xl font-extrabold tracking-tight text-zinc-100">
                      ${formatNumber(rateVal, 4)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                    <span>Actualizado</span>
                    <span>{formatDate(item.data?.last_updated)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Key Indicators Grid */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3 flex items-center space-x-2">
            <Activity className="w-4 h-4 text-sky-400" />
            <span>Indicadores Principales</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* IPC 12m */}
            <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">IPC Interanual (12m)</span>
                <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold tracking-tight text-zinc-100">
                  {formatNumber(ipc12m?.value)}%
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                <span>Período: {formatDate(ipc12m?.date)}</span>
                <span>INE Uruguay</span>
              </div>
            </div>

            {/* TPM */}
            <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">
                  Tasa de Política Monetaria (TPM)
                </span>
                <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
                  <Percent className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold tracking-tight text-zinc-100">
                  {formatNumber(tpmRate?.value)}%
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                <span>Período: {formatDate(tpmRate?.date)}</span>
                <span>BCU</span>
              </div>
            </div>

            {/* Desempleo */}
            <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Tasa de Desempleo</span>
                <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold tracking-tight text-zinc-100">
                  {formatNumber(desempleo?.value)}%
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                <span>Período: {formatDate(desempleo?.date)}</span>
                <span>INE Uruguay</span>
              </div>
            </div>

            {/* Ocupación */}
            <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Tasa de Ocupación</span>
                <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold tracking-tight text-zinc-100">
                  {formatNumber(ocupacion?.value)}%
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                <span>Período: {formatDate(ocupacion?.date)}</span>
                <span>INE Uruguay</span>
              </div>
            </div>

            {/* Actividad */}
            <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Tasa de Actividad</span>
                <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
                  <Activity className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold tracking-tight text-zinc-100">
                  {formatNumber(actividad?.value)}%
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                <span>Período: {formatDate(actividad?.date)}</span>
                <span>INE Uruguay</span>
              </div>
            </div>

            {/* PIB Nominal */}
            <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800/80 shadow-lg relative">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">PIB Nominal</span>
                <span className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
                  <BarChart3 className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline space-x-2">
                <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-100 truncate">
                  {formatNumber(pibNominal?.value, 0)}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500 border-t border-zinc-800/60 pt-2">
                <span>Período: {formatDate(pibNominal?.date)}</span>
                <span>BCU</span>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible / Secondary Series Section */}
        <div className="pt-4">
          <button
            onClick={() => setShowAllSeries(!showAllSeries)}
            className="flex items-center justify-between w-full p-4 rounded-xl bg-zinc-900/50 hover:bg-zinc-900 border border-zinc-800/80 transition text-sm font-medium text-zinc-300"
          >
            <span className="flex items-center space-x-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <span>Ver todas las series e indicadores detallados</span>
            </span>
            <span className="text-xs text-emerald-400 font-semibold">
              {showAllSeries ? 'Ocultar' : 'Expandir'}
            </span>
          </button>

          {showAllSeries && (
            <div className="mt-4 p-6 rounded-2xl bg-zinc-900/40 border border-zinc-800 space-y-6 animate-fadeIn">
              {Object.entries(indicators).map(([categoryName, catObj]: [string, any]) => (
                <div key={categoryName} className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400 border-b border-zinc-800 pb-1">
                    Categoría: {categoryName}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {catObj &&
                      typeof catObj === 'object' &&
                      Object.entries(catObj).map(([seriesKey, seriesVal]: [string, any]) => (
                        <div
                          key={seriesKey}
                          className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800/60 text-xs"
                        >
                          <span className="font-mono text-zinc-400 block truncate">
                            {seriesKey}
                          </span>
                          <div className="mt-1 flex items-baseline justify-between">
                            <span className="text-base font-bold text-zinc-100">
                              {typeof seriesVal === 'object' &&
                              seriesVal !== null &&
                              'value' in seriesVal
                                ? formatNumber(seriesVal.value)
                                : JSON.stringify(seriesVal)}
                            </span>
                            <span className="text-[10px] text-zinc-500">
                              {typeof seriesVal === 'object' && seriesVal !== null
                                ? formatDate(seriesVal.date)
                                : ''}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800/80 bg-zinc-900/30 mt-16 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Datos públicos con fines informativos — fuente: datosuruguay.com</span>
          </div>
          <div className="flex items-center space-x-4">
            <Link href="/factcheck" className="hover:text-zinc-300 transition">
              FactCheck
            </Link>
            <Link href="/accuracy" className="hover:text-zinc-300 transition">
              Precisión del oráculo
            </Link>
            <span className="text-zinc-700">·</span>
            <span>© {new Date().getFullYear()} ByeBut</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
