'use client';

/**
 * Reports Module — reportes reales de la landing.
 * Consume los endpoints de landing intelligence que alimenta el loop A→C:
 * - GET /api/v1/landing/intelligence/metrics
 * - GET /api/v1/landing/intelligence/recommendations
 * - GET /api/v1/landing/intelligence/ab/results
 */

import { useEffect, useState } from 'react';
import { BarChart3, MousePointerClick, Users, RefreshCw, FlaskConical } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface Metrics {
  total_visitors: number;
  total_sessions: number;
  total_events: number;
  avg_scroll_depth: number;
  avg_time_on_page_seconds: number;
  top_sections: { section: string; views: number; clicks: number }[];
  conversion_funnel: {
    sessions: number;
    engaged_sessions: number;
    form_submits: number;
    converted_sessions: number;
  };
  data_since: string | null;
}

interface Recommendation {
  section: string;
  action: string;
  priority: string;
  confidence: number | null;
  reasoning: string;
  views: number;
  clicks: number;
}

interface AbResult {
  test_name: string;
  variant: string;
  assignments: number;
  conversions: number;
  conversion_rate: number;
}

export function ReportsModule() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [abResults, setAbResults] = useState<AbResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, rRes] = await Promise.all([
        authenticatedFetch('/api/v1/landing/intelligence/metrics'),
        authenticatedFetch('/api/v1/landing/intelligence/recommendations'),
      ]);
      if (!mRes.ok) throw new Error(`HTTP ${mRes.status}`);
      setMetrics(await mRes.json());
      if (rRes.ok) {
        const rData = await rRes.json();
        setRecommendations(rData.recommendations || []);
        // ab_summary ya viene agregado por test en /recommendations —
        // /ab/results exige test_name, así que no aplica para el panorama general.
        const rows: AbResult[] = (rData.ab_summary || []).flatMap((t: any) =>
          (t.variants || []).map((v: any) => ({
            test_name: t.test_name,
            variant: v.variant,
            assignments: v.assignments,
            conversions: v.conversions,
            conversion_rate: v.conversion_rate,
          }))
        );
        setAbResults(rows);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando reportes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-white">Reportes — Landing Intelligence</h3>
          <p className="text-xs text-slate-500">
            Datos reales de navegación{metrics?.data_since
              ? ` desde ${new Date(metrics.data_since).toLocaleDateString()}`
              : ''}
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

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Users} label="Visitantes" value={metrics?.total_visitors ?? '—'} />
        <StatCard icon={BarChart3} label="Eventos" value={metrics?.total_events ?? '—'} />
        <StatCard
          icon={MousePointerClick}
          label="Scroll prom."
          value={metrics ? `${Math.round(metrics.avg_scroll_depth)}%` : '—'}
        />
        <StatCard
          icon={BarChart3}
          label="Conversión"
          value={
            metrics
              ? `${metrics.conversion_funnel.converted_sessions}/${metrics.conversion_funnel.sessions}`
              : '—'
          }
        />
      </div>

      {metrics && metrics.top_sections.length > 0 && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h4 className="font-semibold text-white mb-4">Secciones más vistas</h4>
          <div className="space-y-2">
            {metrics.top_sections.map((s) => (
              <div key={s.section} className="flex items-center justify-between text-sm">
                <span className="text-slate-300 capitalize">{s.section}</span>
                <span className="text-slate-400">
                  {s.views} vistas · {s.clicks} clicks
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {recommendations.length > 0 && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h4 className="font-semibold text-white mb-4">Recomendaciones data-driven</h4>
          <div className="space-y-3">
            {recommendations.map((r) => (
              <div key={r.section} className="bg-slate-900/60 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <span className="text-white text-sm font-medium capitalize">{r.section}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      r.priority === 'high'
                        ? 'bg-red-500/20 text-red-300'
                        : r.priority === 'medium'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-600/40 text-slate-300'
                    }`}
                  >
                    {r.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{r.reasoning}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {abResults.length > 0 && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 mb-4">
            <FlaskConical className="w-4 h-4 text-blue-400" />
            <h4 className="font-semibold text-white">Experimentos A/B</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 text-left border-b border-slate-700">
                  <th className="py-2 pr-4">Test</th>
                  <th className="py-2 pr-4">Variante</th>
                  <th className="py-2 pr-4">Asignaciones</th>
                  <th className="py-2 pr-4">Conversiones</th>
                  <th className="py-2">Tasa</th>
                </tr>
              </thead>
              <tbody>
                {abResults.map((r, i) => (
                  <tr key={`${r.test_name}-${r.variant}-${i}`} className="border-b border-slate-800">
                    <td className="py-2 pr-4 text-slate-300">{r.test_name}</td>
                    <td className="py-2 pr-4 text-slate-300">{r.variant}</td>
                    <td className="py-2 pr-4 text-slate-400">{r.assignments}</td>
                    <td className="py-2 pr-4 text-slate-400">{r.conversions}</td>
                    <td className="py-2 text-slate-300">{(r.conversion_rate * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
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
