'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Gauge, RefreshCw, ShieldCheck, TrendingDown, AlertTriangle, Info } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

interface CurveBucket {
  mean_predicted: number | null;
  mean_observed: number | null;
  count: number;
}

interface DomainSummary {
  domain: string;
  samples: number;
  avg_accuracy?: number | null;
  brier_score?: number | null;
  last_updated?: string | null;
}

interface AccuracyPayload {
  engine: string;
  generated_at: string;
  domain: string;
  has_data: boolean;
  samples: number;
  brier_score: number | null;
  ece: number | null;
  calibration_curve: CurveBucket[];
  isotonic: { available: boolean; samples?: number; fit_brier?: number | null } | null;
  drift: {
    window?: number;
    threshold?: number;
    recent_vs_historical?: number | null;
    is_drifting?: boolean;
  } | null;
  product_domains?: DomainSummary[];
  top_domains?: DomainSummary[];
  domains_tracked?: number;
  methodology?: string;
  disclaimer?: string;
  source?: string | null;
}

function fmt(v: number | null | undefined, digits = 4): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(digits) : '—';
}

function eceLabel(ece: number | null): { text: string; cls: string } {
  if (ece === null) return { text: 'sin datos', cls: 'text-zinc-400' };
  if (ece < 0.05) return { text: 'excelente', cls: 'text-emerald-400' };
  if (ece < 0.1) return { text: 'aceptable', cls: 'text-sky-400' };
  if (ece < 0.2) return { text: 'moderado', cls: 'text-amber-400' };
  return { text: 'alto', cls: 'text-red-400' };
}

