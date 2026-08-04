import { useEffect, useState } from 'react';
import { Lock, Moon, Clock, ShieldCheck, AlertCircle } from 'lucide-react';

interface CurfewData {
  start_time: string;
  end_time: string;
  remaining_minutes: number;
  strict_mode: boolean;
  nudge_message?: string;
  user_id: string;
  device_id: string;
}

interface CurfewOverlayProps {
  isActive: boolean;
  curfewData?: CurfewData;
  onDeactivate?: () => void;
}

export default function CurfewOverlay({ isActive, curfewData, onDeactivate }: CurfewOverlayProps) {
  const [remainingTime, setRemainingTime] = useState('');

  useEffect(() => {
    if (!isActive || !curfewData) return;

    const updateRemainingTime = () => {
      if (curfewData.remaining_minutes > 0) {
        const hours = Math.floor(curfewData.remaining_minutes / 60);
        const minutes = curfewData.remaining_minutes % 60;
        
        if (hours > 0) {
          setRemainingTime(`${hours}h ${minutes}m`);
        } else {
          setRemainingTime(`${minutes} minutos`);
        }
      } else {
        setRemainingTime('Casi terminado');
      }
    };

    updateRemainingTime();
    const interval = setInterval(updateRemainingTime, 60000); // Update every minute

    return () => clearInterval(interval);
  }, [isActive, curfewData]);

  if (!isActive) return null;

  return (
    <div className="fixed inset-0 z-[9999] bg-gradient-to-br from-slate-900 via-teal-900 to-slate-900 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white/10 backdrop-blur-xl rounded-3xl p-8 text-center border border-white/20 shadow-2xl">
        {/* Icono principal */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <div className="absolute inset-0 bg-teal-500/30 rounded-full blur-xl animate-pulse" />
            <div className="relative bg-gradient-to-br from-teal-500 to-teal-600 p-6 rounded-full">
              <Lock className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>

        {/* Título */}
        <h1 className="text-3xl font-bold text-white mb-2">
          Tiempo de Descanso
        </h1>
        <p className="text-teal-200 text-lg mb-6">
          Es hora de desconectar y descansar
        </p>

        {/* Información del curfew */}
        <div className="bg-white/5 rounded-2xl p-6 mb-6 space-y-4">
          <div className="flex items-center justify-center gap-3 text-white">
            <Clock className="w-5 h-5 text-teal-400" />
            <span className="text-lg font-medium">
              Restan: {remainingTime}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3 text-white/80">
            <Moon className="w-5 h-5 text-teal-400" />
            <span>
              Horario: {curfewData?.start_time} - {curfewData?.end_time}
            </span>
          </div>

          {curfewData?.strict_mode && (
            <div className="flex items-center justify-center gap-3 text-amber-300">
              <ShieldCheck className="w-5 h-5" />
              <span className="text-sm">
                Modo estricto activo
              </span>
            </div>
          )}
        </div>

        {/* Mensaje personalizado */}
        {curfewData?.nudge_message && (
          <div className="bg-teal-500/20 rounded-xl p-4 mb-6 border border-teal-500/30">
            <p className="text-teal-100 text-sm italic">
              "{curfewData.nudge_message}"
            </p>
          </div>
        )}

        {/* Información de emergencia */}
        <div className="bg-amber-500/10 rounded-xl p-4 mb-6 border border-amber-500/30">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-left">
              <p className="text-amber-200 text-sm font-medium mb-1">
                En caso de emergencia
              </p>
              <p className="text-amber-100/80 text-xs">
                Las llamadas de emergencia siempre están disponibles. 
                Contacta a tus padres si necesitas asistencia urgente.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="text-white/50 text-xs">
          <p>ByeBut - Bienestar Digital Familiar</p>
          <p className="mt-1">Protegiendo tu descanso</p>
        </div>
      </div>

      {/* Animación de fondo */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
      </div>
    </div>
  );
}