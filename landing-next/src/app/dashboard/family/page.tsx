'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, Monitor, RefreshCw, Clock, Award } from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { useDashboardData } from '@/hooks/dashboard/useDashboardData';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { useAuth } from '@/contexts/AuthContext';
import { InactiveRewardsPanel } from './components/InactiveRewardsPanel';
import WellnessHeroPanel from '@/components/dashboard/dashboard/WellnessHeroPanel';
import GamificationPanel from '@/components/dashboard/dashboard/GamificationPanel';
import HabitsProgressVisual from '@/components/dashboard/dashboard/HabitsProgressVisual';
import FamilyAgreementsSystem from '@/components/dashboard/dashboard/FamilyAgreementsSystem';
import PermissionRequestSystem from '@/components/dashboard/dashboard/PermissionRequestSystem';
import SpecialModesManager from '@/components/dashboard/dashboard/SpecialModesManager';
import ChildProfileManager from '@/components/dashboard/dashboard/ChildProfileManager';
import FamilyCalendarManager from '@/components/dashboard/dashboard/FamilyCalendarManager';
import FamilyChatSystem from '@/components/dashboard/dashboard/FamilyChatSystem';

interface DrpStatus {
  current_phase: string;
  health_level: string;
  failure_count: number;
  smoke_passed: boolean;
  core_passed: boolean;
  local_mode_active: boolean;
  estimated_recovery_minutes: number;
}

interface DashboardStats {
  devices: {
    total: number;
    online: number;
  };
  screenTime?: {
    todayMinutes?: number;
    weeklyAverageMinutes?: number;
  } | null;
}

interface DashboardDevice {
  id: string;
  device_id?: string;
  device_name?: string | null;
  device_type?: string | null;
  status?: string | null;
  last_heartbeat?: string | null;
  last_seen?: string | null;
}

interface DashboardDevicesResponse {
  devices?: DashboardDevice[];
  total?: number;
}

interface FamilyChallenge {
  id: string;
  status?: string;
}

interface DashboardChallengesResponse {
  challenges?: FamilyChallenge[];
}

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

function formatLastSeen(iso?: string | null): string {
  if (!iso) return 'Sin datos recientes';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return 'Sin datos recientes';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Visto ahora';
  if (minutes < 60) return `Visto hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Visto hace ${hours} h`;
  return `Visto hace ${Math.floor(hours / 24)} d`;
}

interface DashboardAccount {
  id?: string;
  account?: { id?: string };
}

interface DashboardAccountsResponse {
  accounts?: DashboardAccount[];
}

type FamilyTab = 'today' | 'children' | 'agreements' | 'calendar-chat';

