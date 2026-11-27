'use client';

/**
 * Subscriptions Module — gestión de suscripciones en riesgo (dunning).
 *
 * Consume:
 * - GET  /api/v1/admin/subscriptions/dunning-metrics → totales y distribución
 * - GET  /api/v1/admin/subscriptions/at-risk         → lista enriquecida (user + subscription)
 * - GET  /api/v1/admin/subscriptions/dunning-config  → config de reintentos
 * - POST /api/v1/admin/subscriptions/:id/retry            → reintento manual
 * - POST /api/v1/admin/subscriptions/:id/cancel-dunning   → cancelar dunning
 * - POST /api/v1/admin/subscriptions/process-retries      → procesar reintentos agendados
 */

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  Clock,
  RotateCcw,
  XCircle,
  CheckCircle2,
  CreditCard,
  Calendar,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface DunningState {
  subscriptionId: string;
  userId: string;
  status: string;
  currentPeriodEnd?: string;
  lastPaymentDate?: string;
  failedPaymentCount: number;
  lastFailureDate?: string;
  nextRetryDate?: string;
  user?: { email?: string; display_name?: string };
  subscription?: { plan_id?: string; status?: string } | null;
}

interface DunningMetrics {
  totalAtRisk: number;
  totalDueForRetry: number;
  byStatus: Record<string, number>;
  retryScheduleDistribution: Record<string, number>;
}

interface DunningConfig {
  maxRetryAttempts: number;
  retryScheduleDays: number[];
  gracePeriodDays: number;
  autoRetryEnabled: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  dunning_in_progress: 'En dunning',
  past_due: 'Vencida',
  dunning_expired: 'Dunning expirado',
  active: 'Activa',
  cancelled: 'Cancelada',
};

function statusColor(status: string): string {
  if (status === 'dunning_in_progress') return 'bg-amber-500/20 text-amber-300 border-amber-700';
  if (status === 'past_due') return 'bg-orange-500/20 text-orange-300 border-orange-700';
  if (status === 'dunning_expired') return 'bg-red-500/20 text-red-300 border-red-700';
  return 'bg-slate-600/40 text-slate-300 border-slate-600';
}

