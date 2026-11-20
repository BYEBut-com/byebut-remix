'use client';

/**
 * Finance Module — métricas de revenue reales.
 * Consume GET /api/v1/admin/revenue/revenue/metrics (billing ledger verificado).
 * Si el ledger está incompleto, el backend devuelve data_status='unavailable'
 * con reason_code — se muestra honestamente en vez de inventar números.
 */

import { useEffect, useState } from 'react';
import { DollarSign, TrendingUp, Users, AlertTriangle, RefreshCw } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface RevenueReport {
  data_status: 'ready' | 'unavailable';
  reason_code: string;
  currency: string;
  revenue_collected_usd: number | null;
  mrr_usd: number | null;
  arr_usd: number | null;
  churn_rate: number | null;
  arpu_by_segment: Record<string, number> | null;
  calculated_at: string;
}

const REASON_LABELS: Record<string, string> = {
  BILLING_AND_PAYMENT_LEDGER_INCOMPLETE: 'El ledger de billing está incompleto',
  BILLING_CURRENCY_CONVERSION_UNVERIFIED: 'Conversión de moneda no verificada',
  BILLING_INTERVAL_UNVERIFIED: 'Intervalo de facturación no verificado',
};

function formatUsd(value: number | null): string {
  if (value === null) return '—';
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function FinanceModule() {
  const [report, setReport] = useState<RevenueReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/admin/revenue/revenue/metrics');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setReport(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando métricas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !report) {
    return (
      <div className="flex items-center gap-3 text-slate-400 p-6">
        <RefreshCw className="w-5 h-5 animate-spin" /> Cargando métricas financieras...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-slate-800 rounded-xl p-6 border border-red-900/50">
        <div className="flex items-center gap-2 text-red-400 mb-2">
          <AlertTriangle className="w-5 h-5" />
          <h3 className="font-semibold">Error al cargar finanzas</h3>
        </div>
        <p className="text-slate-400 text-sm">{error}</p>
        <button
          onClick={() => void load()}
          className="mt-4 px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm transition-colors"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const ready = report?.data_status === 'ready';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-white">Dashboard Financiero</h3>
          <p className="text-xs text-slate-500">
            Fuente: billing ledger verificado · calculado{' '}
            {report?.calculated_at ? new Date(report.calculated_at).toLocaleString() : '—'}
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

      {!ready && (
        <div className="bg-amber-900/20 border border-amber-700/40 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-amber-200 text-sm font-medium">Métricas no disponibles todavía</p>
            <p className="text-amber-200/70 text-xs mt-1">
              {REASON_LABELS[report?.reason_code ?? ''] ?? report?.reason_code ??
                'No hay datos de billing verificados'}
              . Los valores se muestran como — hasta que el ledger tenga datos confiables.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <DollarSign className="w-4 h-4" /> MRR
          </div>
          <p className="text-2xl font-bold text-white">{formatUsd(report?.mrr_usd ?? null)}</p>
          <p className="text-xs text-slate-500 mt-1">Ingresos mensuales recurrentes</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <TrendingUp className="w-4 h-4" /> ARR
          </div>
          <p className="text-2xl font-bold text-white">{formatUsd(report?.arr_usd ?? null)}</p>
          <p className="text-xs text-slate-500 mt-1">Ingresos anuales recurrentes</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <DollarSign className="w-4 h-4" /> Revenue collected
          </div>
          <p className="text-2xl font-bold text-white">
            {formatUsd(report?.revenue_collected_usd ?? null)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Total cobrado (ledger aprobado/pagado, sin refunds)
          </p>
        </div>
      </div>

      {ready && report?.arpu_by_segment && (
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-4">
            <Users className="w-4 h-4" /> ARPU por segmento
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(report.arpu_by_segment).map(([segment, arpu]) => (
              <div key={segment} className="bg-slate-900/60 rounded-lg p-3">
                <p className="text-xs text-slate-400 capitalize">{segment}</p>
                <p className="text-lg font-semibold text-white">{formatUsd(arpu)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