export default function FamilyDashboard() {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<FamilyTab>('today');
  // /admin/internal/devices es solo para admins internos — ocultar el link al resto.
  const isInternalAdmin =
    (session?.user?.app_metadata?.role as string | undefined) === 'admin' ||
    (session?.user?.app_metadata?.role as string | undefined) === 'super_admin';
  const userName =
    (session?.user?.user_metadata?.full_name as string | undefined) ??
    (session?.user?.user_metadata?.name as string | undefined) ??
    'Familia';
  // devices/challenges requieren account_id: se resuelve desde /api/v1/dashboard/accounts
  const [accountId, setAccountId] = useState<string | null>(null);
  const [accountsLoaded, setAccountsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/v1/dashboard/accounts', {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return;
        const json = (await res.json()) as DashboardAccountsResponse;
        const first = json.accounts?.[0];
        const id = first?.account?.id ?? first?.id ?? null;
        if (!cancelled) setAccountId(id);
      } catch {
        // sin cuenta resoluble → los paneles muestran estado vacío honesto
      } finally {
        if (!cancelled) setAccountsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const accountQuery = accountId ? `account_id=${encodeURIComponent(accountId)}` : '';

  const {
    data: drpStatus,
    loading,
    error,
    refetch,
  } = useDashboardData<DrpStatus | null>({
    expressEndpoint: '/api/v1/drp/status',
    sidecarFallbackUrl: 'http://localhost:8080/api/v1/drp/status',
    revalidateIntervalMs: 30000,
  });

  const { data: stats, loading: statsLoading } = useDashboardData<DashboardStats | null>({
    expressEndpoint: '/api/v1/dashboard/stats',
    revalidateIntervalMs: 60000,
  });

  const { data: devicesResponse } = useDashboardData<DashboardDevicesResponse | null>({
    expressEndpoint: accountQuery
      ? `/api/v1/dashboard/devices?${accountQuery}`
      : '/api/v1/dashboard/devices',
    revalidateIntervalMs: 60000,
  });

  const { data: challengesResponse } = useDashboardData<DashboardChallengesResponse | null>({
    expressEndpoint: accountQuery
      ? `/api/v1/dashboard/challenges?${accountQuery}&status=active`
      : '/api/v1/dashboard/challenges?status=active',
    revalidateIntervalMs: 60000,
  });

  const devices = devicesResponse?.devices ?? [];
  const totalDevices = stats?.devices?.total ?? devices.length;
  const onlineDevices =
    stats?.devices?.online ?? devices.filter((d) => d.status === 'online').length;
  const activeChallenges = challengesResponse?.challenges?.length ?? null;
  const screenToday = stats?.screenTime?.todayMinutes;
  const screenWeeklyAvg = stats?.screenTime?.weeklyAverageMinutes;

  if (loading && !drpStatus) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <LoadingSkeleton cardsCount={4} hasHero={true} hasCharts={false} />
      </div>
    );
  }

  const isHealthy = drpStatus?.health_level === 'optimal' || drpStatus?.smoke_passed;

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Familiar</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Familia
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Bienestar digital parental, límites de pantalla protegidos y ahorro de energía
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="DRP Core" port={8080} status={isHealthy ? 'online' : 'degraded'} />
          <button
            onClick={() => refetch()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Actualizar estado del sistema"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          Nota de conexión: {error} (operando con telemetría offline de respaldo).
        </div>
      )}

      {/* ── Wellness Hero ────────────────────────────────────── */}
      <WellnessHeroPanel userName={userName} />

      {/* ── Key Metrics Grid ──────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Dispositivos en línea"
          value={statsLoading && !stats ? '—' : onlineDevices}
          unit={`/ ${totalDevices}`}
          icon={Monitor}
          status={totalDevices === 0 ? 'neutral' : onlineDevices > 0 ? 'healthy' : 'warning'}
          subtitle="Dispositivos familiares conectados"
        />

        <MetricCard
          title="Desafíos activos"
          value={activeChallenges ?? '—'}
          icon={Award}
          status={
            activeChallenges === null ? 'neutral' : activeChallenges > 0 ? 'healthy' : 'neutral'
          }
          subtitle="Metas familiares en curso"
        />

        <MetricCard
          title="Estado del sistema"
          value={isHealthy ? 'Operativo' : 'Degradado'}
          icon={Shield}
          status={isHealthy ? 'healthy' : 'warning'}
          subtitle={drpStatus ? `Fase: ${drpStatus.current_phase}` : 'DRP sin respuesta'}
        />

        <MetricCard
          title="Tiempo de pantalla"
          value={
            typeof screenToday === 'number'
              ? formatMinutes(screenToday)
              : statsLoading && !stats
                ? '—'
                : 'Sin datos'
          }
          icon={Clock}
          status={
            typeof screenToday === 'number'
              ? screenToday > (screenWeeklyAvg ?? 0) * 1.2
                ? 'warning'
                : 'healthy'
              : 'neutral'
          }
          subtitle={
            typeof screenWeeklyAvg === 'number'
              ? `Promedio: ${formatMinutes(screenWeeklyAvg)}/día`
              : 'Disponible al vincular dispositivos'
          }
        />
      </div>

      {/* ── Navegación por Tabs (UX limpia vs sábana larga) ─────── */}
      <div
        role="tablist"
        aria-label="Secciones del Hub Familiar"
        className="flex flex-wrap gap-2 border-b border-slate-800 pb-1"
      >
        {[
          { id: 'today' as FamilyTab, label: 'Hoy (Resumen)' },
          { id: 'children' as FamilyTab, label: 'Dispositivos y Modos' },
          { id: 'agreements' as FamilyTab, label: 'Acuerdos y Hábitos' },
          { id: 'calendar-chat' as FamilyTab, label: 'Calendario y Chat' },
        ].map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              id={`family-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`family-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                selected
                  ? 'border-cyan-400 text-cyan-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
        <Link
          href="/pricing"
          className="ml-auto self-center text-xs font-medium text-slate-400 hover:text-cyan-300"
        >
          Plan Familia →
        </Link>
      </div>

      {activeTab === 'today' && (
        <section
          id="family-panel-today"
          role="tabpanel"
          aria-labelledby="family-tab-today"
          className="space-y-6"
        >
          <PermissionRequestSystem />
        </section>
      )}

      {activeTab === 'agreements' && (
        <section
          id="family-panel-agreements"
          role="tabpanel"
          aria-labelledby="family-tab-agreements"
          className="space-y-6"
        >
          <InactiveRewardsPanel />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
              <GamificationPanel />
            </div>
            <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
              <HabitsProgressVisual />
            </div>
          </div>
          <FamilyAgreementsSystem />
        </section>
      )}

      {activeTab === 'children' && (
        <section
          id="family-panel-children"
          role="tabpanel"
          aria-labelledby="family-tab-children"
          className="grid grid-cols-1 xl:grid-cols-2 gap-6"
        >
          <SpecialModesManager />
          <ChildProfileManager />
        </section>
      )}

      {activeTab === 'calendar-chat' && (
        <section
          id="family-panel-calendar-chat"
          role="tabpanel"
          aria-labelledby="family-tab-calendar-chat"
          className="space-y-6"
        >
          <FamilyCalendarManager />
          <div>
            <h2 className="text-lg font-semibold text-white mb-3">Mensajería Familiar</h2>
            <FamilyChatSystem userId={session?.user?.id} />
          </div>
        </section>
      )}

      {/* ── Device Control Section ────────────────────────────── */}
      <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-cyan-500/10 rounded-xl text-cyan-400">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Dispositivos Familiares</h2>
              <p className="text-xs text-slate-400">Curfews automáticos y reglas en tiempo real</p>
            </div>
          </div>
          {isInternalAdmin && (
            <Link
              href="/admin/internal/devices"
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Administrar dispositivos →
            </Link>
          )}
        </div>

        {devices.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-950/60 border border-slate-800/80 text-center">
            <p className="text-sm text-slate-300">No hay dispositivos vinculados todavía.</p>
            <p className="mt-1 text-xs text-slate-500">
              {accountsLoaded && !accountId
                ? 'Primero creá o uní tu cuenta familiar para vincular dispositivos.'
                : 'Instalá el agente ByeBut en los dispositivos de tu familia para verlos acá.'}
            </p>
            <Link
              href="/dashboard/family/children"
              className="mt-3 inline-block text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
            >
              Gestionar dispositivos de menores →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {devices.slice(0, 6).map((device) => {
              const isOnline = device.status === 'online';
              return (
                <div
                  key={device.id}
                  className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white truncate">
                      {device.device_name || device.device_id || 'Dispositivo'}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase ${
                        isOnline
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isOnline ? 'en línea' : 'offline'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-400">
                    {device.device_type && (
                      <div className="flex justify-between">
                        <span>Tipo:</span>
                        <span className="text-slate-200 font-medium capitalize">
                          {device.device_type.replace(/_/g, ' ')}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Última conexión:</span>
                      <span className="text-slate-200 font-medium">
                        {formatLastSeen(device.last_heartbeat ?? device.last_seen)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {devices.length > 6 && (
          <p className="mt-4 text-xs text-slate-500">
            Mostrando 6 de {devices.length} dispositivos ·{' '}
            <Link href="/dashboard/family/children" className="text-cyan-400 hover:underline">
              Ver todos →
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
