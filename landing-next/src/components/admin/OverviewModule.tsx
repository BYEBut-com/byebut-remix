/**
 * Admin Dashboard - Overview Module
 *
 * KPIs reales del negocio — sin datos hardcodeados:
 * - GET /api/v1/admin/revenue/revenue/metrics → MRR, ARR, churn, revenue collected
 *   (billing ledger verificado; data_status='unavailable' se muestra honesto)
 * - GET /api/payments/metrics/approval-rate → tasa de aprobación MP (últimos 30d)
 * - GET /api/v1/admin/subscriptions/dunning-metrics → suscripciones en riesgo
 * - GET /api/payments/search → actividad reciente real (últimos 7 días)
 * - GET /api/v1/landing/content/pending → aprobaciones de contenido pendientes
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  DollarSign,
  Users,
  CreditCard,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Activity,
  Database,
  Bell,
  Globe,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface RevenueReport {
  data_status?: 'ready' | 'unavailable';
  mrr_usd?: number | null;
  arr_usd?: number | null;
  churn_rate?: number | null;
  revenue_collected_usd?: number | null;
}

interface ApprovalRateRow {
  method?: string;
  approvalRate?: number;
  total?: number;
  approved?: number;
  rejected?: number;
}

interface DunningMetrics {
  totalAtRisk?: number;
  totalDueForRetry?: number;
  byStatus?: Record<string, number>;
}

interface Payment {
  id: string;
  date_created?: string;
  status?: string;
  payer_email?: string;
  transaction_amount?: number;
}

interface KPIData {
  mrr: number | null;
  arr: number | null;
  revenueCollected: number | null;
  churnRate: number | null;
  approvalRate: number | null;
  failedPayments: number;
  atRiskSubscriptions: number | null;
  dueForRetry: number | null;
  revenueReady: boolean;
}

interface ActivityItem {
  id: string;
  title: string;
  time: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

type AdminModule =
  | 'overview'
  | 'finance'
  | 'subscriptions'
  | 'retention'
  | 'experiments'
  | 'payments'
  | 'reports'
  | 'operations'
  | 'landing'
  | 'system'
  | 'settings';

interface KPICardProps {
  title: string;
  value: string | number;
  change?: string;
  trend?: 'up' | 'down';
  icon: React.ComponentType<{ className?: string }>;
  color: 'green' | 'blue' | 'purple' | 'emerald' | 'orange' | 'red';
}

interface QuickActionProps {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: 'blue' | 'red' | 'green';
  onClick: () => void;
}

interface ActivityItemProps {
  title: string;
  time: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

interface AlertItemProps {
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
}

const isoDaysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

function formatUsd(value: number | null): string {
  if (value === null || value === undefined) return '—';
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function timeAgo(iso?: string): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'ahora';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.floor(hours / 24)} d`;
}

export function OverviewModule({ onNavigate }: { onNavigate?: (m: AdminModule) => void }) {
  const [kpiData, setKpiData] = useState<KPIData | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOverviewData = useCallback(async () => {
    try {
      setRefreshing(true);
      setLoadError(null);

      const [revenueRes, approvalRes, dunningRes, paymentsRes, pendingRes] = await Promise.all([
        authenticatedFetch('/api/v1/admin/revenue/revenue/metrics'),
        authenticatedFetch(
          `/api/payments/metrics/approval-rate?startDate=${encodeURIComponent(isoDaysAgo(30))}&endDate=${encodeURIComponent(new Date().toISOString())}`
        ),
        authenticatedFetch('/api/v1/admin/subscriptions/dunning-metrics'),
        authenticatedFetch(
          `/api/payments/search?beginDate=${new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0]}&endDate=${new Date().toISOString().split('T')[0]}&limit=10`
        ),
        authenticatedFetch('/api/v1/landing/content/pending'),
      ]);

      // ── Revenue (billing ledger) ──
      let revenue: RevenueReport | null = null;
      if (revenueRes.ok) revenue = await revenueRes.json();
      const revenueReady = revenue?.data_status === 'ready';

      // ── Approval rate (agregado ponderado por método de pago) ──
      let approvalRate: number | null = null;
      let failedPayments = 0;
      if (approvalRes.ok) {
        const data = await approvalRes.json();
        const rows: ApprovalRateRow[] = Array.isArray(data?.approvalRates)
          ? data.approvalRates
          : [];
        const approved = rows.reduce((s, r) => s + (r.approved ?? 0), 0);
        const rejected = rows.reduce((s, r) => s + (r.rejected ?? 0), 0);
        const total = approved + rejected;
        if (total > 0) approvalRate = approved / total;
        failedPayments = rejected;
      }

      // ── Dunning ──
      let dunning: DunningMetrics | null = null;
      if (dunningRes.ok) dunning = await dunningRes.json().then((d) => d.data ?? d);

      // ── Actividad reciente: pagos reales + cola de contenido ──
      const items: ActivityItem[] = [];
      if (paymentsRes.ok) {
        const data = await paymentsRes.json();
        const results: Payment[] = data?.payments?.results ?? data?.results ?? [];
        for (const p of results.slice(0, 8)) {
          const amount = p.transaction_amount ? ` $${Number(p.transaction_amount).toFixed(2)}` : '';
          const who = p.payer_email ? ` — ${p.payer_email}` : '';
          const status = p.status ?? 'unknown';
          items.push({
            id: `pay-${p.id}`,
            title:
              status === 'approved'
                ? `Pago aprobado${amount}${who}`
                : status === 'rejected'
                  ? `Pago rechazado${amount}${who}`
                  : `Pago ${status}${amount}${who}`,
            time: timeAgo(p.date_created),
            type:
              status === 'approved'
                ? 'success'
                : status === 'rejected'
                  ? 'error'
                  : status === 'refunded'
                    ? 'warning'
                    : 'info',
          });
        }
      }
      if (pendingRes.ok) {
        const data = await pendingRes.json();
        const pendItems = data?.items || data?.content || data?.pending || [];
        const count = Array.isArray(pendItems) ? pendItems.length : 0;
        if (count > 0) {
          items.unshift({
            id: 'pending-content',
            title: `${count} contenido(s) de landing pendiente(s) de aprobación`,
            time: 'ahora',
            type: 'warning',
          });
        }
      }
      setActivity(items);

      setKpiData({
        mrr: revenueReady ? (revenue?.mrr_usd ?? null) : null,
        arr: revenueReady ? (revenue?.arr_usd ?? null) : null,
        revenueCollected: revenueReady ? (revenue?.revenue_collected_usd ?? null) : null,
        churnRate: revenueReady ? (revenue?.churn_rate ?? null) : null,
        approvalRate,
        failedPayments,
        atRiskSubscriptions: dunning?.totalAtRisk ?? null,
        dueForRetry: dunning?.totalDueForRetry ?? null,
        revenueReady,
      });

      if (!revenueRes.ok && !approvalRes.ok && !dunningRes.ok) {
        setLoadError('No se pudo conectar con el backend. Verificá que Express esté corriendo.');
      }
    } catch (error) {
      console.error('[Overview] Error loading data:', error);
      setLoadError(error instanceof Error ? error.message : 'Error cargando datos');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverviewData();
  }, [loadOverviewData]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  const go = (m: AdminModule) => onNavigate?.(m);

  return (
    <div className="space-y-6">
      {/* Header with Refresh */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xl font-bold text-white">Visión General</h3>
          <p className="text-sm text-slate-400">KPIs en tiempo real del negocio</p>
        </div>
        <button
          onClick={() => void loadOverviewData()}
          disabled={refreshing}
          className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-5 h-5 text-slate-300 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loadError && (
        <div className="bg-red-900/20 border border-red-700/40 rounded-xl p-4 text-red-300 text-sm">
          {loadError}
        </div>
      )}

      {!kpiData?.revenueReady && !loadError && (
        <div className="bg-amber-900/20 border border-amber-700/40 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-amber-200 text-sm font-medium">Métricas de revenue no disponibles</p>
            <p className="text-amber-200/70 text-xs mt-1">
              El billing ledger todavía no tiene datos verificados — los valores de MRR/ARR se
              muestran como — hasta que haya datos confiables.
            </p>
          </div>
        </div>
      )}

      {/* KPIs principales */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPICard
          title="MRR"
          value={formatUsd(kpiData?.mrr ?? null)}
          icon={DollarSign}
          color="green"
        />
        <KPICard
          title="ARR"
          value={formatUsd(kpiData?.arr ?? null)}
          icon={DollarSign}
          color="blue"
        />
        <KPICard
          title="Revenue collected"
          value={formatUsd(kpiData?.revenueCollected ?? null)}
          icon={TrendingUp}
          color="purple"
        />
        <KPICard
          title="Tasa de aprobación (30d)"
          value={
            kpiData?.approvalRate != null ? `${(kpiData.approvalRate * 100).toFixed(1)}%` : '—'
          }
          icon={CreditCard}
          color="emerald"
        />
      </div>

      {/* KPIs secundarios */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <KPICard
          title="Churn rate"
          value={kpiData?.churnRate != null ? `${(kpiData.churnRate * 100).toFixed(1)}%` : '—'}
          icon={AlertTriangle}
          color="orange"
        />
        <KPICard
          title="Pagos rechazados (30d)"
          value={kpiData?.failedPayments ?? '—'}
          icon={CreditCard}
          color="red"
        />
        <KPICard
          title="Suscripciones en riesgo"
          value={kpiData?.atRiskSubscriptions ?? '—'}
          icon={Users}
          color="red"
        />
      </div>

      {/* Quick Actions */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-semibold mb-4 text-white">Acciones Rápidas</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <QuickAction
            title="Ver Pagos"
            description="Últimos pagos procesados por Mercado Pago"
            icon={CreditCard}
            color="blue"
            onClick={() => go('payments')}
          />
          <QuickAction
            title="Suscripciones en riesgo"
            description={`${kpiData?.atRiskSubscriptions ?? '—'} en dunning · ${kpiData?.dueForRetry ?? '—'} esperan reintento`}
            icon={AlertTriangle}
            color="red"
            onClick={() => go('subscriptions')}
          />
          <QuickAction
            title="Generar Reporte"
            description="Métricas de landing intelligence"
            icon={Database}
            color="green"
            onClick={() => go('reports')}
          />
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-semibold mb-4 text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-slate-400" /> Actividad Reciente
        </h3>
        {activity.length === 0 ? (
          <p className="text-slate-500 text-sm">Sin actividad reciente registrada.</p>
        ) : (
          <div className="space-y-3">
            {activity.map((item) => (
              <ActivityItem key={item.id} title={item.title} time={item.time} type={item.type} />
            ))}
          </div>
        )}
      </div>

      {/* Alertas */}
      {(kpiData?.atRiskSubscriptions ?? 0) > 0 && (
        <div className="bg-red-900/20 border border-red-700 rounded-xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <Bell className="w-6 h-6 text-red-500" />
            <h3 className="font-semibold text-red-400">Alertas</h3>
          </div>
          <div className="space-y-2">
            <AlertItem
              title={`${kpiData?.atRiskSubscriptions} suscripciones en proceso de dunning`}
              description={`${kpiData?.dueForRetry ?? 0} esperan reintento de cobro automático`}
              severity="high"
            />
          </div>
        </div>
      )}

      {/* Accesos */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h3 className="font-semibold mb-4 text-white flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-400" /> Accesos
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            onClick={() => go('system')}
            className="bg-slate-900/60 hover:bg-slate-700/60 rounded-lg p-4 text-sm text-slate-300 transition-colors text-left"
          >
            Centro de control del sistema
          </button>
          <button
            onClick={() => go('operations')}
            className="bg-slate-900/60 hover:bg-slate-700/60 rounded-lg p-4 text-sm text-slate-300 transition-colors text-left"
          >
            Estado de agentes y orquestador
          </button>
          <button
            onClick={() => go('landing')}
            className="bg-slate-900/60 hover:bg-slate-700/60 rounded-lg p-4 text-sm text-slate-300 transition-colors text-left"
          >
            Contenido de landing
          </button>
        </div>
      </div>
    </div>
  );
}

// Helper Components
function KPICard({ title, value, change, trend, icon: Icon, color }: KPICardProps) {
  const isPositive = trend === 'up';
  const colorClasses = {
    green: 'text-green-500',
    blue: 'text-blue-500',
    purple: 'text-purple-500',
    emerald: 'text-emerald-500',
    orange: 'text-orange-500',
    red: 'text-red-500',
  };

  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
      <div className="flex items-center justify-between mb-4">
        <Icon
          className={`w-5 h-5 ${colorClasses[color as keyof typeof colorClasses] || 'text-slate-400'}`}
        />
        {change && trend && (
          <span
            className={`text-sm flex items-center gap-1 ${isPositive ? 'text-green-500' : 'text-red-500'}`}
          >
            {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            {change}
          </span>
        )}
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      <div className="text-sm text-slate-400">{title}</div>
    </div>
  );
}

function QuickAction({ title, description, icon: Icon, color, onClick }: QuickActionProps) {
  const colorClasses = {
    blue: 'bg-blue-600 hover:bg-blue-700',
    red: 'bg-red-600 hover:bg-red-700',
    green: 'bg-green-600 hover:bg-green-700',
  };

  return (
    <button
      onClick={onClick}
      className={`${colorClasses[color as keyof typeof colorClasses]} p-4 rounded-xl text-left transition-colors w-full`}
    >
      <Icon className="w-6 h-6 mb-2" />
      <div className="font-semibold text-white mb-1">{title}</div>
      <div className="text-sm opacity-90 text-white">{description}</div>
    </button>
  );
}

function ActivityItem({ title, time, type }: ActivityItemProps) {
  const typeColors: Record<string, string> = {
    success: 'bg-green-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500',
    info: 'bg-blue-500',
  };

  return (
    <div className="flex items-center justify-between p-3 bg-slate-700 rounded-lg">
      <div className="flex items-center gap-3">
        <div className={`w-2 h-2 rounded-full ${typeColors[type as keyof typeof typeColors]}`} />
        <span className="text-sm text-slate-300">{title}</span>
      </div>
      <span className="text-xs text-slate-400">{time}</span>
    </div>
  );
}

function AlertItem({ title, description, severity }: AlertItemProps) {
  const severityColors: Record<string, string> = {
    high: 'border-red-700 bg-red-900/20',
    medium: 'border-yellow-700 bg-yellow-900/20',
    low: 'border-blue-700 bg-blue-900/20',
  };

  return (
    <div
      className={`p-4 rounded-lg border ${severityColors[severity as keyof typeof severityColors]} mb-2`}
    >
      <div className="font-semibold text-white mb-1">{title}</div>
      <div className="text-sm text-slate-300">{description}</div>
    </div>
  );
}
