'use client';

/**
 * IDEPredictorBar — Barra de salud del Agente Predictor
 *
 * Se monta en el header del IDE (/ide) y muestra en tiempo real:
 * - Estado de conexion al Rust Sidecar
 * - Health Score global del sistema (0-100)
 * - Metricas biologicas: ATP mitocondrial, IgNAR del tiburon, tentaculos del pulpo
 * - Estado de los 5 loops de aprendizaje continuo
 * - Alertas proactivas dismissibles
 * - Boton de refresh manual
 *
 * Disenado para el tema oscuro #0B0F19 del IDE interno.
 */

import React, { useState } from 'react';
import {
  usePredictorStatus,
  type PredictorConnectionState,
  type PredictorAlert,
} from '@/hooks/usePredictorStatus';

// Spinning refresh icon using CSS
const RefreshIcon = ({ spinning }: { spinning: boolean }) => (
  <svg
    width={13}
    height={13}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={spinning ? 'animate-spin' : 'transition-transform hover:rotate-180 duration-300'}
  >
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </svg>
);

// ─── Sub-components ───────────────────────────────────────────────────────────

interface ConnectionDotProps {
  state: PredictorConnectionState;
}

function ConnectionDot({ state }: ConnectionDotProps) {
  const cfg = {
    connecting: { color: 'bg-yellow-400', pulse: true, label: 'Conectando' },
    online: { color: 'bg-emerald-400', pulse: false, label: 'Online' },
    degraded: { color: 'bg-amber-400', pulse: true, label: 'Degradado' },
    offline: { color: 'bg-red-500', pulse: false, label: 'Offline' },
  }[state];

  return (
    <span className="relative inline-flex items-center gap-1.5" title={cfg.label}>
      <span className={`w-2 h-2 rounded-full ${cfg.color} ${cfg.pulse ? 'animate-pulse' : ''}`} />
      <span className="text-[10px] font-mono text-slate-400">{cfg.label}</span>
    </span>
  );
}

interface HealthBarProps {
  score: number;
}

function HealthBar({ score }: HealthBarProps) {
  const isInitializing = score === 0;
  const color = isInitializing
    ? 'from-blue-600 to-indigo-500'
    : score >= 80
      ? 'from-emerald-500 to-emerald-400'
      : score >= 60
        ? 'from-amber-500 to-yellow-400'
        : 'from-red-600 to-red-400';

  return (
    <div
      className="flex items-center gap-1.5"
      title={isInitializing ? 'Calibrando sensores...' : `Health Score: ${score}%`}
    >
      <span className="text-[10px] text-slate-400 font-mono">SALUD</span>
      <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full w-full bg-gradient-to-r ${color} rounded-full origin-left transition-transform duration-700 ${isInitializing ? 'animate-pulse' : ''}`}
          style={{ transform: `scaleX(${isInitializing ? 0.35 : Math.max(score, 0) / 100})` }}
        />
      </div>
      <span
        className={`text-[11px] font-bold font-mono tabular-nums ${
          isInitializing
            ? 'text-blue-400'
            : score >= 80
              ? 'text-emerald-400'
              : score >= 60
                ? 'text-amber-400'
                : 'text-red-400'
        }`}
      >
        {isInitializing ? 'CALIB' : `${score}%`}
      </span>
    </div>
  );
}

interface BioMetricPillProps {
  icon: string;
  label: string;
  value: string | number;
  ok: boolean;
  title: string;
}

function BioMetricPill({ icon, label, value, ok, title }: BioMetricPillProps) {
  return (
    <span
      title={title}
      className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono cursor-default select-none transition-colors border ${
        ok
          ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
          : 'border-white/[0.06] bg-white/[0.03] text-slate-400'
      }`}
    >
      <span>{icon}</span>
      <span className="text-slate-500">{label}:</span>
      <span className={`font-semibold ${ok ? 'text-emerald-400' : 'text-slate-400'}`}>{value}</span>
    </span>
  );
}

interface LoopDotProps {
  name: string;
  emoji: string;
  active: boolean;
}

