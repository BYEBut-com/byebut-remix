/**
 * DeviceEnforcementIndicator.tsx
 *
 * UI badge that shows the current enforcement state of a device.
 * Option D — signal + accountability. No OS-level block, transparently documented.
 *
 * States:
 *   active       — green: device is active, no curfew
 *   curfew_soon  — yellow: curfew starts within 30 minutes
 *   paused       — red: parent has paused the device
 *   curfew_active— red: curfew window is active
 *   offline      — gray: no heartbeat in > 5 min
 *   unknown      — dark gray: no data yet
 *   error        — red outline: failed to fetch status
 */

import { useState, useEffect, useRef } from 'react';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  ShieldOff,
  Clock,
  WifiOff,
  AlertTriangle,
  Loader2,
  Info,
} from 'lucide-react';
import { devicesApi } from '../lib/api';
import type { DeviceEnforcementStatus } from '../lib/api';

export type EnforcementIndicatorStatus =
  | 'active'
  | 'curfew_soon'
  | 'paused'
  | 'curfew_active'
  | 'offline'
  | 'unknown'
  | 'error';

interface DeviceEnforcementIndicatorProps {
  deviceId: string;
  /** Polling interval in ms (default 30000) */
  pollIntervalMs?: number;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Optional callback with parsed status */
  onStatusChange?: (status: EnforcementIndicatorStatus) => void;
}

export function getEnforcementStatus(
  enforcement: DeviceEnforcementStatus | null,
  error: string | null
): { status: EnforcementIndicatorStatus; label: string; description: string } {
  if (error) {
    return { status: 'error', label: 'Error', description: error };
  }
  if (!enforcement) {
    return { status: 'unknown', label: 'Sin datos', description: 'No se pudo obtener el estado de enforcement' };
  }

  // Offline: no heartbeat in > 5 minutes (300s)
  if (enforcement.last_seen_at) {
    const lastSeen = new Date(enforcement.last_seen_at).getTime();
    const now = Date.now();
    if (now - lastSeen > 5 * 60 * 1000) {
      return {
        status: 'offline',
        label: 'Desconectado',
        description: `Sin señal desde ${new Date(enforcement.last_seen_at).toLocaleTimeString()}`,
      };
    }
  }

  // Paused by parent — highest priority
  if (enforcement.is_paused) {
    return {
      status: 'paused',
      label: 'Pausado',
      description: 'Internet pausado por el padre',
    };
  }

  // Curfew active
  if (enforcement.curfew_active) {
    return {
      status: 'curfew_active',
      label: 'Curfew activo',
      description: `Ventana de restricción (${enforcement.curfew_start} – ${enforcement.curfew_end})`,
    };
  }

  // Curfew soon: within 30 minutes
  const [curfewHour, curfewMin] = enforcement.curfew_start.split(':').map(Number);
  const curfewMinutes = curfewHour * 60 + curfewMin;
  const [currentHour, currentMin] = enforcement.current_time.split(':').map(Number);
  const currentMinutes = currentHour * 60 + currentMin;
  const minutesUntilCurfew = curfewMinutes - currentMinutes;

  if (minutesUntilCurfew > 0 && minutesUntilCurfew <= 30) {
    return {
      status: 'curfew_soon',
      label: 'Curfew próximo',
      description: `Comienza en ${minutesUntilCurfew} min (${enforcement.curfew_start})`,
    };
  }

  // Active — everything is normal
  return {
    status: 'active',
    label: 'Activo',
    description: `Sin restricciones activas — señalización solamente (${enforcement.enforcement_type})`,
  };
}

const statusConfig: Record<
  EnforcementIndicatorStatus,
  { bg: string; border: string; text: string; icon: typeof Shield }
