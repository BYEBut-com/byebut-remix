import { Smartphone, Clock, Plus } from 'lucide-react';

interface EmptyDevicesStateProps {
  onAddChild?: () => void;
  onAddDevice?: () => void;
}

export function EmptyDevicesState({ onAddChild }: EmptyDevicesStateProps) {
  return (
    <div className="text-center py-12 px-6">
      <div className="flex justify-center mb-4">
        <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center">
          <Smartphone className="w-8 h-8 text-slate-400" />
        </div>
      </div>
      <h3 className="text-lg font-semibold text-white mb-2">No hay dispositivos conectados</h3>
      <p className="text-slate-400 text-sm mb-6">
        Comienza agregando el primer dispositivo de tu familia para monitorear su actividad
      </p>
      {onAddChild && (
        <button
          onClick={onAddChild}
          className="px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white rounded-xl font-medium transition-all flex items-center gap-2 mx-auto cursor-pointer hover:scale-105"
        >
          <Plus className="w-4 h-4" />
          Agregar dispositivo
        </button>
      )}
    </div>
  );
}

interface EmptyActivityStateProps {
  message?: string;
}

export function EmptyActivityState({
  message = 'No hay actividad reciente',
}: EmptyActivityStateProps) {
  return (
    <div className="text-center py-8 px-6">
      <div className="flex justify-center mb-4">
        <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center">
          <Clock className="w-6 h-6 text-slate-400" />
        </div>
      </div>
      <h3 className="text-base font-medium text-white mb-1">Sin actividad</h3>
      <p className="text-slate-400 text-sm">{message}</p>
    </div>
  );
}
