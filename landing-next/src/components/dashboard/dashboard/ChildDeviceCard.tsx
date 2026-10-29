import { Pause, Play, RefreshCw, Clock, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import type { ChildDevice } from '@/lib/api';

interface ChildDeviceCardProps {
  device: ChildDevice;
  onPause: () => void;
  onResume: () => void;
  onForceReactivation?: () => void;
  screenTimeData?: { total_minutes: number; session_count: number };
  isPausing?: boolean;
  lastCommand?: {
    id: string;
    type: string;
    status: 'pending' | 'delivered' | 'acked' | 'failed' | 'expired';
    created_at: string;
    acked_at?: string | null;
    error?: string | null;
  };
}

export default function ChildDeviceCard({
  device,
  onPause,
  onResume,
  screenTimeData,
  onForceReactivation,
  isPausing = false,
  lastCommand,
}: ChildDeviceCardProps) {
  const isPaused = device.enforcement_status === 'paused';
  const isOffline = device.effective_status === 'offline';
  const lastHeartbeat = device.last_heartbeat_at
    ? new Date(device.last_heartbeat_at).toLocaleTimeString()
    : 'Nunca';

  const screenTimeMinutes = screenTimeData?.total_minutes || 0;
  const screenTimeSessions = screenTimeData?.session_count || 0;
  const hasScreenTimeData = screenTimeData !== undefined;

  // Calcular tiempo desde último heartbeat
  const getTimeSinceLastSeen = () => {
    if (!device.last_heartbeat_at) return 'Nunca visto';
    const now = new Date();
    const lastSeen = new Date(device.last_heartbeat_at);
    const diffMs = now.getTime() - lastSeen.getTime();
    const diffSec = Math.floor(diffMs / 1000);

    if (diffSec < 60) return `hace ${diffSec}s`;
    if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)}m`;
    if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)}h`;
    return `hace ${Math.floor(diffSec / 86400)}d`;
  };

  const formatMinutes = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}min`;
  };

  // Determinar el estado del comando
  const getCommandStatusDisplay = () => {
    if (!lastCommand) return null;

    const statusConfig: Record<
      string,
      { icon: React.ReactNode; text: string; color: string; bg: string }
    > = {
      pending: {
        icon: <Clock className="w-3.5 h-3.5 text-amber-400" />,
        text: 'Pendiente',
        color: 'text-amber-400',
        bg: 'bg-amber-500/10 border-amber-500/30',
      },
      delivered: {
        icon: <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin" />,
        text: 'Entregado',
        color: 'text-blue-400',
        bg: 'bg-blue-500/10 border-blue-500/30',
      },
      acked: {
        icon: <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />,
        text: 'Confirmado',
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10 border-emerald-500/30',
      },
      failed: {
        icon: <XCircle className="w-3.5 h-3.5 text-red-400" />,
        text: 'Error',
        color: 'text-red-400',
        bg: 'bg-red-500/10 border-red-500/30',
      },
      expired: {
        icon: <XCircle className="w-3.5 h-3.5 text-slate-500" />,
        text: 'Expirado',
        color: 'text-slate-500',
        bg: 'bg-slate-800/30 border-slate-700/30',
      },
    };

    const config = statusConfig[lastCommand.status];
    if (!config) return null;
    return { config, command: lastCommand };
  };

  const commandStatus = getCommandStatusDisplay();

  return (
    <div className="bg-slate-900/60 border border-slate-800 hover:border-slate-700 rounded-2xl p-6 transition-all space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-white">
            {device.device_name.charAt(0)}
          </div>
          <div>
            <h3 className="font-bold text-white text-base">{device.device_name}</h3>
            <p className="text-xs text-slate-400">
              {device.platform} • {getTimeSinceLastSeen()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOffline && (
            <div className="px-2 py-1 bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg text-xs font-bold">
              Offline
            </div>
          )}
          {isOffline && onForceReactivation && (
            <button
              onClick={onForceReactivation}
              className="px-2 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-lg text-xs font-bold hover:bg-amber-500/30 transition-all flex items-center gap-1 cursor-pointer"
              title="Forzar reactivación del agente"
            >
              <RefreshCw className="w-3 h-3" />
              Reactivar
            </button>
          )}
          <button
            onClick={isPaused ? onResume : onPause}
            disabled={isPausing}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isPausing
                ? 'bg-slate-700/50 text-slate-400 border border-slate-600/30'
                : isPaused
                  ? 'bg-teal-600/20 text-teal-400 border border-teal-600/30 hover:bg-teal-600/30'
                  : 'bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30'
            }`}
          >
            {isPausing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Enviando...
              </>
            ) : isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" /> Reanudar
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" /> Pausar ahora
              </>
            )}
          </button>
        </div>
      </div>

      {/* Estado de enforcement (policy actual) */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">Estado de enforcement</span>
        <span className={`font-bold ${isPaused ? 'text-red-400' : 'text-emerald-400'}`}>
          {isPaused ? 'Pausado (internet bloqueado)' : 'Activo (internet permitido)'}
        </span>
      </div>

      {/* Último comando y su estado */}
      {commandStatus && (
        <div className={`p-3 border rounded-xl ${commandStatus.config.bg} border`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {commandStatus.config.icon}
              <div>
                <p className={`text-xs font-bold ${commandStatus.config.color}`}>
                  {commandStatus.config.text}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Comando: {commandStatus.command.type}
                </p>
              </div>
            </div>
            {commandStatus.command.acked_at && (
              <span className="text-xs text-slate-500">
                {new Date(commandStatus.command.acked_at).toLocaleTimeString()}
              </span>
            )}
          </div>
          {commandStatus.command.error && (
            <p className="text-xs text-red-400 mt-2 font-mono bg-red-950/30 p-2 rounded">
              {commandStatus.command.error}
            </p>
          )}
        </div>
      )}

      {/* Screen Time Display */}
      {hasScreenTimeData ? (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Tiempo de pantalla hoy</span>
          <span className="font-bold text-white">{formatMinutes(screenTimeMinutes)}</span>
        </div>
      ) : (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Tiempo de pantalla hoy</span>
          <span className="font-bold text-slate-500">Sin datos</span>
        </div>
      )}

      {device.registration_code && !device.linked_at && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-xs text-amber-800 font-bold mb-1">Código de registro:</p>
          <p className="text-sm text-amber-900 font-mono">{device.registration_code}</p>
        </div>
      )}
    </div>
  );
}
