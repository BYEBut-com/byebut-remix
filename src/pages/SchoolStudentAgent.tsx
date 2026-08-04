/**
 * SchoolStudentAgent.tsx
 * PWA para dispositivo del alumno en contexto escolar
 * Polling a /api/schools/enforcement/:deviceId
 */

import { useState, useEffect, useRef } from 'react';
import { ShieldCheck, WifiOff, Clock, User, AlertTriangle, Loader2 } from 'lucide-react';
import { useParams } from 'react-router-dom';

// ─── Types ──────────────────────────────────────────────────────────────────

interface EnforcementStatus {
  isBlocked: boolean;
  sessionId?: string;
  teacherName?: string;
  startedAt?: string;
  message: string;
  enforcementRules?: {
    blockAll: boolean;
    allowedApps?: string[];
    allowedWebsites?: string[];
    blockMessage?: string;
  };
}

// ─── Helper ─────────────────────────────────────────────────────────────────

function formatDuration(isoDate: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0) {
    return `${hours}h ${remainingMinutes}m`;
  }
  return `${minutes}m`;
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function SchoolStudentAgent() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const [enforcement, setEnforcement] = useState<EnforcementStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const fetchEnforcementStatus = async () => {
    if (!deviceId) return;

    try {
      const response = await fetch(`/api/schools/enforcement/${deviceId}`);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (mountedRef.current) {
        setEnforcement(data);
        setError(null);
        setLastUpdate(new Date());
        setLoading(false);
      }
    } catch (err) {
      if (mountedRef.current) {
        const errorMessage = err instanceof Error ? err.message : 'Error de conexión';
        setError(errorMessage);
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    // Initial fetch
    fetchEnforcementStatus();

    // Polling cada 15s
    intervalRef.current = setInterval(fetchEnforcementStatus, 15000);

    // Cleanup
    return () => {
      mountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [deviceId]);

  // Loading state
  if (loading) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-teal-400 animate-spin mx-auto mb-4" />
          <p className="text-slate-400">Conectando con el servidor...</p>
        </div>
      </div>
    );
  }

  // Error state (sin conexión)
  if (error) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-red-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <WifiOff className="w-16 h-16 text-red-400 mx-auto mb-4" />
          <h2 className="text-2xl font-black text-white mb-3">Sin conexión</h2>
          <p className="text-slate-400 mb-6">
            No se puede conectar con el servidor de la escuela. Verificá tu conexión a internet.
          </p>
          <button
            onClick={fetchEnforcementStatus}
            className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-xl transition-colors"
          >
            Reintentar
          </button>
          <p className="text-xs text-slate-600 mt-4">
            Última actualización: {lastUpdate.toLocaleTimeString()}
          </p>
        </div>
      </div>
    );
  }

  // Normal state - sin bloqueo
  if (!enforcement?.isBlocked) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-emerald-500/10 flex items-center justify-center">
            <ShieldCheck className="w-10 h-10 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-black text-white mb-3">Dispositivo conectado</h2>
          <p className="text-slate-400 mb-2">
            Tu dispositivo está registrado en la red de la escuela.
          </p>
          <p className="text-sm text-slate-500">
            No hay clases activas en este momento.
          </p>
          <div className="mt-8 p-4 bg-slate-900/60 rounded-xl border border-slate-800">
            <p className="text-xs text-slate-600">
              Última actualización: {lastUpdate.toLocaleTimeString()}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Blocked state - clase en curso
  return (
    <div className="fixed inset-0 bg-gradient-to-br from-amber-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
      <div className="text-center max-w-lg space-y-6">
        {/* Icon */}
        <div className="w-24 h-24 mx-auto rounded-full bg-amber-500/10 flex items-center justify-center relative">
          <div className="absolute inset-0 rounded-full bg-amber-500/20 animate-ping" />
          <Clock className="w-12 h-12 text-amber-400 relative z-10" />
        </div>

        {/* Title */}
        <div>
          <h1 className="text-4xl font-black text-white mb-3">Clase en curso</h1>
          <p className="text-lg text-amber-300 font-semibold">
            {enforcement.enforcementRules?.blockMessage || 'Este dispositivo está bloqueado durante la clase'}
          </p>
        </div>

        {/* Teacher info */}
        {enforcement.teacherName && (
          <div className="flex items-center justify-center gap-3 p-4 bg-amber-950/40 border border-amber-600/30 rounded-xl">
            <User className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div className="text-left">
              <p className="text-sm font-bold text-white">{enforcement.teacherName}</p>
              <p className="text-xs text-slate-400">Docente a cargo</p>
            </div>
          </div>
        )}

        {/* Duration */}
        {enforcement.startedAt && (
          <div className="p-4 bg-slate-900/60 rounded-xl border border-slate-800">
            <p className="text-sm text-slate-400 mb-1">Duración de la clase</p>
            <p className="text-2xl font-black text-white">{formatDuration(enforcement.startedAt)}</p>
          </div>
        )}

        {/* Message */}
        <div className="p-5 bg-slate-900/80 rounded-xl border border-slate-800">
          <div className="flex items-start gap-3 mb-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-left">
              <p className="font-bold text-white mb-2">Dispositivo restringido</p>
              <p className="text-sm text-slate-400 leading-relaxed">
                Solo podés usar aplicaciones educativas aprobadas durante la clase.
                Cuando termine la clase, el dispositivo volverá a funcionar normalmente.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="text-xs text-slate-600">
          Última actualización: {lastUpdate.toLocaleTimeString()}
        </p>
      </div>
    </div>
  );
}
