'use client';

import React, { useState, useEffect, useCallback } from 'react';

interface SentryStatusData {
  is_armed: boolean;
  state_label: string;
  protected_patterns: string[];
  blocked_attempts_count: number;
  recent_violations: Array<{ path: string; reason: string; timestamp_ms: number }>;
  timestamp_ms: number;
}

interface SecuritySentryBadgeProps {
  onStatusChange?: (isArmed: boolean) => void;
  className?: string;
  /** Icon-only variant: shield dot that opens the details dropdown (with kill-switch inside). */
  compact?: boolean;
}

export const SecuritySentryBadge: React.FC<SecuritySentryBadgeProps> = ({
  onStatusChange,
  className = '',
  compact = false,
}) => {
  const [status, setStatus] = useState<SentryStatusData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/agent/sentry/status');
      if (res.ok) {
        const data: SentryStatusData = await res.json();
        setStatus(data);
        setError(null);
        if (onStatusChange) {
          onStatusChange(data.is_armed);
        }
      }
    } catch {
      // Keep optimistic or silent on intermittent ping
    }
  }, [onStatusChange]);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const toggleKillSwitch = async () => {
    if (!status) return;
    const targetState = !status.is_armed;
    const confirmMessage = targetState
      ? '¿Deseás reactivar las modificaciones seguras de código (Armar Sentry)?'
      : '⚠️ ¿ACTIVAR KILL-SWITCH? Esto CONGELARÁ inmediatamente toda escritura o modificación en disco en el proyecto.';

    if (!window.confirm(confirmMessage)) return;

    setLoading(true);
    try {
      const res = await fetch('/api/agent/sentry/kill-switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          arm: targetState,
          reason: 'Manual toggle from Operator Cockpit UI',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.status) {
          setStatus(data.status);
          if (onStatusChange) {
            onStatusChange(data.status.is_armed);
          }
        }
      } else {
        setError('Error al comunicar con el Kill-Switch');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error de red con Sidecar';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const isArmed = status ? status.is_armed : true;

  const statusDot = (
    <span className="relative flex h-2.5 w-2.5">
      {isArmed ? (
        <>
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
        </>
      ) : (
        <>
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600"></span>
        </>
      )}
    </span>
  );

  return (
    <div className={`relative inline-flex items-center ${compact ? '' : 'gap-2'} ${className}`}>
      {compact ? (
        <button
          onClick={() => setShowDetails(!showDetails)}
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            showDetails
              ? 'bg-slate-800 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
          }`}
          title={
            isArmed
              ? 'Security Sentry: armado — click para detalles y kill-switch'
              : 'KILL-SWITCH activo — click para detalles'
          }
          aria-label="Security Sentry"
        >
          {statusDot}
        </button>
      ) : (
        /* Badge Button */
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/60 shadow-inner backdrop-blur-md">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="flex items-center gap-2 text-xs font-mono tracking-wider transition-colors hover:text-white"
            title="Ver detalles de seguridad del Centinela"
          >
            {statusDot}
            <span
              className={isArmed ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-bold'}
            >
              {isArmed ? 'SENTRY: ARMED' : 'KILL-SWITCH: FROZEN'}
            </span>
            {status && status.blocked_attempts_count > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] rounded bg-rose-500/20 text-rose-300 font-sans border border-rose-500/30">
                {status.blocked_attempts_count} bloqueos
              </span>
            )}
          </button>

          <span className="h-4 w-[1px] bg-slate-700 mx-0.5" />

          {/* Action Toggle */}
          <button
            onClick={toggleKillSwitch}
            disabled={loading}
            className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all duration-200 shadow-sm ${
              isArmed
                ? 'bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/60 hover:border-rose-600 active:scale-95'
                : 'bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-800/60 hover:border-emerald-600 active:scale-95'
            }`}
            title={
              isArmed
                ? 'Congelar persistencia y mutaciones en disco'
                : 'Reactivar operaciones seguras'
            }
          >
            {loading ? '...' : isArmed ? '🛑 KILL-SWITCH' : '🛡️ REACTIVAR'}
          </button>
        </div>
      )}

      {/* Details Dropdown Modal */}
      {showDetails && (
        <div className="absolute top-full right-0 mt-2 w-80 p-4 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl z-50 text-xs backdrop-blur-xl animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-base">🛡️</span>
              <span className="font-semibold text-white">Security Sentry Guard</span>
            </div>
            <button
              onClick={() => setShowDetails(false)}
              className="text-slate-400 hover:text-white text-xs px-1"
            >
              ✕
            </button>
          </div>

          <p className="text-slate-300 mb-3 leading-relaxed text-[11px]">
            Centinela local soberano en Rust (<code className="text-cyan-400">:8080</code>).
            Previene escrituras no autorizadas y congela el sistema ante anomalías.
          </p>

          {compact && (
            <button
              onClick={toggleKillSwitch}
              disabled={loading}
              className={`w-full mb-3 px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-all duration-200 border ${
                isArmed
                  ? 'bg-rose-950/70 hover:bg-rose-900 text-rose-300 border-rose-800/60'
                  : 'bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border-emerald-800/60'
              }`}
            >
              {loading ? '...' : isArmed ? '🛑 ACTIVAR KILL-SWITCH' : '🛡️ REACTIVAR SENTRY'}
            </button>
          )}

          <div className="space-y-2 mb-3 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/60 font-mono text-[10px]">
            <div className="flex justify-between">
              <span className="text-slate-400">Estado:</span>
              <span
                className={
                  isArmed ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'
                }
              >
                {status?.state_label || 'Consultando...'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Bloqueos totales:</span>
              <span className="text-cyan-300 font-semibold">
                {status?.blocked_attempts_count ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Snapshots automáticos:</span>
              <span className="text-emerald-400">Activo (.bak)</span>
            </div>
          </div>

          {status && status.recent_violations.length > 0 && (
            <div>
              <span className="text-slate-400 font-semibold block mb-1 text-[10px]">
                Últimos bloqueos registrados:
              </span>
              <div className="max-h-24 overflow-y-auto space-y-1 pr-1 font-mono text-[9px]">
                {status.recent_violations.map((v, i) => (
                  <div
                    key={i}
                    className="p-1 rounded bg-rose-950/40 border border-rose-900/40 text-rose-300"
                  >
                    <div className="truncate font-semibold">{v.path}</div>
                    <div className="text-slate-400 truncate">{v.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && <div className="mt-2 text-rose-400 text-[10px]">{error}</div>}
        </div>
      )}
    </div>
  );
};
