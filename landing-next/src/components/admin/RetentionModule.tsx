'use client';

/**
 * Retention Module — retención y churn.
 *
 * Consume:
 * - GET /api/v1/admin/retention/metrics          → risk distribution + campaign stats + seq performance
 * - GET /api/v1/admin/retention/churn-segments   → usuarios segmentados por riesgo
 * - GET /api/v1/admin/retention/sequences        → secuencias de retención configuradas
 * - GET /api/v1/admin/retention/campaign-events  → eventos recientes de campañas
 * - POST /api/v1/admin/retention/process-campaigns → disparar procesamiento manual
 */

import { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Users,
  AlertTriangle,
  Mail,
  MousePointerClick,
  TrendingUp,
  Play,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface RetentionMetrics {
  riskDistribution: Record<string, number>;
  campaignStats: {
    totalSent: number;
    totalOpened: number;
    totalClicked: number;
    totalConverted: number;
    openRate: number;
    clickRate: number;
    conversionRate: number;
  };
  sequencePerformance: Record<
    string,
    { sent: number; opened: number; clicked: number; converted: number }
  >;
}

interface Sequence {
  id: string;
  name: string;
  description?: string;
  trigger?: string;
  targetSegment?: string;
  enabled: boolean;
  priority?: number;
  schedule: { dayOffset: number; subject?: string }[];
}

interface CampaignEvent {
  id: string;
  user_id?: string;
  sequence_id?: string;
  sent_at?: string;
  opened_at?: string;
  clicked_at?: string;
  converted_at?: string;
}

const RISK_COLORS: Record<string, string> = {
  critical: 'bg-red-500/20 text-red-300 border-red-700',
  high: 'bg-orange-500/20 text-orange-300 border-orange-700',
  medium: 'bg-amber-500/20 text-amber-300 border-amber-700',
  low: 'bg-green-500/20 text-green-300 border-green-700',
};

export function RetentionModule() {
  const [metrics, setMetrics] = useState<RetentionMetrics | null>(null);
  const [segments, setSegments] = useState<Record<string, unknown[]>>({});
  const [sequences, setSequences] = useState<Sequence[]>([]);
  const [events, setEvents] = useState<CampaignEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, sRes, qRes, eRes] = await Promise.all([
        authenticatedFetch('/api/v1/admin/retention/metrics'),
        authenticatedFetch('/api/v1/admin/retention/churn-segments'),
        authenticatedFetch('/api/v1/admin/retention/sequences'),
        authenticatedFetch('/api/v1/admin/retention/campaign-events?limit=20'),
      ]);

      if (mRes.ok) {
        const d = await mRes.json();
        setMetrics(d.data ?? null);
      }
      if (sRes.ok) {
        const d = await sRes.json();
        setSegments(d.data ?? {});
      }
      if (qRes.ok) {
        const d = await qRes.json();
        setSequences(d.data ?? []);
      }
      if (eRes.ok) {
        const d = await eRes.json();
        setEvents(d.data ?? []);
      }
      if (!mRes.ok && !sRes.ok && !qRes.ok) {
        throw new Error(`HTTP ${mRes.status || sRes.status || qRes.status}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando retención');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const processCampaigns = async () => {
    setProcessing(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/admin/retention/process-campaigns', {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setNotice(data?.message || 'Campañas procesadas');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error procesando campañas');
    } finally {
      setProcessing(false);
    }
  };

  const stats = metrics?.campaignStats;
  const riskTotal = metrics
    ? Object.values(metrics.riskDistribution).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-white">Retención y Churn</h3>
          <p className="text-xs text-slate-500">
            Segmentación de riesgo, secuencias de emails y performance de campañas
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void processCampaigns()}
            disabled={processing}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm rounded-lg transition-colors flex items-center gap-2"
          >
            <Play className="w-4 h-4" />
            {processing ? 'Procesando...' : 'Procesar campañas'}
          </button>
          <button
            onClick={() => void load()}
            className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
            title="Recargar"
          >
            <RefreshCw className={`w-4 h-4 text-slate-300 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-700/40 rounded-xl p-4 text-red-300 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-green-900/20 border border-green-700/40 rounded-xl p-4 text-green-300 text-sm">
          {notice}
        </div>
      )}

      {/* Campaign stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={Mail} label="Emails enviados" value={stats?.totalSent ?? '—'} />
        <StatCard
          icon={Mail}
          label="Open rate"
          value={stats ? `${stats.openRate.toFixed(1)}%` : '—'}
        />
        <StatCard
          icon={MousePointerClick}
          label="Click rate"
          value={stats ? `${stats.clickRate.toFixed(1)}%` : '—'}
        />
        <StatCard
          icon={TrendingUp}
          label="Conversión"
          value={stats ? `${stats.conversionRate.toFixed(1)}%` : '—'}
        />
      </div>

      {/* Riesgo de churn */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <div className="flex items-center gap-2 text-slate-400 text-sm mb-4">
          <AlertTriangle className="w-4 h-4" /> Distribución de riesgo de churn{' '}
          <span className="text-slate-500">({riskTotal} perfiles)</span>
        </div>
        {metrics && riskTotal > 0 ? (
          <div className="flex flex-wrap gap-2">
            {Object.entries(metrics.riskDistribution).map(([level, count]) => (
              <span
                key={level}
                className={`px-3 py-1.5 rounded-lg text-sm border capitalize ${RISK_COLORS[level] ?? 'bg-slate-600/40 text-slate-300 border-slate-600'}`}
              >
                {level}: <strong>{count}</strong>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 text-sm">Sin perfiles de riesgo calculados todavía.</p>
        )}
      </div>

      {/* Segmentos */}
      {Object.keys(segments).length > 0 && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-4">
            <Users className="w-4 h-4" /> Segmentos por riesgo
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(segments).map(([segment, users]) => (
              <div key={segment} className="bg-slate-900/60 rounded-lg p-3">
                <p className="text-xs text-slate-400 capitalize">{segment.replace(/_/g, ' ')}</p>
                <p className="text-lg font-semibold text-white">{users.length}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Secuencias */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h4 className="font-semibold text-white mb-4">Secuencias de retención</h4>
        {sequences.length === 0 ? (
          <p className="text-slate-500 text-sm">No hay secuencias configuradas.</p>
        ) : (
          <div className="space-y-3">
            {sequences.map((seq) => (
              <div
                key={seq.id}
                className="bg-slate-900/60 rounded-lg p-4 flex items-start justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-white text-sm font-medium">{seq.name}</p>
                    <span
                      className={`text-xs px-2 py-0.5 rounded ${
                        seq.enabled
                          ? 'bg-green-500/20 text-green-300'
                          : 'bg-slate-600/40 text-slate-400'
                      }`}
                    >
                      {seq.enabled ? 'activa' : 'inactiva'}
                    </span>
                  </div>
                  {seq.description && (
                    <p className="text-xs text-slate-400 mt-1">{seq.description}</p>
                  )}
                  <p className="text-xs text-slate-500 mt-1">
                    trigger: {seq.trigger ?? '—'} · segmento: {seq.targetSegment ?? '—'} ·{' '}
                    {seq.schedule?.length ?? 0} emails
                  </p>
                </div>
                <div className="text-xs text-slate-400 shrink-0">
                  {seq.schedule?.map((e) => `día ${e.dayOffset}`).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Eventos recientes */}
      {events.length > 0 && (
        <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-700">
            <h4 className="font-semibold text-white">Eventos de campaña recientes</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Secuencia
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Enviado
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Abierto
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Click
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                    Convertido
                  </th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id} className="border-b border-slate-700">
                    <td className="px-6 py-3 text-sm text-slate-300 font-mono text-xs">
                      {ev.sequence_id ?? '—'}
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-400">
                      {ev.sent_at ? new Date(ev.sent_at).toLocaleString() : '—'}
                    </td>
                    <td className="px-6 py-3 text-sm">
                      {ev.opened_at ? (
                        <span className="text-green-400">sí</span>
                      ) : (
                        <span className="text-slate-500">no</span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-sm">
                      {ev.clicked_at ? (
                        <span className="text-green-400">sí</span>
                      ) : (
                        <span className="text-slate-500">no</span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-sm">
                      {ev.converted_at ? (
                        <span className="text-emerald-400 font-medium">sí</span>
                      ) : (
                        <span className="text-slate-500">no</span>
                      )}
                    </td>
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