const LOOP_ICONS: Record<string, string> = {
  loop1: '🔄',
  loop2: '⚙️',
  loop3: '🌿',
  loop4: '🧠',
  loop5: '⭐',
};

function LoopDot({ name, emoji, active }: LoopDotProps) {
  const icon = LOOP_ICONS[emoji] ?? emoji;
  return (
    <span
      title={`Loop: ${name} — ${active ? 'Activo' : 'Inactivo'}`}
      className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] cursor-default transition-all ${
        active
          ? 'bg-emerald-500/20 ring-1 ring-emerald-500/60'
          : 'bg-slate-800 ring-1 ring-slate-700 opacity-40'
      }`}
    >
      {icon}
    </span>
  );
}

interface AlertBadgeProps {
  alerts: PredictorAlert[];
  onDismiss: (id: string) => void;
}

function AlertBadge({ alerts, onDismiss }: AlertBadgeProps) {
  const [open, setOpen] = useState(false);
  const visible = alerts.filter((a) => !a.dismissed);

  if (visible.length === 0) return null;

  const maxLevel = visible.some((a) => a.level === 'critical')
    ? 'critical'
    : visible.some((a) => a.level === 'warning')
      ? 'warning'
      : 'info';

  const badgeColor = {
    critical: 'bg-red-600 text-red-100',
    warning: 'bg-amber-500 text-amber-950',
    info: 'bg-blue-600 text-blue-100',
  }[maxLevel];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${badgeColor} hover:opacity-90 transition-opacity`}
        title="Ver alertas del predictor"
        aria-label={`Ver ${visible.length} alertas del predictor`}
      >
        ⚠ {visible.length}
      </button>

      {open && (
        <div
          className="absolute top-full right-0 mt-1 w-72 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl z-50 overflow-hidden"
          style={{ backdropFilter: 'blur(8px)' }}
        >
          <div className="px-3 py-2 border-b border-slate-700 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Alertas del Predictor</span>
            <button
              onClick={() => setOpen(false)}
              className="text-slate-400 hover:text-slate-200 text-xs"
              aria-label="Cerrar alertas del predictor"
            >
              ✕
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto">
            {visible.map((alert) => (
              <div
                key={alert.id}
                className="px-3 py-2 border-b border-slate-800 last:border-0 flex items-start gap-2"
              >
                <span className="mt-0.5 shrink-0">
                  {alert.level === 'critical' ? '🔴' : alert.level === 'warning' ? '🟡' : '🔵'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] text-slate-300 leading-snug">{alert.message}</p>
                  <p className="text-[10px] text-slate-600 mt-0.5 font-mono">
                    {alert.source} · {new Date(alert.timestamp).toLocaleTimeString()}
                  </p>
                </div>
                <button
                  onClick={() => onDismiss(alert.id)}
                  className="shrink-0 text-slate-600 hover:text-slate-400 text-xs mt-0.5"
                  title="Descartar"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface IDEPredictorBarProps {
  /** Callback cuando el usuario hace click en la barra para ir al panel de predicciones */
  onNavigateToPredictions?: () => void;
  /** Callback cuando detecta problemas criticos para navegar al panel de deuda tecnica */
  onNavigateToDebt?: () => void;
}

export function IDEPredictorBar({
  onNavigateToPredictions,
  onNavigateToDebt,
}: IDEPredictorBarProps) {
  const { status, refresh, dismissAlert } = usePredictorStatus();
  const {
    connectionState,
    healthScore,
    biologicalMetrics,
    learningLoops,
    alerts,
    activeModules,
    version,
  } = status;
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refresh();
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const activeLoops = learningLoops.filter((l) => l.active).length;
  const visibleAlerts = alerts.filter((a) => !a.dismissed);
  const hasCritical = visibleAlerts.some((a) => a.level === 'critical');

  return (
    <div
      className="flex items-center h-8 gap-2.5 px-3 bg-[#0C1020] border-b border-white/[0.07] select-none overflow-x-auto"
      style={{
        scrollbarWidth: 'none',
      }}
    >
      {/* Predictor label */}
      <button
        onClick={onNavigateToPredictions}
        className="flex items-center gap-1.5 shrink-0 hover:opacity-80 transition-opacity group"
        title="Ir al panel de predicciones"
        aria-label="Ir al panel de predicciones"
      >
        <span className="text-[10px] font-bold font-mono tracking-widest bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent uppercase group-hover:from-violet-300 group-hover:to-blue-300 transition-all">
          ◈ Predictor
        </span>
        {version && <span className="text-[9px] font-mono text-slate-700">{version}</span>}
      </button>

      <span className="text-slate-800/80 shrink-0 text-[10px]">│</span>

      {/* Connection state */}
      <ConnectionDot state={connectionState} />

      {connectionState !== 'offline' && (
        <>
          <span className="text-slate-800/80 shrink-0 text-[10px]">│</span>

          {/* Health bar */}
          <HealthBar score={healthScore} />

          <span className="text-slate-800/80 shrink-0 text-[10px]">│</span>

          {/* Biological metrics */}
          <div className="flex items-center gap-1.5 shrink-0">
            <BioMetricPill
              icon="⚡"
              label="ATP"
              value={`${biologicalMetrics.mitochondrialAtp}%`}
              ok={biologicalMetrics.mitochondrialAtp > 60}
              title="Mitocondrias: Energia del sistema"
            />
            <BioMetricPill
              icon="🦈"
              label="IgNAR"
              value={`${biologicalMetrics.sharkIgNarScore}%`}
              ok={biologicalMetrics.sharkIgNarScore > 60}
              title="Sistema inmune del tiburon: Salud del codigo"
            />
            <BioMetricPill
              icon="🐙"
              label="x"
              value={`${biologicalMetrics.octopusParallelism}/8`}
              ok={biologicalMetrics.octopusParallelism > 0}
              title="Pulpo: Sub-agentes en paralelo"
            />
          </div>

          <span className="text-slate-800/80 shrink-0 text-[10px]">│</span>

          {/* Learning loops */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[9px] text-slate-700 font-mono">LOOPS</span>
            {learningLoops.map((loop) => (
              <LoopDot key={loop.name} {...loop} />
            ))}
            <span className="text-[10px] font-mono text-slate-500">{activeLoops}/5</span>
          </div>

          <span className="text-slate-800/80 shrink-0 text-[10px]">│</span>

          {/* Modules count */}
          <span
            className="text-[10px] font-mono text-slate-500 shrink-0"
            title={`Modulos activos: ${activeModules.join(', ')}`}
          >
            {activeModules.length} <span className="text-slate-700">mods</span>
          </span>
        </>
      )}

      {/* Alerts */}
      {visibleAlerts.length > 0 && (
        <>
          <span className="text-slate-800 shrink-0">│</span>
          <AlertBadge alerts={alerts} onDismiss={dismissAlert} />
        </>
      )}

      {/* Critical debt shortcut */}
      {hasCritical && onNavigateToDebt && (
        <button
          onClick={onNavigateToDebt}
          className="shrink-0 text-[10px] font-mono text-red-400 hover:text-red-300 transition-colors underline underline-offset-2"
          title="Ver deuda tecnica critica"
          aria-label="Ver deuda técnica crítica detectada"
        >
          Ver deuda
        </button>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Last poll + refresh */}
      <div className="flex items-center gap-2 shrink-0">
        {status.lastPollAt && (
          <span className="text-[9px] font-mono text-slate-600 hidden sm:block">
            {new Date(status.lastPollAt).toLocaleTimeString()}
          </span>
        )}
        <button
          onClick={() => void handleRefresh()}
          disabled={isRefreshing}
          className="text-slate-500 hover:text-violet-400 transition-colors p-1 rounded hover:bg-violet-500/10"
          title="Refrescar estado del predictor"
          aria-label="Refrescar estado del predictor"
        >
          <RefreshIcon spinning={isRefreshing} />
        </button>
      </div>
    </div>
  );
}

export default IDEPredictorBar;
