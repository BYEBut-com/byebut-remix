'use client';

/**
 * /ide/superarita — Gemelo Digital Robótico SuperARITA
 *
 * Dashboard 3D-first: el viewport Three.js domina la pantalla y la
 * telemetría pesada vive en un deck lateral con tabs (Estado / Lab /
 * Entorno / Sugerencias). Consume rust-superarita-sidecar (:8096)
 * vía rewrite /api/superarita/* → sidecar /api/*.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, FlaskConical, Globe2, Sparkles } from 'lucide-react';
import { SuperaritaViewport } from '@/components/ide/superarita/SuperaritaViewport';
import type { SimulationAction } from '@/components/ide/superarita/robotics/physics';
import { ChronosTabs, ViewTransitionStage } from '@/components/interactive/MotionPrimitives';

const API = '/api/superarita';

type SceneState = {
  appearance: string;
  action: string;
  height_m: number;
  degraded: boolean;
};

type Joint = {
  id: string;
  label: string;
  temp_c: number;
  torque_nm: number;
  load_pct: number;
};

type Telemetry = {
  effective_weight_kg: number;
  com_height_m: number;
  com_pct_height: number;
  rotor_torque_nm: number;
  torque_density_nm_kg: number;
  instant_power_w: number;
  idle_power_w: number;
  available_energy_wh: number;
  autonomy_min: number;
  system_load_pct: number;
  joints: Joint[];
  max_joint_temp_c: number;
  bye_but: {
    sidecar_p50_ms: number | null;
    sidecar_sweep_ms: number | null;
    sidecar_sweep_passed: number | null;
    sidecar_sweep_total: number | null;
    sidecar_skew_ms: number | null;
    health_gate: string;
    active_faults: string[];
    oracle: {
      brier_score: number | null;
      ece: number | null;
      samples: number | null;
      drift_status: string | null;
    };
  };
};

type MeasurementSource =
  'simulated' | 'estimated_from_configuration' | 'measured_live' | 'unavailable' | 'not_connected';

type TelemetrySources = {
  robot_telemetry: MeasurementSource;
  stack_health: MeasurementSource;
  calibration_oracle: MeasurementSource;
  physical_sensors: MeasurementSource;
};

type Suggestion = {
  id: string;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low' | string;
  category: string;
  metrics_basis: string[];
};

type SuggestionsPayload = {
  context?: Record<string, unknown>;
  generated_at?: string;
  suggestions: Suggestion[];
};

type SuggestionsResponse = {
  suggestions: SuggestionsPayload;
  measurement_sources?: TelemetrySources;
  timestamp: string;
};

type DeckTab = 'estado' | 'lab' | 'entorno' | 'sugerencias';

// ── Entorno físico (environment.rs / design.rs del sidecar) ──────────────

type TerrainInfo = {
  id: string;
  label: string;
  friction: number;
  grip: number;
  stability_factor: number;
  speed_factor: number;
  is_water: boolean;
  notes: string;
};

type GaitOption = {
  gait: string;
  feasible: boolean;
  power_w: number;
  speed_mps: number;
  blockers: string[];
};

type EnvEval = {
  medium: string;
  mass_kg: number;
  weight_n: number;
  apparent_weight_n: number | null;
  power_w: number;
  speed_mps: number;
  autonomy_min_at_full: number;
  knee_safety_factor: number;
  feasible: boolean;
  blockers: string[];
  warnings: string[];
  gait_options: GaitOption[];
};

type OptimizeResult = {
  evaluated: number;
  feasible_count: number;
  winner: {
    rank: number;
    name: string;
    score: number;
    all_terrain_feasible: boolean;
    worst_autonomy_min: number;
    worst_stability: number;
    infeasible_terrains: string[];
    rationale: string;
    design: {
      height_m: number;
      base_weight_kg: number;
      chassis_material: string;
      qdd_peak_torque_nm: number;
      gear_ratio: number;
      battery_capacity_wh: number;
      waterproof_rating: string;
      thrusters: boolean;
    };
  } | null;
};

const GAITS = ['idle', 'walk', 'run', 'jump', 'climb', 'swim', 'dive', 'boost'] as const;
const GRAVITY_PRESETS: Array<{ id: string; label: string; g: number }> = [
  { id: 'moon', label: 'Luna', g: 1.62 },
  { id: 'mars', label: 'Marte', g: 3.71 },
  { id: 'earth', label: 'Tierra', g: 9.81 },
  { id: 'venus', label: 'Venus', g: 8.87 },
  { id: 'jupiter', label: 'Júpiter', g: 24.79 },
];

const PRIORITY_STYLE: Record<string, string> = {
  critical: 'border-red-500/60 bg-red-500/10 text-red-300',
  high: 'border-orange-500/60 bg-orange-500/10 text-orange-300',
  medium: 'border-amber-500/60 bg-amber-500/10 text-amber-300',
  low: 'border-sky-500/60 bg-sky-500/10 text-sky-300',
};

const TABS: Array<{
  id: DeckTab;
  label: string;
  icon: typeof Activity;
}> = [
  { id: 'estado', label: 'Estado', icon: Activity },
  { id: 'lab', label: 'Lab', icon: FlaskConical },
  { id: 'entorno', label: 'Entorno', icon: Globe2 },
  { id: 'sugerencias', label: 'Sugerencias', icon: Sparkles },
];

const ENTER_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function Metric({
  label,
  value,
  unit,
  accent,
}: {
  label: string;
  value: string;
  unit?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`font-mono text-sm ${accent ? 'text-cyan-300' : 'text-slate-200'}`}>
        {value}
        {unit && <span className="ml-1 text-[10px] text-slate-500">{unit}</span>}
      </div>
    </div>
  );
}

function sourceLabel(source: MeasurementSource | undefined): string {
  switch (source) {
    case 'simulated':
      return 'Simulado';
    case 'estimated_from_configuration':
      return 'Estimado desde configuración';
    case 'measured_live':
      return 'Medido en vivo';
    case 'unavailable':
      return 'No disponible';
    case 'not_connected':
      return 'No conectado';
    default:
      return 'Origen no informado';
  }
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
      {children}
    </h2>
  );
}

function DeckCard({
  title,
  children,
  delay = 0,
}: {
  title?: string;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <section
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm"
      style={{
        animation: `sar-rise 0.55s ${ENTER_EASE} both`,
        animationDelay: `${delay}ms`,
      }}
    >
      {title && <SectionTitle>{title}</SectionTitle>}
      {children}
    </section>
  );
}

export default function SuperAritaPage() {
  const [scene, setScene] = useState<SceneState | null>(null);
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [telemetrySources, setTelemetrySources] = useState<TelemetrySources | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);
  const [jumpTest, setJumpTest] = useState<Record<string, unknown> | null>(null);
  const [climb, setClimb] = useState<{ grip_force_n: number; safety_factor: number } | null>(null);
  const [sidecarUp, setSidecarUp] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<DeckTab>('estado');
  const [tabDir, setTabDir] = useState<'forward' | 'backward'>('forward');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Entorno físico
  const [terrains, setTerrains] = useState<TerrainInfo[]>([]);
  const [envTerrain, setEnvTerrain] = useState('hard_floor');
  const [gravityId, setGravityId] = useState('earth');
  const [envGait, setEnvGait] = useState<string>('walk');
  const [waterDepth, setWaterDepth] = useState(0);
  const [envEval, setEnvEval] = useState<EnvEval | null>(null);
  const [optResult, setOptResult] = useState<OptimizeResult | null>(null);
  const [envBusy, setEnvBusy] = useState(false);

  const post = useCallback(async (path: string, body: unknown = {}) => {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${path} → ${res.status}`);
    return res.json();
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [sceneRes, telRes, sugRes] = await Promise.all([
        fetch(`${API}/scene`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
        post('/telemetry', {}),
        post('/suggestions', {}),
      ]);
      setScene(sceneRes.scene);
      setTelemetry(telRes.telemetry);
      setTelemetrySources(telRes.measurement_sources ?? null);
      setSuggestions(sugRes);
      setSidecarUp(true);
    } catch {
      setSidecarUp(false);
    }
  }, [post]);

  useEffect(() => {
    refresh();
    pollRef.current = setInterval(refresh, 15_000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [refresh]);

  // Catálogo de terrenos (una sola vez)
  useEffect(() => {
    fetch(`${API}/terrain-catalog`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => {
        if (Array.isArray(data?.terrains)) setTerrains(data.terrains);
      })
      .catch(() => {});
  }, []);

  const gravityG = GRAVITY_PRESETS.find((p) => p.id === gravityId)?.g ?? 9.81;
  const currentTerrain = terrains.find((t) => t.id === envTerrain);

  const evaluateEnv = async () => {
    setEnvBusy(true);
    try {
      const res = await post('/environment/evaluate', {
        environment: {
          terrain: envTerrain,
          gravity_mps2: gravityG,
          water_depth_m: waterDepth,
        },
        gait: envGait,
        design_name: 'arita-actual',
      });
      setEnvEval(res.evaluation);
    } catch {
      setEnvEval(null);
    } finally {
      setEnvBusy(false);
    }
  };

  const runOptimize = async () => {
    setEnvBusy(true);
    try {
      const res = await post('/design/optimize', {
        required_terrains: [envTerrain],
        mission_gait: envGait,
        objective: 'all_terrain',
      });
      setOptResult(res.optimization);
    } catch {
      setOptResult(null);
    } finally {
      setEnvBusy(false);
    }
  };

  const setAction = async (action: string) => {
    setBusy(action);
    try {
      await post('/scene', {
        appearance: scene?.appearance ?? 'human',
        action,
        height_m: scene?.height_m ?? 1.74,
        degraded: scene?.degraded ?? false,
      });
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const runJumpTest = async () => {
    setBusy('jump');
    try {
      const res = await post('/jump-test', null);
      setJumpTest(res.jump_test);
    } finally {
      setBusy(null);
    }
  };

  const runClimb = async () => {
    setBusy('climb');
    try {
      const res = await post('/climb-metrics', null);
      setClimb({ grip_force_n: res.grip_force_n, safety_factor: res.safety_factor });
    } finally {
      setBusy(null);
    }
  };

  const bb = telemetry?.bye_but;
  const suggestionList = Array.isArray(suggestions?.suggestions?.suggestions)
    ? suggestions.suggestions.suggestions
    : [];

  return (
    <div className="relative flex min-h-screen w-screen flex-col overflow-x-hidden bg-[#070b14] text-slate-200 lg:h-screen lg:overflow-hidden">
      <style>{`
        @keyframes sar-rise {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes sar-pulse-dot {
          0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.5); }
          50% { opacity: 0.75; box-shadow: 0 0 0 6px rgba(52, 211, 153, 0); }
        }
        .sar-dot { animation: sar-pulse-dot 2.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .sar-rise, .sar-dot { animation: none !important; }
        }
      `}</style>

      {/* Ambiente: glow radial detrás del viewport */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(60% 50% at 30% 40%, rgba(34,211,238,0.07), transparent 70%), radial-gradient(45% 40% at 80% 90%, rgba(139,92,246,0.06), transparent 70%)',
        }}
      />

      {/* Header cinematográfico */}
      <header
        className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8"
        style={{ animation: `sar-rise 0.5s ${ENTER_EASE} both` }}
      >
        <div className="flex items-baseline gap-3">
          <h1
            className="text-2xl font-bold tracking-[0.35em] text-white sm:text-3xl"
            style={{ textShadow: '0 0 28px rgba(34,211,238,0.35)' }}
          >
            ARITA
          </h1>
          <span className="hidden text-[10px] font-medium uppercase tracking-[0.3em] text-cyan-400/70 sm:inline">
            gemelo digital · :8096
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
              sidecarUp
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-400/30 bg-red-500/10 text-red-300'
            }`}
          >
            <span
              className={`sar-dot h-1.5 w-1.5 rounded-full ${sidecarUp ? 'bg-emerald-400' : 'bg-red-400'}`}
            />
            {sidecarUp === null ? 'conectando' : sidecarUp ? 'en vivo' : 'sidecar caído'}
          </span>
          {bb && (
            <span
              className={`hidden rounded-full border px-3 py-1 text-[11px] font-medium sm:inline ${
                bb.health_gate === 'HEALTHY'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {bb.health_gate}
            </span>
          )}
        </div>
      </header>

      {/* Escenario principal: 3D dominante + deck de tabs */}
      <main className="relative z-10 grid flex-1 grid-cols-1 gap-4 px-4 pb-4 sm:px-6 lg:grid-cols-12 lg:min-h-0">
        {/* Viewport 3D */}
        <section
          className="relative h-[68vh] min-h-[320px] lg:col-span-8 lg:h-auto lg:min-h-0"
          style={{ animation: `sar-rise 0.6s ${ENTER_EASE} 80ms both` }}
        >
          <SuperaritaViewport
            action={
              (scene?.action === 'run' ? 'walk' : (scene?.action ?? 'idle')) as SimulationAction
            }
            degraded={scene?.degraded ?? false}
            heightM={scene?.height_m ?? 1.74}
            loadPct={telemetry?.system_load_pct ?? 0}
            onActionChange={(a) => {
              void setAction(a).catch(() => {});
            }}
          />
        </section>

        {/* Deck lateral: telemetría pesada en tabs */}
        <aside
          className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0c1220]/85 backdrop-blur-xl lg:col-span-4"
          style={{ animation: `sar-rise 0.6s ${ENTER_EASE} 160ms both` }}
        >
          <ChronosTabs
            items={TABS.map((t) => ({ id: t.id, label: t.label, icon: <t.icon className="h-3.5 w-3.5" /> }))}
            value={tab}
            onChange={(next, direction) => {
              setTab(next);
              setTabDir(direction);
            }}
            ariaLabel="Paneles de SuperARITA"
            className="px-2"
          />
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <ViewTransitionStage stageKey={tab} direction={tabDir}>
              {tab === 'estado' && (
                <div className="flex flex-col gap-4">
                  <DeckCard title="Escena" delay={0}>
                    {scene ? (
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Acción</dt>
                          <dd className="font-mono text-cyan-300">{scene.action}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Altura</dt>
                          <dd className="font-mono">{scene.height_m.toFixed(2)} m</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Apariencia</dt>
                          <dd className="font-mono">{scene.appearance}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Degradado</dt>
                          <dd
                            className={`font-mono ${scene.degraded ? 'text-red-400' : 'text-emerald-400'}`}
                          >
                            {scene.degraded ? 'sí' : 'no'}
                          </dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-sm text-slate-500">Sin datos del sidecar.</p>
                    )}
                    <p className="mt-3 text-[10px] leading-snug text-slate-600">
                      Las acciones se controlan desde el dock del visor 3D — salto, marcha,
                      baile, escalada, caída, equilibrio y modo falla.
                    </p>
                  </DeckCard>

                  <DeckCard title="Telemetría QDD" delay={60}>
                    {telemetry ? (
                      <>
                        <p className="mb-3 text-[11px] leading-snug text-slate-500">
                          Modelo simulado, no sensores físicos. Telemetría:{' '}
                          {sourceLabel(telemetrySources?.robot_telemetry)} · Stack:{' '}
                          {sourceLabel(telemetrySources?.stack_health)}.
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          <Metric
                            label="Peso efectivo"
                            value={telemetry.effective_weight_kg.toFixed(1)}
                            unit="kg"
                          />
                          <Metric
                            label="COM altura"
                            value={telemetry.com_height_m.toFixed(2)}
                            unit="m"
                          />
                          <Metric
                            label="Potencia"
                            value={telemetry.instant_power_w.toFixed(0)}
                            unit="W"
                            accent
                          />
                          <Metric
                            label="Autonomía"
                            value={telemetry.autonomy_min.toFixed(0)}
                            unit="min"
                          />
                          <Metric
                            label="Temp. máx"
                            value={telemetry.max_joint_temp_c.toFixed(1)}
                            unit="°C"
                          />
                          <Metric
                            label="Torque/kg"
                            value={telemetry.torque_density_nm_kg.toFixed(2)}
                          />
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">Sin telemetría.</p>
                    )}
                  </DeckCard>

                  <DeckCard title="Salud del stack" delay={120}>
                    {bb ? (
                      <>
                        <div className="grid grid-cols-3 gap-2">
                          <Metric
                            label="Sidecars"
                            value={
                              bb.sidecar_sweep_passed != null && bb.sidecar_sweep_total != null
                                ? `${bb.sidecar_sweep_passed}/${bb.sidecar_sweep_total}`
                                : '—'
                            }
                            accent
                          />
                          <Metric
                            label="Sweep"
                            value={bb.sidecar_sweep_ms?.toFixed(0) ?? '—'}
                            unit="ms"
                          />
                          <Metric
                            label="Skew"
                            value={bb.sidecar_skew_ms?.toFixed(1) ?? '—'}
                            unit="ms"
                          />
                          <Metric
                            label="p50 latencia"
                            value={bb.sidecar_p50_ms?.toFixed(1) ?? '—'}
                            unit="ms"
                          />
                          <Metric
                            label="Oráculo Brier"
                            value={bb.oracle.brier_score?.toFixed(4) ?? '—'}
                          />
                          <Metric
                            label="Drift"
                            value={bb.oracle.drift_status ?? 'Sin datos'}
                            accent={bb.oracle.drift_status === 'STABLE'}
                          />
                        </div>
                        {bb.active_faults.length > 0 && (
                          <div className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-2">
                            <div className="mb-1 text-[10px] font-semibold uppercase text-red-300">
                              Faults activos
                            </div>
                            {bb.active_faults.map((f) => (
                              <div key={f} className="font-mono text-[11px] text-red-200/80">
                                {f}
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">Sin métricas del stack.</p>
                    )}
                  </DeckCard>
                </div>
              )}

              {tab === 'lab' && (
                <div className="flex flex-col gap-4">
                  <DeckCard title="Pruebas físicas" delay={0}>
                    <p className="mb-3 text-[11px] leading-snug text-slate-500">
                      Ensayos del modelo QDD contra el sidecar: salto balístico y agarre en
                      escalada.
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={runJumpTest}
                        disabled={busy !== null}
                        className="flex-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 disabled:opacity-40"
                      >
                        Jump test
                      </button>
                      <button
                        onClick={runClimb}
                        disabled={busy !== null}
                        className="flex-1 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-500/20 disabled:opacity-40"
                      >
                        Climb metrics
                      </button>
                    </div>
                    {jumpTest && (
                      <pre className="mt-3 max-h-56 overflow-auto rounded-lg bg-black/40 p-2 text-[10px] text-slate-400">
                        {JSON.stringify(jumpTest, null, 1)}
                      </pre>
                    )}
                    {climb && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Metric label="Grip force" value={climb.grip_force_n.toFixed(0)} unit="N" />
                        <Metric
                          label="Safety factor"
                          value={climb.safety_factor.toFixed(2)}
                          accent={climb.safety_factor >= 1.5}
                        />
                      </div>
                    )}
                  </DeckCard>

                  <DeckCard title="Articulaciones" delay={60}>
                    {telemetry ? (
                      <div className="space-y-1.5">
                        {telemetry.joints.map((j) => (
                          <div key={j.id} className="flex items-center gap-2 text-xs">
                            <span className="w-24 truncate text-slate-400">{j.label}</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                              <div
                                className={`h-full rounded-full ${
                                  j.temp_c > 65
                                    ? 'bg-red-500'
                                    : j.temp_c > 50
                                      ? 'bg-amber-500'
                                      : 'bg-cyan-500'
                                }`}
                                style={{ width: `${Math.min(100, (j.temp_c / 90) * 100)}%` }}
                              />
                            </div>
                            <span className="w-20 text-right font-mono text-slate-400">
                              {j.temp_c.toFixed(0)}°C · {j.torque_nm.toFixed(0)}N·m
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">Sin datos de joints.</p>
                    )}
                  </DeckCard>
                </div>
              )}

              {tab === 'entorno' && (
                <div className="flex flex-col gap-4">
                  <DeckCard delay={0}>
                    <p className="mb-3 text-[11px] leading-snug text-slate-500">
                      Evaluación simulada; la cobertura de cámara se estima desde la
                      configuración. No hay sensores físicos conectados.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-500">
                        Terreno
                        <select
                          value={envTerrain}
                          onChange={(e) => setEnvTerrain(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
                        >
                          {terrains.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                              {t.is_water ? ' 🌊' : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] uppercase tracking-wider text-slate-500">
                        Gravedad
                        <select
                          value={gravityId}
                          onChange={(e) => setGravityId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
                        >
                          {GRAVITY_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label} · {p.g} m/s²
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] uppercase tracking-wider text-slate-500">
                        Gait
                        <select
                          value={envGait}
                          onChange={(e) => setEnvGait(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
                        >
                          {GAITS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </label>
                      {currentTerrain?.is_water && (
                        <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-500">
                          Profundidad agua (m)
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step={0.5}
                            value={waterDepth}
                            onChange={(e) => setWaterDepth(Number(e.target.value) || 0)}
                            className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
                          />
                        </label>
                      )}
                    </div>
                    {currentTerrain?.notes && (
                      <p className="mt-2 text-[11px] leading-snug text-slate-500">
                        {currentTerrain.notes}
                      </p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={evaluateEnv}
                        disabled={envBusy}
                        className="flex-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/20 disabled:opacity-40"
                      >
                        Evaluar diseño
                      </button>
                      <button
                        onClick={runOptimize}
                        disabled={envBusy}
                        className="flex-1 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-500/20 disabled:opacity-40"
                      >
                        Optimizar (13k configs)
                      </button>
                    </div>

                    {envEval && (
                      <div
                        className="mt-4 space-y-2"
                        style={{ animation: `sar-rise 0.4s ${ENTER_EASE} both` }}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              envEval.feasible
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-red-500/15 text-red-300'
                            }`}
                          >
                            {envEval.feasible ? 'Viable' : 'No viable'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {envEval.medium} · {envEval.mass_kg.toFixed(1)} kg
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Metric label="Peso" value={envEval.weight_n.toFixed(0)} unit="N" />
                          <Metric
                            label="Peso aparente"
                            value={
                              envEval.apparent_weight_n != null
                                ? envEval.apparent_weight_n.toFixed(0)
                                : '—'
                            }
                            unit="N"
                          />
                          <Metric label="Potencia" value={envEval.power_w.toFixed(0)} unit="W" accent />
                          <Metric label="Velocidad" value={envEval.speed_mps.toFixed(2)} unit="m/s" />
                          <Metric
                            label="Autonomía"
                            value={envEval.autonomy_min_at_full.toFixed(0)}
                            unit="min"
                          />
                          <Metric
                            label="SF rodilla"
                            value={envEval.knee_safety_factor.toFixed(2)}
                            accent={envEval.knee_safety_factor >= 1.2}
                          />
                        </div>
                        {envEval.blockers.length > 0 && (
                          <div className="rounded-md border border-red-500/30 bg-red-500/10 p-2">
                            {envEval.blockers.map((b) => (
                              <div key={b} className="font-mono text-[10px] text-red-200/80">
                                ⛔ {b}
                              </div>
                            ))}
                          </div>
                        )}
                        {envEval.warnings.length > 0 && (
                          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2">
                            {envEval.warnings.map((w) => (
                              <div key={w} className="font-mono text-[10px] text-amber-200/80">
                                ⚠ {w}
                              </div>
                            ))}
                          </div>
                        )}
                        <div>
                          <div className="mb-1 text-[10px] font-semibold uppercase text-slate-500">
                            Gaits en este entorno
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {envEval.gait_options.map((g) => (
                              <span
                                key={g.gait}
                                title={
                                  g.blockers.length > 0
                                    ? g.blockers.join(' · ')
                                    : `${g.power_w.toFixed(0)} W`
                                }
                                className={`rounded px-1.5 py-0.5 font-mono text-[9px] ${
                                  g.feasible
                                    ? 'bg-emerald-500/10 text-emerald-300'
                                    : 'bg-slate-700/40 text-slate-500 line-through'
                                }`}
                              >
                                {g.gait} · {g.power_w.toFixed(0)}W
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {optResult && (
                      <div className="mt-4 rounded-lg border border-violet-500/30 bg-violet-500/5 p-3">
                        <div className="mb-1 text-[10px] font-semibold uppercase text-violet-300">
                          Optimización ·{' '}
                          {optResult.evaluated.toLocaleString('es-UY')} evaluados ·{' '}
                          {optResult.feasible_count.toLocaleString('es-UY')} viables
                        </div>
                        {optResult.winner ? (
                          <div className="text-[11px] leading-snug text-slate-300">
                            <div className="font-mono text-cyan-300">
                              #{optResult.winner.rank} {optResult.winner.name} · score{' '}
                              {optResult.winner.score.toFixed(1)}
                            </div>
                            <div>
                              {optResult.winner.design.height_m.toFixed(2)} m ·{' '}
                              {optResult.winner.design.base_weight_kg.toFixed(0)} kg ·{' '}
                              {optResult.winner.design.chassis_material} ·{' '}
                              {optResult.winner.design.battery_capacity_wh.toFixed(0)} Wh
                            </div>
                            <div className="text-slate-400">
                              {optResult.winner.design.waterproof_rating}
                              {optResult.winner.design.thrusters ? ' + thrusters' : ''} · peor
                              autonomía {optResult.winner.worst_autonomy_min.toFixed(0)} min ·
                              peor estabilidad {optResult.winner.worst_stability.toFixed(2)}
                            </div>
                            <div className="mt-1 text-slate-500">{optResult.winner.rationale}</div>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            Ninguna configuración viable para este terreno.
                          </div>
                        )}
                      </div>
                    )}
                  </DeckCard>
                </div>
              )}

              {tab === 'sugerencias' && (
                <div className="flex flex-col gap-3">
                  {suggestions && (
                    <p className="text-[10px] leading-snug text-slate-500">
                      Fuentes: modelo {sourceLabel(suggestions.measurement_sources?.robot_telemetry)}{' '}
                      · stack {sourceLabel(suggestions.measurement_sources?.stack_health)} · oráculo{' '}
                      {sourceLabel(suggestions.measurement_sources?.calibration_oracle)}.
                    </p>
                  )}
                  {suggestions && suggestionList.length === 0 && (
                    <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
                      Todo en orden — ninguna métrica supera los umbrales actuales.
                    </div>
                  )}
                  {suggestionList.map((s) => (
                    <article
                      key={s.id}
                      className={`rounded-2xl border p-3 ${PRIORITY_STYLE[s.priority] ?? 'border-white/10 bg-white/[0.02] text-slate-300'}`}
                      style={{ animation: `sar-rise 0.4s ${ENTER_EASE} both` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-medium">{s.title}</h3>
                        <span className="rounded bg-black/30 px-1.5 py-0.5 text-[9px] uppercase tracking-wider opacity-80">
                          {s.priority}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed opacity-90">{s.description}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(s.metrics_basis ?? []).map((m) => (
                          <span
                            key={m}
                            className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[9px] opacity-70"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </article>
                  ))}
                  {!suggestions && sidecarUp !== false && (
                    <p className="text-sm text-slate-500">Cargando sugerencias…</p>
                  )}
                </div>
              )}
            </ViewTransitionStage>
          </div>
        </aside>
      </main>
    </div>
  );
}
