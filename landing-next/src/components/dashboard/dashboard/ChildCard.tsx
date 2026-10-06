// Performance optimization applied: Optimize maintainability
// Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

import {
  ShieldCheck,
  ShieldOff,
  Wifi,
  WifiOff,
  AlertTriangle,
  Clock,
  Pause,
  Play,
  Loader2,
  Brain,
} from 'lucide-react';
import { FamilyChild } from '@/types/dashboard';

// Constants
const HEARTBEAT_ACTIVE_THRESHOLD = 60;
const HEARTBEAT_WARNING_THRESHOLD = 180;
const HEARTBEAT_CRITICAL_THRESHOLD = 300;
const PROGRESS_MAX = 100;
const DEFAULT_SCREEN_TIME_LIMIT = 0;

interface ChildCardProps {
  child: FamilyChild;
  formatMinutes: (m: number) => string;
  formatTimeAgo: (s: number) => string;
  isPausing: boolean;
  onToggleStatus: () => void;
  isHovered?: boolean;
  onHover?: () => void;
  onLeave?: () => void;
  swarmDecisionExplanation?: string;
}

export default function ChildCard({
  child,
  formatMinutes,
  formatTimeAgo,
  isPausing,
  onToggleStatus,
  isHovered = false,
  onHover = () => {},
  onLeave = () => {},
  swarmDecisionExplanation,
}: ChildCardProps) {
  const isOverLimit =
    child.screenTimeLimit !== undefined &&
    child.screenTimeLimit !== null &&
    child.screenTimeToday !== undefined &&
    child.screenTimeToday !== null &&
    child.screenTimeLimit > DEFAULT_SCREEN_TIME_LIMIT &&
    child.screenTimeToday >= child.screenTimeLimit;
  const progressPct =
    child.screenTimeLimit !== undefined &&
    child.screenTimeLimit !== null &&
    child.screenTimeLimit > DEFAULT_SCREEN_TIME_LIMIT &&
    child.screenTimeToday !== undefined &&
    child.screenTimeToday !== null
      ? Math.min(
          PROGRESS_MAX,
          Math.round((child.screenTimeToday / child.screenTimeLimit) * PROGRESS_MAX)
        )
      : 0;
  const hasScreenTimeData =
    child.screenTimeToday !== undefined &&
    child.screenTimeToday !== null &&
    child.screenTimeLimit !== undefined &&
    child.screenTimeLimit !== null;

  const isLocked = child.enforcementStatus === 'disabled';
  const isUnlocked = child.enforcementStatus === 'active';
  const isPending = child.enforcementStatus === 'pending';

  const lastHeartbeatTime = child.lastSeenAt ? new Date(child.lastSeenAt).getTime() : null;
  const now = Date.now();
  const secondsSinceHeartbeat = lastHeartbeatTime
    ? Math.floor((now - lastHeartbeatTime) / 1000)
    : null;

  let heartbeatStatus: 'active' | 'warning' | 'critical' | 'offline' | 'none';
  if (lastHeartbeatTime === null || secondsSinceHeartbeat === null) {
    heartbeatStatus = 'none';
  } else if (secondsSinceHeartbeat < HEARTBEAT_ACTIVE_THRESHOLD) {
    heartbeatStatus = 'active';
  } else if (secondsSinceHeartbeat < HEARTBEAT_WARNING_THRESHOLD) {
    heartbeatStatus = 'warning';
  } else if (secondsSinceHeartbeat < 300) {
    // 5 minutes
    heartbeatStatus = 'critical';
  } else {
    heartbeatStatus = 'offline';
  }

  // Determine actual status for UI
  let actualStatus: 'disabled' | 'active' | 'heartbeat_lost';
  if (heartbeatStatus === 'offline' || heartbeatStatus === 'none') {
    actualStatus = 'heartbeat_lost';
  } else if (isLocked) {
    actualStatus = 'disabled';
  } else {
    actualStatus = 'active';
  }

  const statusConfig = {
    disabled: {
      bg: 'bg-red-500/10',
      border: 'border-red-500/30',
      text: 'text-red-400',
      icon: ShieldOff,
      label: 'Bloqueado',
    },
    active: {
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/30',
      text: 'text-emerald-400',
      icon: ShieldCheck,
      label: 'Desbloqueado',
    },
    heartbeat_lost: {
      bg: 'bg-slate-500/10',
      border: 'border-slate-500/30',
      text: 'text-slate-400',
      icon: WifiOff,
      label: 'Sin señal',
    },
  };

  // Heartbeat status indicator (more granular)
  const heartbeatConfig = {
    active: {
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/30',
      text: 'text-emerald-400',
      icon: Wifi,
      label: 'Conectado',
    },
    warning: {
      bg: 'bg-amber-500/10',
      border: 'border-amber-500/30',
      text: 'text-amber-400',
      icon: AlertTriangle,
      label: 'Inestable',
    },
    critical: {
      bg: 'bg-orange-500/10',
      border: 'border-orange-500/30',
      text: 'text-orange-400',
      icon: AlertTriangle,
      label: 'Crítico',
    },
    offline: {
      bg: 'bg-red-500/10',
      border: 'border-red-500/30',
      text: 'text-red-400',
      icon: WifiOff,
      label: 'Desconectado',
    },
    none: {
      bg: 'bg-slate-500/10',
      border: 'border-slate-500/30',
      text: 'text-slate-400',
      icon: WifiOff,
      label: 'Sin datos',
    },
  };

  const config = statusConfig[actualStatus];
  const StatusIcon = config.icon;

  // Skeleton/transition state
  if (child.isTransitioning) {
    return (
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4 relative overflow-hidden">
        <div className="animate-pulse space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-800 animate-pulse" />
              <div className="space-y-2">
                <div className="h-4 w-32 bg-slate-800 rounded animate-pulse" />
                <div className="h-3 w-24 bg-slate-800 rounded animate-pulse" />
              </div>
            </div>
            <div className="h-8 w-20 bg-slate-800 rounded-lg animate-pulse" />
          </div>
          <div className="h-2 w-full bg-slate-800 rounded-full animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`bg-slate-900/60 border border-slate-800 hover:border-slate-700 rounded-2xl p-6 transition-all space-y-4 relative overflow-hidden group ${isHovered ? 'scale-105 shadow-xl shadow-teal-500/20 border-teal-600/50' : ''}`}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
    >
      {/* Shimmer effect on hover */}
      {isHovered && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-teal-500/10 to-transparent animate-shimmer" />
      )}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-white">
            {child.name?.charAt(0) || child.child_name?.charAt(0) || '?'}
          </div>
          <div>
            <h3 className="font-bold text-white text-base">
              {child.name || child.child_name || 'Dispositivo'}
            </h3>
            <p className="text-xs text-slate-400">{child.device}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Heartbeat status indicator (more granular) */}
          {heartbeatStatus !== 'active' && (
            <div
              className={`px-2 py-0.5 rounded-full border ${heartbeatConfig[heartbeatStatus].bg} ${heartbeatConfig[heartbeatStatus].border} ${heartbeatConfig[heartbeatStatus].text} text-[10px] font-bold flex items-center gap-1`}
            >
              {(() => {
                const HeartbeatIcon = heartbeatConfig[heartbeatStatus].icon;
                return <HeartbeatIcon className="w-3 h-3" />;
              })()}
              {heartbeatConfig[heartbeatStatus].label}
            </div>
          )}

          {/* Real enforcement status indicator */}
          <div
            className={`px-2 py-0.5 rounded-full border ${config.bg} ${config.border} ${config.text} text-[10px] font-bold flex items-center gap-1`}
          >
            <StatusIcon className="w-3 h-3" />
            {config.label}
          </div>

          {/* Resume button only enabled when device is actually locked */}
          <button
            onClick={onToggleStatus}
            disabled={isPausing || actualStatus !== 'disabled'}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              actualStatus === 'disabled'
                ? 'bg-teal-600/20 text-teal-400 border border-teal-600/30 hover:bg-teal-600/30'
                : 'bg-slate-800 text-slate-500 border border-slate-700'
            }`}
            title={
              actualStatus !== 'disabled'
                ? 'Solo disponible cuando el dispositivo está bloqueado'
                : ''
            }
          >
            {isPausing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-teal-400" /> Aplicando...
              </>
            ) : actualStatus === 'disabled' ? (
              <>
                <Play className="w-3.5 h-3.5" /> Reanudar
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" /> Pausar
              </>
            )}
          </button>
        </div>
      </div>

      {/* Swarm decision explanation when locked */}
      {actualStatus === 'disabled' && swarmDecisionExplanation && (
        <div className="bg-orange-950/30 border border-orange-500/30 rounded-xl p-3 space-y-2 animate-fadeIn">
          <div className="flex items-center gap-2 text-orange-400 text-xs font-bold">
            <Brain className="w-3.5 h-3.5" />
            Decisión del Swarm
          </div>
          <p className="text-xs text-orange-200/80 leading-relaxed">{swarmDecisionExplanation}</p>
        </div>
      )}

      {/* Last heartbeat info - enhanced */}
      {child.lastSeenAt && (
        <div
          className={`flex items-center gap-2 text-[10px] ${heartbeatConfig[heartbeatStatus].text}`}
        >
          <Clock className="w-3 h-3" />
          <span>
            Último heartbeat: {new Date(child.lastSeenAt).toLocaleString()}
            {secondsSinceHeartbeat !== null && (
              <span className="ml-1">({formatTimeAgo(secondsSinceHeartbeat)})</span>
            )}
          </span>
        </div>
      )}

      {/* Screen Time Progress */}
      <div className="space-y-2">
        {hasScreenTimeData ? (
          <>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400 font-medium">Uso diario</span>
              <span className={`font-bold ${isOverLimit ? 'text-red-400' : 'text-slate-200'}`}>
                {formatMinutes(child.screenTimeToday!)} / {formatMinutes(child.screenTimeLimit!)}
              </span>
            </div>
            <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  isOverLimit
                    ? 'bg-orange-500'
                    : progressPct > 80
                      ? 'bg-orange-400'
                      : 'bg-gradient-to-r from-teal-600 to-teal-500'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">Uso diario</span>
            <span className="text-amber-400/80 font-medium text-[10px]">
              Screen time tracking en desarrollo
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
