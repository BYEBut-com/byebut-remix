'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Heart,
  Shield,
  Zap,
  Leaf,
  Monitor,
  RefreshCw,
  Clock,
  Sparkles,
  Award,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { useDashboardData } from '@/hooks/dashboard/useDashboardData';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { InactiveRewardsPanel } from './components/InactiveRewardsPanel';

interface DrpStatus {
  current_phase: string;
  health_level: string;
  failure_count: number;
  smoke_passed: boolean;
  core_passed: boolean;
  local_mode_active: boolean;
  estimated_recovery_minutes: number;
}

export default function FamilyDashboard() {
  const { data: drpStatus, loading, error, refetch, source } = useDashboardData<DrpStatus | null>({
    expressEndpoint: '/api/v1/drp/status',
    sidecarFallbackUrl: 'http://localhost:8080/api/v1/drp/status',
    revalidateIntervalMs: 30000,
  });

  const devices = [
    { id: 1, name: 'TV Sala', status: 'online', screenTime: 120, limit: 180, curfew: '21:00' },
    { id: 2, name: 'Laptop Juan', status: 'online', screenTime: 90, limit: 120, curfew: '22:00' },
    { id: 3, name: 'Phone Sofia', status: 'offline', screenTime: 45, limit: 120, curfew: '21:00' },
  ];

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
          <StatusIndicator
            name="DRP Core"
            port={8080}
            status={isHealthy ? 'online' : 'degraded'}
          />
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

      {/* ── Key Metrics Grid ──────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Digital Wellbeing Score"
          value={78}
          unit="/ 100"
          icon={Heart}
          status="healthy"
          change={{ value: 4.2, period: 'semana anterior' }}
          subtitle="Calidad de sueño & enfoque"
          sidecarSource="core"
        />

        <MetricCard
          title="Energía Ahorrada"
          value={45.2}
          unit="kWh"
          icon={Zap}
          status="healthy"
          change={{ value: 8.5, period: 'mes anterior' }}
          subtitle="Modo reposo nocturno"
          sidecarSource="core"
        />

        <MetricCard
          title="CO₂ Evitado"
          value={10.5}
          unit="kg CO₂"
          icon={Leaf}
          status="healthy"
          subtitle="Equivalente a 2 árboles"
          sidecarSource="core"
        />

        <MetricCard
          title="Certificado Carbono"
          value="Elegible"
          icon={Award}
          status="healthy"
          subtitle="Certificado #BB-FAM-2024"
          sidecarSource="core"
        />
      </div>

      {/* ── Inactive Rewards & DRP Status ─────────────────────── */}
      <InactiveRewardsPanel />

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
          <Link
            href="/dashboard/devices"
            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
          >
            Administrar dispositivos →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {devices.map((device) => {
            const pct = Math.min((device.screenTime / device.limit) * 100, 100);
            return (
              <div
                key={device.id}
                className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{device.name}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase ${
                      device.status === 'online'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {device.status}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-400">
                  <div className="flex justify-between">
                    <span>Tiempo de uso:</span>
                    <span className="text-slate-200 font-medium">
                      {device.screenTime} / {device.limit} min
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Toque de queda:</span>
                    <span className="text-slate-200 font-medium">{device.curfew}</span>
                  </div>
                </div>

                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      pct > 90 ? 'bg-rose-500' : pct > 75 ? 'bg-amber-500' : 'bg-cyan-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
