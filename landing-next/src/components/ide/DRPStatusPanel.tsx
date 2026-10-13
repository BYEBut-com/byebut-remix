'use client';

/**
 * DRPStatusPanel
 *
 * Displays the live health state of the DRP subsystem.
 * Data comes from useDRPStatus (30s polling + visibility-pause).
 *
 * Visual language mirrors the IDEDashboard dark theme:
 *  - bg-slate-900/50, border-slate-700/50, rounded-xl
 *  - No external icon library — inline SVG following IDEDashboard pattern
 */

import { formatDistanceToNow } from 'date-fns';
import { useDRPStatus } from '@/hooks/useDRPStatus';
import type { DRPHealthLevel } from '@/types/drp';

// ── Inline SVG icons ──────────────────────────────────────────────────────────

interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const RefreshIcon = ({ size = 12, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </svg>
);

const AlertIcon = ({ size = 14, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const CheckIcon = ({ size = 12, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <path d="m9 11 3 3L22 4" />
  </svg>
);

const XIcon = ({ size = 12, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

// ── Helpers ───────────────────────────────────────────────────────────────────

function getHealthConfig(level: DRPHealthLevel): {
  dot: string;
  badge: string;
  label: string;
} {
  switch (level) {
    case 'Nominal':
      return {
        dot: 'bg-emerald-400',
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-700/50',
        label: 'Nominal',
      };
    case 'Warning':
      return {
        dot: 'bg-amber-400',
        badge: 'bg-amber-500/20 text-amber-300 border-amber-700/50',
        label: 'Warning',
      };
    case 'Critical':
      return {
        dot: 'bg-orange-500',
        badge: 'bg-orange-500/20 text-orange-300 border-orange-700/50',
        label: 'Critical',
      };
    case 'DisasterRecovery':
      return {
        dot: 'bg-red-500',
        badge: 'bg-red-500/20 text-red-300 border-red-700/50',
        label: 'Disaster Recovery',
      };
  }
}

/** Scale failure_count (0-15+) to a 0-100 percentage for the progress bar */
function failureLoadPercent(failureCount: number): number {
  return Math.min(100, (failureCount / 15) * 100);
}

/** Scale estimated_recovery_minutes (0-15+) to 0-100 */
function recoveryEtaPercent(minutes: number): number {
  return Math.min(100, (minutes / 15) * 100);
}

function progressBarColor(percent: number): string {
  if (percent < 70) return 'bg-emerald-500';
  if (percent <= 85) return 'bg-amber-500';
  return 'bg-red-500';
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function DRPStatusPanelSkeleton() {
  return (
    <div
      data-testid="drp-status-panel"
      className="rounded-xl border border-slate-700/50 bg-slate-900/50 p-4"
      aria-busy="true"
      aria-label="Cargando estado DRP"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="h-4 w-32 animate-pulse rounded bg-slate-700" />
        <div className="h-5 w-16 animate-pulse rounded-full bg-slate-700" />
      </div>
      <div className="space-y-3">
        <div className="h-3 w-full animate-pulse rounded bg-slate-700" />
        <div className="h-3 w-5/6 animate-pulse rounded bg-slate-700" />
        <div className="h-3 w-4/6 animate-pulse rounded bg-slate-700" />
        <div className="h-3 w-3/6 animate-pulse rounded bg-slate-700" />
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export const DRPStatusPanel = () => {
  const { status, loading, error, lastUpdate, refresh } = useDRPStatus();

  if (loading) {
    return <DRPStatusPanelSkeleton />;
  }

  if (error) {
    return (
      <div
        data-testid="drp-status-panel"
        className="rounded-xl border border-red-800/60 bg-red-950/20 p-4"
        role="alert"
      >
        <div className="flex items-center gap-2 mb-2">
          <AlertIcon size={14} className="text-red-400 shrink-0" />
          <span className="text-xs font-semibold text-red-300">Error al obtener estado DRP</span>
        </div>
        <p className="text-[11px] text-red-400/80 mb-3">{error}</p>
        <button
          onClick={refresh}
          className="flex items-center gap-1.5 rounded-md bg-red-900/40 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-800/40 transition-colors border border-red-800/60"
        >
          <RefreshIcon size={11} className="text-red-300" />
          Reintentar
        </button>
      </div>
    );
  }

  if (!status) return null;

  const healthConfig = getHealthConfig(status.health_level);
  const failureLoad = failureLoadPercent(status.failure_count);
  const recoveryEta = recoveryEtaPercent(status.estimated_recovery_minutes);

  return (
    <div
      data-testid="drp-status-panel"
      className="rounded-lg border border-slate-700/50 bg-slate-900/50 p-3 hover:border-slate-600/60 transition-colors"
    >
      {/* ── Header ── */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${healthConfig.dot} shrink-0`}
            aria-hidden="true"
          />
          <span className="text-[11px] font-semibold text-slate-200">System Health</span>
        </div>
        <span
          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${healthConfig.badge}`}
        >
          {healthConfig.label}
        </span>
      </div>

      {/* ── Metrics grid ── */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {/* Failure Load */}
        <div>
          <div className="mb-0.5 flex items-center justify-between text-[9px]">
            <span className="text-slate-400">Failure Load</span>
            <span className="font-mono text-slate-300">{status.failure_count} failures</span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${progressBarColor(failureLoad)}`}
              style={{ width: `${failureLoad}%` }}
              role="progressbar"
              aria-valuenow={failureLoad}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Failure load: ${status.failure_count}`}
            />
          </div>
        </div>

        {/* Recovery ETA */}
        <div>
          <div className="mb-1 flex items-center justify-between text-[10px]">
            <span className="text-slate-400">Recovery ETA</span>
            <span className="font-mono text-slate-300">
              {status.estimated_recovery_minutes === 0
                ? 'none'
                : `${status.estimated_recovery_minutes}m`}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${progressBarColor(recoveryEta)}`}
              style={{ width: `${recoveryEta}%` }}
              role="progressbar"
              aria-valuenow={recoveryEta}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Recovery ETA: ${status.estimated_recovery_minutes} minutes`}
            />
          </div>
        </div>

        {/* Current Phase */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-slate-400">Phase:</span>
          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            {status.current_phase}
          </span>
          {status.local_mode_active && (
            <span className="rounded bg-amber-900/40 px-1.5 py-0.5 text-[9px] font-medium text-amber-300 border border-amber-800/50">
              LOCAL MODE
            </span>
          )}
        </div>
      </div>

      {/* ── Service status rows ── */}
      <div className="mt-3 space-y-1.5 border-t border-slate-800/60 pt-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Smoke Tests</span>
          {status.smoke_passed ? (
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <CheckIcon size={11} className="text-emerald-400" />
              Passed
            </span>
          ) : (
            <span className="flex items-center gap-1 text-red-400 font-medium">
              <XIcon size={11} className="text-red-400" />
              Failed
            </span>
          )}
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Core Tests</span>
          {status.core_passed ? (
            <span className="flex items-center gap-1 text-emerald-400 font-medium">
              <CheckIcon size={11} className="text-emerald-400" />
              Passed
            </span>
          ) : (
            <span className="flex items-center gap-1 text-red-400 font-medium">
              <XIcon size={11} className="text-red-400" />
              Failed
            </span>
          )}
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="mt-3 flex items-center justify-between border-t border-slate-800/60 pt-2.5">
        <span className="text-[10px] text-slate-600">Auto-refreshes every 30s</span>
        <div className="flex items-center gap-1.5">
          {lastUpdate && (
            <span className="text-[10px] text-slate-500">
              {formatDistanceToNow(lastUpdate, { addSuffix: true })}
            </span>
          )}
          <button
            onClick={refresh}
            className="rounded p-0.5 text-slate-500 hover:text-slate-300 hover:bg-slate-800 transition-colors"
            title="Actualizar ahora"
            aria-label="Actualizar estado DRP"
          >
            <RefreshIcon size={11} />
          </button>
        </div>
      </div>
    </div>
  );
};