export function SubscriptionsModule() {
  const [metrics, setMetrics] = useState<DunningMetrics | null>(null);
  const [config, setConfig] = useState<DunningConfig | null>(null);
  const [subscriptions, setSubscriptions] = useState<DunningState[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, aRes, cRes] = await Promise.all([
        authenticatedFetch('/api/v1/admin/subscriptions/dunning-metrics'),
        authenticatedFetch('/api/v1/admin/subscriptions/at-risk'),
        authenticatedFetch('/api/v1/admin/subscriptions/dunning-config'),
      ]);

      if (!mRes.ok && !aRes.ok) throw new Error(`HTTP ${mRes.status || aRes.status}`);

      if (mRes.ok) {
        const d = await mRes.json();
        setMetrics(d.data ?? d);
      }
      if (aRes.ok) {
        const d = await aRes.json();
        setSubscriptions(d.data ?? []);
      }
      if (cRes.ok) {
        const d = await cRes.json();
        setConfig(d.data ?? null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando suscripciones');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (key: string, path: string, body?: unknown) => {
    setActionLoading(key);
    setNotice(null);
    setError(null);
    try {
      const res = await authenticatedFetch(path, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
      setNotice(data?.message || 'Acción ejecutada');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error en la acción');
    } finally {
      setActionLoading(null);
    }
  };

  const retry = (id: string) => act(`retry-${id}`, `/api/v1/admin/subscriptions/${id}/retry`);
  const cancelDunning = (id: string) => {
    if (!window.confirm('¿Cancelar el proceso de dunning y marcar la suscripción como cancelada?'))
      return;
    void act(`cancel-${id}`, `/api/v1/admin/subscriptions/${id}/cancel-dunning`, {
      reason: 'admin_manual',
    });
  };
  const processRetries = () => act('process', '/api/v1/admin/subscriptions/process-retries');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-white">Suscripciones — Dunning</h3>
          <p className="text-xs text-slate-500">
            Recuperación de cobros: reintentos automáticos y gestión manual
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={processRetries}
            disabled={actionLoading === 'process'}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm rounded-lg transition-colors flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            {actionLoading === 'process' ? 'Procesando...' : 'Procesar reintentos'}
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

      {/* Métricas */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" /> En riesgo
          </div>
          <p className="text-2xl font-bold text-white">{metrics?.totalAtRisk ?? '—'}</p>
          <p className="text-xs text-slate-500 mt-1">suscripciones en dunning</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <Clock className="w-4 h-4 text-blue-400" /> Esperan reintento
          </div>
          <p className="text-2xl font-bold text-white">{metrics?.totalDueForRetry ?? '—'}</p>
          <p className="text-xs text-slate-500 mt-1">vencidas para retry agendado</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <CreditCard className="w-4 h-4 text-emerald-400" /> Reintentos máx.
          </div>
          <p className="text-2xl font-bold text-white">{config?.maxRetryAttempts ?? '—'}</p>
          <p className="text-xs text-slate-500 mt-1">
            schedule: {config?.retryScheduleDays?.join(', ') ?? '—'} días · grace{' '}
            {config?.gracePeriodDays ?? '—'}d
          </p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <CheckCircle2
              className={`w-4 h-4 ${config?.autoRetryEnabled ? 'text-green-400' : 'text-slate-500'}`}
            />{' '}
            Auto-retry
          </div>
          <p className="text-2xl font-bold text-white">
            {config ? (config.autoRetryEnabled ? 'Activo' : 'Off') : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">reintentos automáticos de cobro</p>
        </div>
      </div>

      {/* Distribución por estado */}
      {metrics?.byStatus && Object.keys(metrics.byStatus).length > 0 && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <h4 className="font-semibold text-white mb-4">Distribución por estado</h4>
          <div className="flex flex-wrap gap-2">
            {Object.entries(metrics.byStatus).map(([status, count]) => (
              <span
                key={status}
                className={`px-3 py-1.5 rounded-lg text-sm border ${statusColor(status)}`}
              >
                {STATUS_LABELS[status] ?? status}: <strong>{count}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tabla de suscripciones en riesgo */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-700">
          <h4 className="font-semibold text-white">Suscripciones en riesgo</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-700">
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Usuario
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Estado
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Fallos
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Último fallo
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Próximo reintento
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Período hasta
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-slate-400 uppercase">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                    Cargando...
                  </td>
                </tr>
              ) : subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 text-green-400 mx-auto mb-2" />
                    No hay suscripciones en riesgo
                  </td>
                </tr>
              ) : (
                subscriptions.map((sub) => (
                  <tr
                    key={sub.subscriptionId}
                    className="border-b border-slate-700 hover:bg-slate-700/50 transition-colors"
                  >
                    <td className="px-6 py-4 text-sm text-slate-300">
                      <div>{sub.user?.email ?? sub.userId}</div>
                      {sub.user?.display_name && (
                        <div className="text-xs text-slate-500">{sub.user.display_name}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium border ${statusColor(sub.status)}`}
                      >
                        {STATUS_LABELS[sub.status] ?? sub.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-300">{sub.failedPaymentCount}</td>
                    <td className="px-6 py-4 text-sm text-slate-400">
                      {sub.lastFailureDate
                        ? new Date(sub.lastFailureDate).toLocaleDateString()
                        : '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-300">
                      {sub.nextRetryDate ? (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          {new Date(sub.nextRetryDate).toLocaleDateString()}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-400">
                      {sub.currentPeriodEnd
                        ? new Date(sub.currentPeriodEnd).toLocaleDateString()
                        : '—'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => void retry(sub.subscriptionId)}
                          disabled={actionLoading === `retry-${sub.subscriptionId}`}
                          className="px-2.5 py-1.5 bg-blue-600/80 hover:bg-blue-600 disabled:opacity-50 text-white text-xs rounded transition-colors"
                          title="Disparar reintento de cobro manual"
                        >
                          {actionLoading === `retry-${sub.subscriptionId}` ? '...' : 'Reintentar'}
                        </button>
                        <button
                          onClick={() => cancelDunning(sub.subscriptionId)}
                          disabled={actionLoading === `cancel-${sub.subscriptionId}`}
                          className="px-2.5 py-1.5 bg-red-600/80 hover:bg-red-600 disabled:opacity-50 text-white text-xs rounded transition-colors flex items-center gap-1"
                          title="Cancelar dunning y marcar suscripción como cancelada"
                        >
                          <XCircle className="w-3 h-3" />
                          {actionLoading === `cancel-${sub.subscriptionId}` ? '...' : 'Cancelar'}
                        </button>
                      </div>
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