export default function AccuracyPage() {
  const [data, setData] = useState<AccuracyPayload | null>(null);
  const [domain, setDomain] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (d?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = d ? `?domain=${encodeURIComponent(d)}` : '';
      const res = await fetch(buildApiUrl(`/api/v1/predictions/accuracy${qs}`), {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const curve = data?.calibration_curve ?? [];
  const maxCount = Math.max(1, ...curve.map((b) => b.count || 0));
  const ece = eceLabel(data?.ece ?? null);
  const driftValue = data?.drift?.recent_vs_historical;

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <div className="mb-8 text-center">
        <Gauge className="mx-auto mb-3 text-sky-400" size={40} />
        <h1 className="text-3xl font-bold text-white">Accuracy pública del oráculo</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Métricas de calibración computadas sobre outcomes reales registrados en el sistema.
          Verificables sin cuenta — esta página lee el endpoint público en vivo.
        </p>
      </div>

      {(data?.product_domains?.length ?? 0) > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDomain('');
              void load();
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              domain === ''
                ? 'bg-sky-700 text-white'
                : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            global
          </button>
          {data!.product_domains!.slice(0, 12).map((d) => (
            <button
              key={d.domain}
              type="button"
              onClick={() => {
                setDomain(d.domain);
                void load(d.domain);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                domain === d.domain
                  ? 'bg-sky-700 text-white'
                  : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {d.domain}
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
          <RefreshCw size={16} className="animate-spin" /> Cargando métricas…
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {data && !loading && (
        <>
          {!data.has_data && (
            <div className="mb-6 flex items-center gap-2 rounded-lg border border-amber-900/60 bg-amber-950/40 px-4 py-3 text-sm text-amber-300">
              <AlertTriangle size={16} /> Sin outcomes registrados todavía para este scope —
              honestamente vacío, no estimado.
            </div>
          )}

          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="text-xs text-zinc-500">Muestras (outcomes)</div>
              <div className="mt-1 text-2xl font-bold text-white">{data.samples}</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="text-xs text-zinc-500">Brier score (menor mejor)</div>
              <div className="mt-1 text-2xl font-bold text-white">{fmt(data.brier_score)}</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="text-xs text-zinc-500">ECE — calibración</div>
              <div className="mt-1 text-2xl font-bold text-white">{fmt(data.ece)}</div>
              <div className={`text-xs ${ece.cls}`}>{ece.text}</div>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="text-xs text-zinc-500">Drift reciente vs histórico</div>
              <div className="mt-1 text-2xl font-bold text-white">{fmt(driftValue)}</div>
              <div
                className={`text-xs ${data.drift?.is_drifting ? 'text-amber-400' : 'text-emerald-400'}`}
              >
                {data.drift?.is_drifting ? 'drift detectado' : 'estable'}
              </div>
            </div>
          </div>

          {curve.length > 0 && (
            <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-zinc-200">
                <TrendingDown size={16} className="text-sky-400" /> Curva de calibración
              </h2>
              <div className="space-y-1.5">
                {curve.map((b, i) => {
                  const mp = b.mean_predicted;
                  const mo = b.mean_observed;
                  const gap = mp !== null && mo !== null ? Math.abs(mp - mo) : null;
                  return (
                    <div key={i} className="flex items-center gap-2 text-xs">
                      <span className="w-24 shrink-0 text-right text-zinc-500">
                        {mp !== null ? `${(mp * 100).toFixed(0)}%` : '—'}
                      </span>
                      <div className="relative h-4 flex-1 rounded bg-zinc-800">
                        <div
                          className="absolute inset-y-0 left-0 rounded bg-sky-600/70"
                          style={{ width: `${((b.count || 0) / maxCount) * 100}%` }}
                        />
                        {mp !== null && mo !== null && (
                          <div
                            className="absolute top-0 h-4 w-0.5 bg-emerald-400"
                            style={{ left: `${mo * 100}%` }}
                            title={`observado ${(mo * 100).toFixed(1)}%`}
                          />
                        )}
                      </div>
                      <span className="w-16 shrink-0 text-zinc-500">n={b.count}</span>
                      <span
                        className={`w-14 shrink-0 text-right ${
                          gap !== null && gap > 0.15 ? 'text-red-400' : 'text-zinc-400'
                        }`}
                      >
                        {gap !== null ? `Δ${gap.toFixed(2)}` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-zinc-500">
                Barra azul = volumen por bucket de probabilidad predicha. Marca verde = frecuencia
                observada real. Δ = brecha de calibración del bucket.
              </p>
            </div>
          )}

          {data.product_domains && data.product_domains.length > 0 && (
            <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h2 className="mb-3 text-sm font-semibold text-zinc-200">
                Accuracy por dominio de producto
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs text-zinc-500">
                      <th className="py-2 pr-4">Dominio</th>
                      <th className="py-2 pr-4 text-right">Muestras</th>
                      <th className="py-2 pr-4 text-right">Accuracy media</th>
                      <th className="py-2 text-right">Última actualización</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.product_domains.map((d) => (
                      <tr
                        key={d.domain}
                        className="cursor-pointer border-b border-zinc-800/50 hover:bg-zinc-800/40"
                        onClick={() => {
                          setDomain(d.domain);
                          void load(d.domain);
                        }}
                      >
                        <td className="py-2 pr-4 text-zinc-200">{d.domain}</td>
                        <td className="py-2 pr-4 text-right text-zinc-400">{d.samples}</td>
                        <td className="py-2 pr-4 text-right text-zinc-200">
                          {d.avg_accuracy != null ? `${(d.avg_accuracy * 100).toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2 text-right text-zinc-500">
                          {d.last_updated ? new Date(d.last_updated).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-zinc-500">
                Click en un dominio para ver su curva de calibración detallada (Brier, ECE,
                buckets). Las métricas con pocos samples son indicativas, no concluyentes.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 text-sm">
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-zinc-200">
              <Info size={16} className="text-sky-400" /> Metodología
            </h2>
            <p className="mb-3 text-zinc-400">{data.methodology}</p>
            {data.source && <p className="mb-3 text-xs text-zinc-500">Fuente: {data.source}</p>}
            <p className="mb-2 flex items-start gap-2 text-xs text-zinc-500">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" />
              {data.disclaimer}
            </p>
            <p className="text-xs text-zinc-500">
              Este informe puede anclarse en ByeBut Chain L1 para verificación pública del hash —{' '}
              <Link href="/verify" className="text-sky-400 hover:underline">
                verificador
              </Link>{' '}
              ·{' '}
              <a href="/legal/risk-disclosure" className="text-sky-400 hover:underline">
                riesgo y descargo
              </a>{' '}
              ·{' '}
              <a href="/legal/terms-of-service" className="text-sky-400 hover:underline">
                términos
              </a>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
