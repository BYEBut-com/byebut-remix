'use client';

/**
 * /ide/superarita — Gemelo Digital Robótico SuperARITA
 *
 * Panel interno del IDE que consume rust-superarita-sidecar (:8096)
 * vía rewrite /api/superarita/* → sidecar /api/*.
 *
 * Muestra: estado de escena, física QDD simulada, salud del stack medida
 * en vivo, procedencia de datos, sugerencias y tests de salto/escalada.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { SuperaritaViewport } from '@/components/ide/superarita/SuperaritaViewport';
import type { SimulationAction } from '@/components/ide/superarita/robotics/physics';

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

type SuggestionsResponse = {
  suggestions: Suggestion[];
  measurement_sources?: TelemetrySources;
  timestamp: string;
};

const ACTIONS = ['idle', 'walk', 'run', 'jump', 'dance', 'climb'] as const;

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

export default function SuperAritaPage() {
  const [scene, setScene] = useState<SceneState | null>(null);
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [telemetrySources, setTelemetrySources] = useState<TelemetrySources | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionsResponse | null>(null);
  const [jumpTest, setJumpTest] = useState<Record<string, unknown> | null>(null);
  const [climb, setClimb] = useState<{ grip_force_n: number; safety_factor: number } | null>(null);
  const [sidecarUp, setSidecarUp] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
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

  return (
    <div className="flex h-screen w-screen flex-col bg-[#0B0F19] text-slate-200">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-white/10 px-6 py-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            SuperARITA <span className="text-cyan-400">·</span> Gemelo Digital
          </h1>
          <p className="text-xs text-slate-500">
            rust-superarita-sidecar :8096 — física QDD + métricas ByeBut reales
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              sidecarUp === null
                ? 'bg-slate-700/50 text-slate-400'
                : sidecarUp
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-red-500/15 text-red-300'
            }`}
          >
            {sidecarUp === null ? 'conectando…' : sidecarUp ? 'sidecar UP' : 'sidecar DOWN'}
          </span>
          {bb && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                bb.health_gate === 'HEALTHY'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-red-500/15 text-red-300'
              }`}
            >
              {bb.health_gate}
            </span>
          )}
        </div>
      </header>

      {/* Contenido */}
      <div className="grid flex-1 grid-cols-12 gap-4 overflow-hidden p-4">
        {/* Columna izquierda: viewport 3D + escena/acciones */}
        <section className="col-span-4 flex min-h-0 flex-col gap-4">
          <div className="h-[52vh] min-h-[300px]">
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
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Escena
              </h2>
              {scene ? (
                <dl className="space-y-1.5 text-sm">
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

              <div className="mt-4 grid grid-cols-3 gap-2">
                {ACTIONS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAction(a)}
                    disabled={busy !== null}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                      scene?.action === a
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                    } disabled:opacity-40`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Pruebas físicas
              </h2>
              <div className="flex gap-2">
                <button
                  onClick={runJumpTest}
                  disabled={busy !== null}
                  className="flex-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-xs text-slate-300 hover:border-white/25 disabled:opacity-40"
                >
                  Jump test
                </button>
                <button
                  onClick={runClimb}
                  disabled={busy !== null}
                  className="flex-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-xs text-slate-300 hover:border-white/25 disabled:opacity-40"
                >
                  Climb metrics
                </button>
              </div>
              {jumpTest && (
                <pre className="mt-3 max-h-40 overflow-auto rounded-md bg-black/40 p-2 text-[10px] text-slate-400">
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
            </div>
          </div>
        </section>

        {/* Columna central: telemetría */}
        <section className="col-span-5 flex flex-col gap-4 overflow-y-auto">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Telemetría del modelo QDD
            </h2>
            {telemetry ? (
              <>
                <p className="mb-3 text-[11px] leading-snug text-slate-500">
                  Valores calculados del modelo, no lecturas físicas. Telemetría:{' '}
                  {sourceLabel(telemetrySources?.robot_telemetry)} · Sensores físicos:{' '}
                  {sourceLabel(telemetrySources?.physical_sensors)}.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Metric
                    label="Peso efectivo"
                    value={telemetry.effective_weight_kg.toFixed(1)}
                    unit="kg"
                  />
                  <Metric label="COM altura" value={telemetry.com_height_m.toFixed(2)} unit="m" />
                  <Metric
                    label="COM % altura"
                    value={telemetry.com_pct_height.toFixed(1)}
                    unit="%"
                  />
                  <Metric
                    label="Torque rotor"
                    value={telemetry.rotor_torque_nm.toFixed(1)}
                    unit="N·m"
                  />
                  <Metric
                    label="Torque/kg"
                    value={telemetry.torque_density_nm_kg.toFixed(2)}
                    unit="N·m/kg"
                  />
                  <Metric
                    label="Potencia"
                    value={telemetry.instant_power_w.toFixed(0)}
                    unit="W"
                    accent
                  />
                  <Metric
                    label="Energía disp."
                    value={telemetry.available_energy_wh.toFixed(0)}
                    unit="Wh"
                  />
                  <Metric label="Autonomía" value={telemetry.autonomy_min.toFixed(0)} unit="min" />
                  <Metric
                    label="Temp. máx joint"
                    value={telemetry.max_joint_temp_c.toFixed(1)}
                    unit="°C"
                  />
                </div>
                <h3 className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Articulaciones
                </h3>
                <div className="space-y-1.5">
                  {telemetry.joints.map((j) => (
                    <div key={j.id} className="flex items-center gap-2 text-xs">
                      <span className="w-28 truncate text-slate-400">{j.label}</span>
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
                      <span className="w-16 text-right font-mono text-slate-400">
                        {j.temp_c.toFixed(0)}°C · {j.torque_nm.toFixed(0)}N·m
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Sin telemetría.</p>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Salud del stack ByeBut
            </h2>
            {bb ? (
              <>
                <p className="mb-3 text-[11px] leading-snug text-slate-500">
                  Salud medida en vivo: {sourceLabel(telemetrySources?.stack_health)}. Oráculo de
                  calibración: {sourceLabel(telemetrySources?.calibration_oracle)}.
                </p>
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
                  <Metric label="Sweep" value={bb.sidecar_sweep_ms?.toFixed(0) ?? '—'} unit="ms" />
                  <Metric
                    label="p50 latencia"
                    value={bb.sidecar_p50_ms?.toFixed(1) ?? '—'}
                    unit="ms"
                  />
                  <Metric label="Skew" value={bb.sidecar_skew_ms?.toFixed(1) ?? '—'} unit="ms" />
                  <Metric label="Oráculo Brier" value={bb.oracle.brier_score?.toFixed(4) ?? '—'} />
                  <Metric label="Oráculo ECE" value={bb.oracle.ece?.toFixed(4) ?? '—'} />
                  <Metric
                    label="Muestras"
                    value={bb.oracle.samples?.toLocaleString('es-UY') ?? '—'}
                  />
                  <Metric
                    label="Drift"
                    value={bb.oracle.drift_status ?? 'Sin datos'}
                    accent={bb.oracle.drift_status === 'STABLE'}
                  />
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Sin métricas del stack.</p>
            )}
            {bb && bb.active_faults.length > 0 && (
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
          </div>

          {/* Entorno físico: terreno + gravedad + gait → evaluación y optimización */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Entorno físico
            </h2>
            <p className="mb-3 text-[11px] leading-snug text-slate-500">
              Evaluación simulada; la cobertura de cámara se estima desde la configuración. No hay
              sensores físicos conectados.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-500">
                Terreno
                <select
                  value={envTerrain}
                  onChange={(e) => setEnvTerrain(e.target.value)}
                  className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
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
                  className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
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
                  className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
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
                    className="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-slate-200"
                  />
                </label>
              )}
            </div>
            {currentTerrain?.notes && (
              <p className="mt-2 text-[11px] leading-snug text-slate-500">{currentTerrain.notes}</p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                onClick={evaluateEnv}
                disabled={envBusy}
                className="flex-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-40"
              >
                Evaluar diseño
              </button>
              <button
                onClick={runOptimize}
                disabled={envBusy}
                className="flex-1 rounded-md border border-violet-500/40 bg-violet-500/10 px-2 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-500/20 disabled:opacity-40"
              >
                Optimizar (13k configs)
              </button>
            </div>

            {envEval && (
              <div className="mt-3 space-y-2">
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
                      envEval.apparent_weight_n != null ? envEval.apparent_weight_n.toFixed(0) : '—'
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
              <div className="mt-3 rounded-md border border-violet-500/30 bg-violet-500/5 p-2">
                <div className="mb-1 text-[10px] font-semibold uppercase text-violet-300">
                  Optimización · {optResult.evaluated.toLocaleString('es-UY')} evaluados ·{' '}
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
                      {optResult.winner.design.thrusters ? ' + thrusters' : ''} · peor autonomía{' '}
                      {optResult.winner.worst_autonomy_min.toFixed(0)} min · peor estabilidad{' '}
                      {optResult.winner.worst_stability.toFixed(2)}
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
          </div>
        </section>

        {/* Columna derecha: sugerencias predictivas */}
        <section className="col-span-4 flex flex-col gap-3 overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sugerencias predictivas
            </h2>
            {suggestions && (
              <span className="text-[10px] text-slate-500">
                {new Date(suggestions.timestamp).toLocaleTimeString('es-UY')}
              </span>
            )}
          </div>
          {suggestions && (
            <p className="text-[10px] leading-snug text-slate-500">
              Fuentes: modelo {sourceLabel(suggestions.measurement_sources?.robot_telemetry)} ·
              stack {sourceLabel(suggestions.measurement_sources?.stack_health)} · oráculo{' '}
              {sourceLabel(suggestions.measurement_sources?.calibration_oracle)}.
            </p>
          )}
          {suggestions && suggestions.suggestions.length === 0 && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
              Todo en orden — ninguna métrica supera los umbrales actuales.
            </div>
          )}
          {suggestions?.suggestions.map((s) => (
            <article
              key={s.id}
              className={`rounded-xl border p-3 ${PRIORITY_STYLE[s.priority] ?? 'border-white/10 bg-white/[0.02] text-slate-300'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-medium">{s.title}</h3>
                <span className="rounded bg-black/30 px-1.5 py-0.5 text-[9px] uppercase tracking-wider opacity-80">
                  {s.priority}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed opacity-90">{s.description}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {s.metrics_basis.map((m) => (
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
        </section>
      </div>
    </div>
  );
}
