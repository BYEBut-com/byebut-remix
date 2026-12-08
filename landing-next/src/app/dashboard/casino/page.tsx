'use client';

import { useState, useEffect, useCallback } from 'react';
import { useOrg } from '@/lib/OrgContext';
import { useResolvedAccountId } from '@/hooks/useResolvedAccountId';
import CasinoFloor from '@/components/dashboard/casino/CasinoFloor';
import {
  Zap,
  Clock,
  ShieldCheck,
  Monitor,
  Activity,
  TrendingUp,
  RefreshCw,
  Wifi,
  WifiOff,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Gauge,
} from 'lucide-react';

interface CasinoMetrics {
  energy: { kwh_saved: number; co2_avoided: number; cost_savings: number };
  eco_dimming: { current_level: number; schedule_status: string; compliance_status: string };
  regulatory: { compliance_score: number; audit_logs: number; certificate_status: string };
  machine_analytics: {
    energy_per_machine: number;
    top_consumers: number;
    maintenance_alerts: number;
  };
  player_experience: {
    lighting_quality: number;
    player_feedback: number;
    optimization_suggestions: number;
  };
  energy_forecast: {
    predicted_usage: number;
    cost_forecast: number;
    optimization_opportunities: number;
  };
  games: {
    active_games: number;
    total_spins: number;
    total_wagered: number;
    rtp: number;
  };
  // El sidecar declara qué secciones tienen datos reales vs placeholders.
  provenance?: {
    db_backed_sections?: string[];
    // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
    placeholder_sections?: string[];
  };
}

type DataSource = 'rust-sidecar' | 'express' | 'local';

const RUST_SIDECAR_BASE = (process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || '').replace(/\/+$/, '');
const GAME_DEV_SIDECAR_BASE = (process.env.NEXT_PUBLIC_GAME_DEV_SIDECAR_URL || '').replace(
  /\/+$/,
  ''
);
const REFRESH_MS = 30_000;

// El sidecar bindea casino_id como $1::uuid contra devices_unified.organization_id.
// Solo UUIDs válidos pueden fetchearse — cualquier otro valor tira 500 en Postgres.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fmt(n: number, d = 1) {
  return n.toFixed(d);
}
function compColor(s: number) {
  return s >= 90 ? '#22d3a0' : s >= 75 ? '#f59e0b' : '#f87171';
}

