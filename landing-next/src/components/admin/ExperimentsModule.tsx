'use client';

/**
 * Experiments Module — A/B testing.
 *
 * Consume:
 * - GET /api/v1/admin/ab-testing/analytics            → overview + breakdown por experimento
 * - GET /api/v1/admin/ab-testing/experiments          → experimentos (code-defined, read-only)
 * - GET /api/v1/admin/ab-testing/results/:id          → resultados por variante
 *
 * NOTA: crear/editar experimentos devuelve 501 honesto del backend
 * (los experimentos viven en código — abTestingService.DEFAULT_EXPERIMENTS).
 */

import { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  FlaskConical,
  Users,
  TrendingUp,
  Trophy,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface Experiment {
  id: string;
  name: string;
  description?: string;
  status: 'draft' | 'running' | 'paused' | 'completed';
  type?: string;
  targetMetric?: string;
  trafficAllocation?: number;
  variants: { id: string; name: string; isControl?: boolean; allocation?: number }[];
}

interface Analytics {
  overview: {
    totalAssignments: number;
    totalConversions: number;
    totalEvents: number;
    overallConversionRate: number;
  };
  byExperiment: {
    experimentId: string;
    experimentName: string;
    status: string;
    assignments: number;
    conversions: number;
    conversionRate: number;
    events: number;
  }[];
}

interface VariantResult {
  variantId: string;
  variantName: string;
  sampleSize: number;
  conversionRate: number;
  uplift?: number;
  isSignificant: boolean;
}

interface ExperimentResult {
  variantResults: VariantResult[];
  winner?: string;
  confidence?: number;
  sampleSize?: number;
  recommendation?: string;
}

const STATUS_STYLES: Record<string, string> = {
  running: 'bg-green-500/20 text-green-300 border-green-700',
  paused: 'bg-amber-500/20 text-amber-300 border-amber-700',
  completed: 'bg-blue-500/20 text-blue-300 border-blue-700',
  draft: 'bg-slate-600/40 text-slate-300 border-slate-600',
};

export function ExperimentsModule() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [results, setResults] = useState<Record<string, ExperimentResult | null>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, eRes] = await Promise.all([
        authenticatedFetch('/api/v1/admin/ab-testing/analytics'),
        authenticatedFetch('/api/v1/admin/ab-testing/experiments'),
      ]);

      if (aRes.ok) {
        const d = await aRes.json();
        setAnalytics(d.data ?? null);
      }
      if (eRes.ok) {
        const d = await eRes.json();
        setExperiments(d.data ?? []);
      }
      if (!aRes.ok && !eRes.ok) {
        throw new Error(`HTTP ${aRes.status || eRes.status}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando experimentos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (id: string) => {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    if (results[id] !== undefined) return;
    try {
      const res = await authenticatedFetch(`/api/v1/admin/ab-testing/results/${id}`);
      const data = await res.json().catch(() => null);
      setResults((prev) => ({ ...prev, [id]: res.ok ? (data?.data ?? null) : null }));
    } catch {
      setResults((prev) => ({ ...prev, [id]: null }));
    }
  };

  const overview = analytics?.overview;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-white">Experimentación A/B</h3>
          <p className="text-xs text-slate-500">
            Experimentos definidos en código (read-only) con resultados de conversión
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
          title="Recargar"
        >
          <RefreshCw className={`w-4 h-4 text-slate-300 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-700/40 rounded-xl p-4 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Asignaciones" value={overview?.totalAssignments ?? '—'} />
        <StatCard
          icon={TrendingUp}
          label="Conversiones"
          value={overview?.totalConversions ?? '—'}
        />
        <StatCard icon={FlaskConical} label="Eventos" value={overview?.totalEvents ?? '—'} />
        <StatCard
          icon={Trophy}
          label="Conversión global"
          value={overview ? `${overview.overallConversionRate.toFixed(1)}%` : '—'}
        />
      </div>

      {/* Tabla por experimento */}
      {analytics && analytics.byExperiment.length > 0 && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-700">
            <h4 className="font-semibold text-white">Resultados por experimento</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Experimento
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Estado
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Asignaciones
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Conversiones
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Tasa
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Eventos
                  </th>
                </tr>
              </thead>
              <tbody>
                {analytics.byExperiment.map((exp) => (
                  <tr
                    key={exp.experimentId}
                    onClick={() => void toggle(exp.experimentId)}
                    className="border-b border-slate-700 hover:bg-slate-700/50 cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-3 text-sm text-slate-200">
                      <span className="flex items-center gap-2">
                        {expanded === exp.experimentId ? (
                          <ChevronDown className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500" />
                        )}
                        {exp.experimentName}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[exp.status] ?? STATUS_STYLES.draft}`}
                      >
                        {exp.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-300">{exp.assignments}</td>
                    <td className="px-6 py-3 text-sm text-slate-300">{exp.conversions}</td>
                    <td className="px-6 py-3 text-sm text-slate-300">
                      {exp.conversionRate.toFixed(1)}%
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-400">{exp.events}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Detalle expandido: resultados por variante */}
          {expanded &&
            (() => {
              const r = results[expanded];
              if (r === undefined) {
                return (
                  <div className="px-6 py-4 text-sm text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    Cargando resultados...
                  </div>
                );
              }
              if (!r || !r.variantResults?.length) {
                return (
                  <div className="px-6 py-4 text-sm text-slate-500">
                    Sin resultados para este experimento (sin asignaciones registradas).
                  </div>
                );
              }
              return (
                <div className="px-6 py-4 border-t border-slate-700 bg-slate-900/40">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3 text-xs text-slate-400">
                    {r.winner && (
                      <span>
                        Ganador:{' '}
                        <strong className="text-emerald-300">
                          {r.variantResults.find((v) => v.variantId === r.winner)?.variantName ??
                            r.winner}
                        </strong>
                      </span>
                    )}
                    {r.sampleSize != null && <span>Muestra: {r.sampleSize}</span>}
                    {r.confidence != null && (
                      <span>Confianza: {(r.confidence * 100).toFixed(0)}%</span>
                    )}
                    {r.recommendation && <span className="col-span-2">{r.recommendation}</span>}
                  </div>
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-700">
                        <th className="py-2 text-left text-xs font-semibold text-slate-400 uppercase">
                          Variante
                        </th>
                        <th className="py-2 text-left text-xs font-semibold text-slate-400 uppercase">
                          Muestra
                        </th>
                        <th className="py-2 text-left text-xs font-semibold text-slate-400 uppercase">
                          Conversión
                        </th>
                        <th className="py-2 text-left text-xs font-semibold text-slate-400 uppercase">
                          Uplift
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.variantResults.map((v) => (
                        <tr key={v.variantId} className="border-b border-slate-800">
                          <td className="py-2 text-sm text-slate-200">{v.variantName}</td>
                          <td className="py-2 text-sm text-slate-400">{v.sampleSize}</td>
                          <td className="py-2 text-sm text-slate-300">
                            {v.conversionRate.toFixed(1)}%
                          </td>
                          <td className="py-2 text-sm">
                            {v.uplift != null ? (
                              <span className={v.uplift >= 0 ? 'text-green-400' : 'text-red-400'}>
                                {v.uplift >= 0 ? '+' : ''}
                                {v.uplift.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-slate-500">control</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
        </div>
      )}

      {/* Catálogo de experimentos */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-700">
          <h4 className="font-semibold text-white">Experimentos configurados</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-700">
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Nombre
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Tipo
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Métrica objetivo
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Variantes
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Tráfico
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Estado
                </th>
              </tr>
            </thead>
            <tbody>
              {experiments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500 text-sm">
                    {loading ? 'Cargando...' : 'No hay experimentos configurados'}
                  </td>
                </tr>
              ) : (
                experiments.map((exp) => (
                  <tr key={exp.id} className="border-b border-slate-700">
                    <td className="px-6 py-3 text-sm text-slate-200">
                      {exp.name}
                      {exp.description && (
                        <div className="text-xs text-slate-500 mt-0.5">{exp.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-400 capitalize">
                      {exp.type ?? '—'}
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-400 font-mono text-xs">
                      {exp.targetMetric ?? '—'}
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-300">
                      {exp.variants?.map((v) => v.name).join(' vs ') || '—'}
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-300">
                      {exp.trafficAllocation != null ? `${exp.trafficAllocation}%` : '—'}
                    </td>
                    <td className="px-6 py-3">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[exp.status] ?? STATUS_STYLES.draft}`}
                      >
                        {exp.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
}) {
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
      <div className="flex items-center gap-2 text-slate-400 text-xs mb-1">
        <Icon className="w-3.5 h-3.5" /> {label}
      </div>
      <p className="text-xl font-bold text-white">{value}</p>
    </div>
  );
}
