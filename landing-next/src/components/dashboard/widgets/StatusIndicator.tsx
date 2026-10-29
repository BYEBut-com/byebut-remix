'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw } from 'lucide-react';

export type ServiceStatus = 'online' | 'degraded' | 'offline' | 'connecting';

export interface StatusIndicatorProps {
  name: string;
  status: ServiceStatus;
  latencyMs?: number;
  port?: number;
  compact?: boolean;
}

export function StatusIndicator({
  name,
  status,
  latencyMs,
  port,
  compact = false,
}: StatusIndicatorProps) {
  const config = {
    online: {
      color: 'bg-emerald-500',
      text: 'text-emerald-400',
      border: 'border-emerald-500/20',
      label: 'Operativo',
      icon: CheckCircle2,
    },
    degraded: {
      color: 'bg-amber-500',
      text: 'text-amber-400',
      border: 'border-amber-500/20',
      label: 'Degradado',
      icon: AlertTriangle,
    },
    offline: {
      color: 'bg-rose-500',
      text: 'text-rose-400',
      border: 'border-rose-500/20',
      label: 'Desconectado',
      icon: XCircle,
    },
    connecting: {
      color: 'bg-cyan-500',
      text: 'text-cyan-400',
      border: 'border-cyan-500/20',
      label: 'Conectando',
      icon: RefreshCw,
    },
  }[status];

  if (compact) {
    return (
      <div
        className="flex items-center gap-1.5"
        title={`${name} (${port ? `:${port}` : ''}): ${config.label}`}
      >
        <span className={`w-2 h-2 rounded-full ${config.color} animate-pulse`} />
        <span className="text-xs font-mono text-slate-400">{name}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-900/60 border ${config.border}`}
    >
      <div className="flex items-center gap-2.5">
        <span
          className={`w-2.5 h-2.5 rounded-full ${config.color} ${status === 'online' ? 'shadow-sm shadow-emerald-500/50' : ''}`}
        />
        <div>
          <span className="text-xs font-semibold text-white block">{name}</span>
          {port && (
            <span className="text-[10px] font-mono text-slate-500 block">Puerto :{port}</span>
          )}
        </div>
      </div>
      <div className="text-right">
        <span className={`text-xs font-medium ${config.text} block`}>{config.label}</span>
        {latencyMs !== undefined && (
          <span className="text-[10px] font-mono text-slate-400">{latencyMs} ms</span>
        )}
      </div>
    </div>
  );
}
export default StatusIndicator;