function GlassCard({
  children,
  accent,
  className = '',
}: {
  children: React.ReactNode;
  accent?: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-5 relative overflow-hidden ${className}`}
      style={{ boxShadow: accent ? `0 0 0 1px ${accent}22,0 4px 32px ${accent}11` : undefined }}
    >
      {accent && (
        <div
          className="absolute top-0 left-0 right-0 h-px"
          style={{ background: `linear-gradient(90deg,transparent,${accent}88,transparent)` }}
        />
      )}
      {children}
    </div>
  );
}

function KpiRow({
  label,
  value,
  unit,
  color,
}: {
  label: string;
  value: string;
  unit: string;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
      <span className="text-sm text-white/50">{label}</span>
      <span className="font-bold text-sm" style={{ color }}>
        {value} <span className="text-white/40 font-normal">{unit}</span>
      </span>
    </div>
  );
}

function CircleGauge({ value, color, size = 88 }: { value: number; color: string; size?: number }) {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / 100) * circ;
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.07)"
        strokeWidth={7}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={7}
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 1s ease' }}
      />
    </svg>
  );
}

function StatusBadge({ status }: { status: string }) {
  const ok = ['active', 'compliant', 'certified'].includes(status.toLowerCase());
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold"
      style={{
        background: ok ? 'rgba(34,211,160,0.15)' : 'rgba(248,113,113,0.15)',
        color: ok ? '#22d3a0' : '#f87171',
        border: `1px solid ${ok ? '#22d3a066' : '#f8717166'}`,
      }}
    >
      {ok ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
      {status}
    </span>
  );
}

export default function CasinoDashboard() {
  const [data, setData] = useState<CasinoMetrics | null>(null);
  const [src, setSrc] = useState<DataSource>('local');
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // casino_id = organization_id real del usuario (el sidecar joinea
  // carbon_savings_log → devices_unified por organization_id).
  // Prioridad: org seleccionada en OrgContext → primera cuenta del usuario.
  const { currentOrg, loading: orgLoading } = useOrg();
  const { accountId, loading: accountLoading } = useResolvedAccountId();
  const idsReady = !orgLoading && !accountLoading;
  const rawCasinoId = currentOrg?.id || accountId || '';
  const casinoId = idsReady && UUID_RE.test(rawCasinoId) ? rawCasinoId : null;
  const rustUrl =
    casinoId && RUST_SIDECAR_BASE ? `${RUST_SIDECAR_BASE}/api/dashboard/casino/${casinoId}` : '';
  const expressUrl = casinoId ? `/api/v1/dashboard/casino/${casinoId}` : '';

  const fetch_ = useCallback(async () => {
    setErr(null);
    if (!casinoId) {
      // Sin org/cuenta resoluble: empty state honesto, sin pegarle al sidecar.
      setData(null);
      setSrc('local');
      return;
    }

    // Fetch catálogo de juegos del game-dev sidecar
    let gamesData = { active_games: 0, total_spins: 0, total_wagered: 0, rtp: 0 };
    try {
      const catalogUrl = `${GAME_DEV_SIDECAR_BASE}/api/v1/game-dev/casino/catalog`;
      const catalogRes = await fetch(catalogUrl, { signal: AbortSignal.timeout(3000) });
      if (catalogRes.ok) {
        const catalog = await catalogRes.json();
        gamesData = {
          active_games: catalog.games?.length || 0,
          total_spins: catalog.total_spins || 0,
          total_wagered: catalog.total_wagered || 0,
          rtp: catalog.rtp || 0,
        };
      }
    } catch {}

    if (rustUrl) {
      try {
        const r = await fetch(rustUrl, { signal: AbortSignal.timeout(3000) });
        if (r.ok) {
          const sidecarData = await r.json();
          setData({ ...sidecarData, games: gamesData });
          setSrc('rust-sidecar');
          setUpdated(new Date());
          return;
        }
      } catch {}
    }
    // Try Express proxy to game-dev sidecar
    try {
      const floorUrl = '/api/v1/game-dev/floor';
      const r = await fetch(floorUrl, { signal: AbortSignal.timeout(3000) });
      if (r.ok) {
        const floorData = await r.json();
        // Map sidecar stats to frontend format
        const gamesStats = Object.values(floorData.games || {}).reduce(
          (acc: any, g: any) => ({
            active_games: (acc.active_games || 0) + 1,
            total_spins: (acc.total_spins || 0) + (g.plays || 0),
            total_wagered: (acc.total_wagered || 0) + (g.volume || 0),
            rtp: acc.rtp || 0,
          }),
          {}
        );
        setData({ ...floorData, games: gamesStats });
        setSrc('express');
        setUpdated(new Date());
        return;
      }
    } catch {}
    try {
      const r = await fetch(expressUrl, { signal: AbortSignal.timeout(3000) });
      if (r.ok) {
        const expressData = await r.json();
        setData({ ...expressData, games: gamesData });
        setSrc('express');
        setUpdated(new Date());
        return;
      }
    } catch {}
    setData(null);
    setSrc('local');
    setErr('No se pudieron obtener los datos del casino — el servicio no está disponible');
  }, [casinoId, rustUrl, expressUrl, GAME_DEV_SIDECAR_BASE]);

  useEffect(() => {
    // Esperar a que resuelvan org/account antes de fetchear o mostrar vacío.
    if (!idsReady) return;
    fetch_().finally(() => setLoading(false));
    const t = setInterval(fetch_, REFRESH_MS);
    return () => clearInterval(t);
  }, [fetch_, idsReady]);

  const refresh = async () => {
    setSpinning(true);
    await fetch_();
    setSpinning(false);
  };

  const srcLabel = src === 'local' ? '◌ Sin datos' : '● En vivo';
  const srcColor = src === 'local' ? '#818cf8' : '#22d3a0';
  // mock-audit:ok placeholder_marker — mecanismo intencional de honestidad/detección o feature de producto (placeholder UI); verificado 2026-12-08
  const placeholders = new Set(data?.provenance?.placeholder_sections ?? []);

  if (loading)
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: '#0a0e1a' }}
      >
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-12 h-12 rounded-full border-2 animate-spin"
            style={{ borderColor: '#a855f7', borderTopColor: 'transparent' }}
          />
          <p className="text-white/40 text-sm">Cargando datos...</p>
        </div>
      </div>
    );

  return (
    <div
      className="min-h-screen text-white"
      style={{ background: 'linear-gradient(135deg,#0a0e1a 0%,#0f1520 50%,#0d1117 100%)' }}
    >
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-40 -left-20 w-96 h-96 rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle,#a855f780,transparent 70%)' }}
        />
        <div
          className="absolute top-1/2 -right-32 w-80 h-80 rounded-full opacity-15"
          style={{ background: 'radial-gradient(circle,#22d3a080,transparent 70%)' }}
        />
      </div>

      <header className="relative border-b border-white/8 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg,#a855f7,#7c3aed)' }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Casino Dashboard</h1>
              <p className="text-xs text-white/40">
                Energy · Eco-Dimming · Compliance · Player Experience
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border"
              style={{ borderColor: `${srcColor}44`, background: `${srcColor}11`, color: srcColor }}
            >
              {src === 'local' ? <WifiOff size={11} /> : <Wifi size={11} />}
              {srcLabel}
            </div>
            {updated && (
              <span className="text-xs text-white/30 hidden sm:block">
                {updated.toLocaleTimeString('es-AR')}
              </span>
            )}
            <button
              id="casino-refresh-btn"
              onClick={refresh}
              disabled={spinning}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/10 hover:border-white/25 transition-all"
              style={{ background: 'rgba(255,255,255,0.05)' }}
            >
              <RefreshCw size={12} className={spinning ? 'animate-spin' : ''} />
              Actualizar
            </button>
          </div>
        </div>
        {err && (
          <div className="max-w-7xl mx-auto mt-2">
            <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2">
              <AlertTriangle size={12} />
              {err}
            </div>
          </div>
        )}
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 relative">
        <CasinoFloor />
        {!data ? (
          <GlassCard accent="#818cf8" className="text-center py-16">
            <Monitor size={40} className="mx-auto mb-4 text-white/30" />
            <h2 className="text-lg font-semibold text-white/80 mb-2">
              Sin métricas de energía y compliance
            </h2>
            <p className="text-sm text-white/40 max-w-md mx-auto mb-6">
              No hay métricas disponibles para este casino. Cuando el servicio de monitoreo
              responda, vas a ver acá energía, eco-dimming, cumplimiento y más.
            </p>
            <button
              onClick={refresh}
              disabled={spinning}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-white/10 hover:border-white/25 transition-all"
              style={{ background: 'rgba(255,255,255,0.05)' }}
            >
              <RefreshCw size={14} className={spinning ? 'animate-spin' : ''} />
              Reintentar
            </button>
          </GlassCard>
        ) : (
          <>
            {placeholders.size > 0 && (
              <div className="mb-4 flex items-center gap-2 text-xs text-amber-300/90 bg-amber-400/10 border border-amber-400/20 rounded-lg px-3 py-2">
                <AlertTriangle size={12} />
                Secciones sin instrumentar todavía (no hay fuente de datos real):{' '}
                {[...placeholders].join(', ')}. Solo se muestran métricas medidas.
              </div>
            )}
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                {
                  icon: Zap,
                  label: 'kWh Ahorrados',
                  val: fmt(data.energy.kwh_saved),
                  unit: 'kWh',
                  color: '#22d3a0',
                },
                {
                  icon: Activity,
                  label: 'CO₂ Evitado',
                  val: fmt(data.energy.co2_avoided),
                  unit: 'kg',
                  color: '#818cf8',
                },
                {
                  icon: TrendingUp,
                  label: 'Ahorro $',
                  val: `$${fmt(data.energy.cost_savings)}`,
                  unit: '/mes',
                  color: '#f59e0b',
                },
                {
                  icon: ShieldCheck,
                  label: 'Cumplimiento',
                  val: placeholders.has('regulatory')
                    ? 'N/D'
                    : String(data.regulatory.compliance_score),
                  unit: placeholders.has('regulatory') ? '' : '/100',
                  color: placeholders.has('regulatory')
                    ? '#64748b'
                    : compColor(data.regulatory.compliance_score),
                },
              ].map(({ icon: Ic, label, val, unit, color }) => (
                <GlassCard key={label} accent={color}>
                  <div className="flex items-start justify-between mb-3">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center"
                      style={{ background: `${color}18` }}
                    >
                      <Ic size={18} style={{ color }} />
                    </div>
                    <span className="text-xs text-white/30">{unit}</span>
                  </div>
                  <div className="text-2xl font-black tracking-tight" style={{ color }}>
                    {val}
                  </div>
                  <div className="text-xs text-white/40 mt-1">{label}</div>
                </GlassCard>
              ))}
            </div>

            {/* Gauges row */}
            <div className="grid md:grid-cols-2 gap-4 mb-4">
              {placeholders.has('eco_dimming') ? (
                <GlassCard accent="#64748b">
                  <div className="flex items-center gap-2 mb-4">
                    <Clock size={16} style={{ color: '#64748b' }} />
                    <h2 className="text-sm font-semibold text-white/80">Eco-Dimming</h2>
                  </div>
                  <p className="text-sm text-white/40">
                    Sin instrumentar — no hay motor de eco-dimming ni datos de schedule reales.
                  </p>
                </GlassCard>
              ) : (
                <GlassCard accent="#a855f7">
                  <div className="flex items-center gap-2 mb-4">
                    <Clock size={16} style={{ color: '#a855f7' }} />
                    <h2 className="text-sm font-semibold text-white/80">Eco-Dimming</h2>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="relative flex items-center justify-center">
                      <CircleGauge value={data.eco_dimming.current_level} color="#a855f7" />
                      <div className="absolute text-center">
                        <div className="text-lg font-black" style={{ color: '#a855f7' }}>
                          {data.eco_dimming.current_level}%
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-white/40">Schedule</span>
                        <StatusBadge status={data.eco_dimming.schedule_status} />
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-white/40">Compliance</span>
                        <StatusBadge status={data.eco_dimming.compliance_status} />
                      </div>
                      <div
                        className="mt-3 h-1.5 rounded-full overflow-hidden"
                        style={{ background: 'rgba(255,255,255,0.07)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-1000"
                          style={{
                            width: `${data.eco_dimming.current_level}%`,
                            background: 'linear-gradient(90deg,#a855f7,#c084fc)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </GlassCard>
              )}

              {placeholders.has('regulatory') ? (
                <GlassCard accent="#64748b">
                  <div className="flex items-center gap-2 mb-4">
                    <ShieldCheck size={16} style={{ color: '#64748b' }} />
                    <h2 className="text-sm font-semibold text-white/80">
                      Cumplimiento Regulatorio
                    </h2>
                  </div>
                  <p className="text-sm text-white/40">
                    Sin instrumentar — no hay reportes de auditoría ni certificados reales.
                  </p>
                </GlassCard>
              ) : (
                <GlassCard accent="#22d3a0">
                  <div className="flex items-center gap-2 mb-4">
                    <ShieldCheck size={16} style={{ color: '#22d3a0' }} />
                    <h2 className="text-sm font-semibold text-white/80">
                      Cumplimiento Regulatorio
                    </h2>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="relative flex items-center justify-center">
                      <CircleGauge
                        value={data.regulatory.compliance_score}
                        color={compColor(data.regulatory.compliance_score)}
                      />
                      <div className="absolute text-center">
                        <div
                          className="text-lg font-black"
                          style={{ color: compColor(data.regulatory.compliance_score) }}
                        >
                          {data.regulatory.compliance_score}
                        </div>
                      </div>
                    </div>
                    <div className="flex-1 space-y-3">
                      <KpiRow
                        label="Audit Logs"
                        value={String(data.regulatory.audit_logs)}
                        unit="registros"
                        color="#22d3a0"
                      />
                      <KpiRow
                        label="Certificado"
                        value={data.regulatory.certificate_status}
                        unit=""
                        color="#22d3a0"
                      />
                    </div>
                  </div>
                </GlassCard>
              )}
            </div>

            {/* Bottom row */}
            <div className="grid md:grid-cols-3 gap-4 mb-4">
              {placeholders.has('machine_analytics') ? (
                <GlassCard accent="#64748b">
                  <div className="flex items-center gap-2 mb-4">
                    <Monitor size={16} style={{ color: '#64748b' }} />
                    <h2 className="text-sm font-semibold text-white/80">Máquinas</h2>
                  </div>
                  <p className="text-sm text-white/40">
                    Sin instrumentar — se requiere integración con el sistema de gestión del casino.
                  </p>
                </GlassCard>
              ) : (
                <GlassCard accent="#f59e0b">
                  <div className="flex items-center gap-2 mb-4">
                    <Monitor size={16} style={{ color: '#f59e0b' }} />
                    <h2 className="text-sm font-semibold text-white/80">Máquinas</h2>
                  </div>
                  <div className="space-y-0.5">
                    <KpiRow
                      label="Energía/máquina"
                      value={fmt(data.machine_analytics.energy_per_machine)}
                      unit="kWh"
                      color="#f59e0b"
                    />
                    <KpiRow
                      label="Top consumidores"
                      value={String(data.machine_analytics.top_consumers)}
                      unit="máqs"
                      color="#fb923c"
                    />
                    <KpiRow
                      label="Alertas mant."
                      value={String(data.machine_analytics.maintenance_alerts)}
                      unit="alertas"
                      color={data.machine_analytics.maintenance_alerts > 5 ? '#f87171' : '#22d3a0'}
                    />
                  </div>
                  {data.machine_analytics.maintenance_alerts > 0 && (
                    <div
                      className="mt-3 flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg"
                      style={{ background: 'rgba(248,113,113,0.12)', color: '#f87171' }}
                    >
                      <AlertTriangle size={11} />
                      {data.machine_analytics.maintenance_alerts} máquinas requieren revisión
                    </div>
                  )}
                </GlassCard>
              )}

              {placeholders.has('player_experience') ? (
                <GlassCard accent="#64748b">
                  <div className="flex items-center gap-2 mb-4">
                    <Activity size={16} style={{ color: '#64748b' }} />
                    <h2 className="text-sm font-semibold text-white/80">Experiencia Jugadores</h2>
                  </div>
                  <p className="text-sm text-white/40">
                    Sin instrumentar — no hay encuestas ni feedback de jugadores integrado.
                  </p>
                </GlassCard>
              ) : (
                <GlassCard accent="#818cf8">
                  <div className="flex items-center gap-2 mb-4">
                    <Activity size={16} style={{ color: '#818cf8' }} />
                    <h2 className="text-sm font-semibold text-white/80">Experiencia Jugadores</h2>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-white/40">Calidad Iluminación</span>
                        <span style={{ color: '#818cf8' }} className="font-bold">
                          {data.player_experience.lighting_quality}/100
                        </span>
                      </div>
                      <div
                        className="h-1.5 rounded-full overflow-hidden"
                        style={{ background: 'rgba(255,255,255,0.07)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-1000"
                          style={{
                            width: `${data.player_experience.lighting_quality}%`,
                            background: 'linear-gradient(90deg,#818cf8,#a5b4fc)',
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-white/40">Feedback Jugadores</span>
                        <span style={{ color: '#c084fc' }} className="font-bold">
                          {data.player_experience.player_feedback}/100
                        </span>
                      </div>
                      <div
                        className="h-1.5 rounded-full overflow-hidden"
                        style={{ background: 'rgba(255,255,255,0.07)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-1000"
                          style={{
                            width: `${data.player_experience.player_feedback}%`,
                            background: 'linear-gradient(90deg,#a855f7,#c084fc)',
                          }}
                        />
                      </div>
                    </div>
                    <div className="pt-1">
                      <KpiRow
                        label="Sugerencias optim."
                        value={String(data.player_experience.optimization_suggestions)}
                        unit="pendientes"
                        color="#818cf8"
                      />
                    </div>
                  </div>
                </GlassCard>
              )}

              {placeholders.has('energy_forecast') ? (
                <GlassCard accent="#64748b">
                  <div className="flex items-center gap-2 mb-4">
                    <TrendingUp size={16} style={{ color: '#64748b' }} />
                    <h2 className="text-sm font-semibold text-white/80">Forecast Energético</h2>
                  </div>
                  <p className="text-sm text-white/40">
                    Sin instrumentar — se necesitan ≥2 meses de historia de consumo para proyectar.
                  </p>
                </GlassCard>
              ) : (
                <GlassCard accent="#38bdf8">
                  <div className="flex items-center gap-2 mb-4">
                    <TrendingUp size={16} style={{ color: '#38bdf8' }} />
                    <h2 className="text-sm font-semibold text-white/80">Forecast Energético</h2>
                  </div>
                  <div className="space-y-0.5">
                    <KpiRow
                      label="Uso predicho"
                      value={fmt(data.energy_forecast.predicted_usage)}
                      unit="kWh"
                      color="#38bdf8"
                    />
                    <KpiRow
                      label="Costo estimado"
                      value={`$${fmt(data.energy_forecast.cost_forecast)}`}
                      unit="/mes"
                      color="#f59e0b"
                    />
                    <KpiRow
                      label="Oportunidades"
                      value={String(data.energy_forecast.optimization_opportunities)}
                      unit="optimiz."
                      color="#22d3a0"
                    />
                  </div>
                  <div
                    className="mt-4 p-3 rounded-xl text-center"
                    style={{
                      background: 'rgba(56,189,248,0.08)',
                      border: '1px solid rgba(56,189,248,0.15)',
                    }}
                  >
                    <Gauge size={20} className="mx-auto mb-1" style={{ color: '#38bdf8' }} />
                    <p className="text-xs text-white/40">Ahorro potencial estimado</p>
                    <p className="text-sm font-bold" style={{ color: '#38bdf8' }}>
                      ${fmt(data.energy_forecast.cost_forecast * 0.08)}/mes
                    </p>
                  </div>
                </GlassCard>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-white/25 pt-2 border-t border-white/5">
              <span>
                Organización: <code className="text-white/40">{casinoId ?? '—'}</code>
              </span>
              <span>Auto-refresh 30s · {srcLabel}</span>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