> = {
  active: {
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    text: 'text-emerald-400',
    icon: ShieldCheck,
  },
  curfew_soon: {
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    text: 'text-amber-400',
    icon: Clock,
  },
  paused: {
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    text: 'text-red-400',
    icon: ShieldOff,
  },
  curfew_active: {
    bg: 'bg-red-500/15',
    border: 'border-red-500/40',
    text: 'text-red-400',
    icon: ShieldAlert,
  },
  offline: {
    bg: 'bg-slate-500/10',
    border: 'border-slate-500/30',
    text: 'text-slate-400',
    icon: WifiOff,
  },
  unknown: {
    bg: 'bg-slate-800/50',
    border: 'border-slate-700',
    text: 'text-slate-500',
    icon: Shield,
  },
  error: {
    bg: 'bg-red-950/20',
    border: 'border-red-500/20',
    text: 'text-red-400',
    icon: AlertTriangle,
  },
};

export default function DeviceEnforcementIndicator({
  deviceId,
  pollIntervalMs = 30000,
  size = 'sm',
  onStatusChange,
}: DeviceEnforcementIndicatorProps) {
  const [enforcement, setEnforcement] = useState<DeviceEnforcementStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchStatus = async () => {
    try {
      const res = await devicesApi.enforcementStatus(deviceId);
      if (!mountedRef.current) return;

      if (res.error || res.status >= 400) {
        setError(res.error || 'Error al obtener estado');
        setEnforcement(null);
        return;
      }

      setEnforcement(res.data);
      setError(null);

      // Notify parent
      if (onStatusChange && res.data) {
        const { status } = getEnforcementStatus(res.data, null);
        onStatusChange(status);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    fetchStatus();

    // Poll on interval
    intervalRef.current = setInterval(fetchStatus, pollIntervalMs);

    return () => {
      mountedRef.current = false;
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [deviceId, pollIntervalMs]);

  const { status, label, description } = getEnforcementStatus(enforcement, error);
  const config = statusConfig[status];
  const Icon = config.icon;

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-[10px] gap-1',
    md: 'px-2.5 py-1 text-xs gap-1.5',
    lg: 'px-3 py-1.5 text-sm gap-2',
  };

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  };

  return (
    <div className="group relative inline-flex">
      {/* Main badge */}
      <div
        className={`inline-flex items-center rounded-full border font-semibold ${config.bg} ${config.border} ${config.text} ${sizeClasses[size]} transition-all`}
        title={description}
      >
        {loading ? (
          <Loader2 className={`${iconSizes[size]} animate-spin`} />
        ) : (
          <Icon className={iconSizes[size]} />
        )}
        <span>{label}</span>
      </div>

      {/* Tooltip with full details */}
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-50">
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow-xl shadow-black/40 min-w-[220px]">
          <p className="text-xs font-bold text-white mb-1">{label}</p>
          <p className="text-[10px] text-slate-400 leading-relaxed">{description}</p>
          {enforcement && (
            <div className="mt-2 pt-2 border-t border-slate-800 space-y-1 text-[10px] text-slate-500">
              <p>Dispositivo: {enforcement.device_name}</p>
              <p>Hora actual: {enforcement.current_time}</p>
              <p>Curfew: {enforcement.curfew_start} – {enforcement.curfew_end}</p>
              {enforcement.next_curfew_at && (
                <p>Próximo curfew: {new Date(enforcement.next_curfew_at).toLocaleTimeString()}</p>
              )}
              {enforcement.last_seen_at && (
                <p>Última señal: {new Date(enforcement.last_seen_at).toLocaleTimeString()}</p>
              )}
              <p className="text-slate-600 italic">Tipo: {enforcement.enforcement_type}</p>
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-slate-800">
            <p className="text-[9px] text-slate-600 flex items-start gap-1">
              <Info className="w-2.5 h-2.5 shrink-0 mt-0.5" />
              Sin bloqueo real — el agente en el dispositivo del menor (próximamente)
            </p>
          </div>
        </div>
        <div className="w-2 h-2 bg-slate-900 border-r border-b border-slate-700 rotate-45 -mt-1 mx-auto" />
      </div>
    </div>
  );
}

