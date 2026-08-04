/**
 * ChildAgent.tsx - PWA para el dispositivo del menor
 * 
 * Agente de enforcement que:
 * - Polling periódico al backend para verificar estado de enforcement
 * - Muestra notificaciones visibles cuando está pausado
 * - Envía heartbeat para actualizar last_seen_at
 * 
 * Este es el eslabón 2/6 del loop familiar: enforcement real en el device del menor
 */

import { useState, useEffect, useRef } from 'react';
import { ShieldAlert, WifiOff, Clock, RefreshCw, AlertTriangle } from 'lucide-react';

interface EnforcementStatus {
  device_id: string;
  device_name: string;
  is_active: boolean;
  is_paused: boolean;
  curfew_active: boolean;
  curfew_start: string;
  curfew_end: string;
  current_time: string;
  next_curfew_at: string | null;
  last_seen_at: string | null;
  enforcement_type: string;
}

interface ChildAgentProps {
  deviceId: string;
  deviceName?: string;
  /** Polling interval in ms (default 30000 = 30s) */
  pollIntervalMs?: number;
  /** Backend URL (default from env) */
  backendUrl?: string;
}

export default function ChildAgent({
  deviceId,
  deviceName = 'Mi Dispositivo',
  pollIntervalMs = 30000,
  backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001'
}: ChildAgentProps) {
  const [enforcement, setEnforcement] = useState<EnforcementStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);

  const fetchEnforcementStatus = async () => {
    try {
      const response = await fetch(`${backendUrl}/api/devices/${deviceId}/enforcement-status`);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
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

    // Set up polling
    intervalRef.current = setInterval(fetchEnforcementStatus, pollIntervalMs);

    // Cleanup
    return () => {
      mountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [deviceId, backendUrl, pollIntervalMs]);

  // Determine current state
  const isEnforced = enforcement?.is_paused || enforcement?.curfew_active;
  const isOffline = error !== null && error.includes('fetch');

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center space-y-4">
          <RefreshCw className="w-12 h-12 text-orange-500 animate-spin mx-auto" />
          <p className="text-slate-400">Conectando con el servidor...</p>
        </div>
      </div>
    );
  }

  if (isOffline) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-red-950/30 border border-red-500/40 rounded-2xl p-6 max-w-md w-full text-center space-y-4">
          <WifiOff className="w-12 h-12 text-red-400 mx-auto" />
          <div>
            <h2 className="text-red-200 font-bold text-lg">Sin conexión</h2>
            <p className="text-red-300/70 text-sm mt-1">{error}</p>
          </div>
          <button
            onClick={fetchEnforcementStatus}
            className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 rounded-lg text-sm font-bold text-red-200 transition-all flex items-center gap-2 mx-auto cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!isEnforced) {
    // Normal state - device is active
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-6 max-w-md w-full text-center space-y-4">
          <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto">
            <Clock className="w-8 h-8 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-emerald-200 font-bold text-lg">Todo en orden</h2>
            <p className="text-emerald-300/70 text-sm mt-1">
              Tu dispositivo está activo. Sin restricciones activas.
            </p>
          </div>
          <div className="text-xs text-slate-500 space-y-1">
            <p>Dispositivo: {deviceName}</p>
            <p>Última verificación: {lastUpdate.toLocaleTimeString()}</p>
            <p>Estado: {enforcement?.enforcement_type}</p>
          </div>
        </div>
      </div>
    );
  }

  // Enforced state - device is paused or curfew is active
  const pauseReason = enforcement?.is_paused ? 'Pausado por tus padres' : 'Curfew activo';
  const curfewWindow = enforcement?.curfew_active 
    ? `${enforcement.curfew_start} - ${enforcement.curfew_end}`
    : null;

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-red-950/30 border border-red-500/40 rounded-2xl p-6 max-w-md w-full text-center space-y-4 animate-pulse">
        <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto">
          <ShieldAlert className="w-10 h-10 text-red-400" />
        </div>
        <div>
          <h2 className="text-red-200 font-bold text-xl">Dispositivo restringido</h2>
          <p className="text-red-300/70 text-sm mt-2">{pauseReason}</p>
          {curfewWindow && (
            <p className="text-red-300/70 text-xs mt-1">
              Ventana: {curfewWindow}
            </p>
          )}
        </div>
        
        <div className="bg-slate-900/50 rounded-xl p-4 space-y-2 text-left">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Tu acceso a internet está limitado</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Clock className="w-4 h-4" />
            <span>Hora actual: {enforcement?.current_time}</span>
          </div>
        </div>

        <div className="text-xs text-slate-500 space-y-1">
          <p>Dispositivo: {deviceName}</p>
          <p>Última verificación: {lastUpdate.toLocaleTimeString()}</p>
          <p className="text-slate-600 italic">Tipo: {enforcement?.enforcement_type}</p>
        </div>

        <button
          onClick={fetchEnforcementStatus}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-sm font-bold text-slate-300 transition-all flex items-center gap-2 mx-auto cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          Verificar estado
        </button>
      </div>
    </div>
  );
}
