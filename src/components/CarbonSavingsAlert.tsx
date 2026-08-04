import { Bell, EyeOff } from 'lucide-react';

interface CarbonSavingsAlertProps {
  currentCo2SavedTn?: number;
  companyName?: string;
}

export default function CarbonSavingsAlert({}: CarbonSavingsAlertProps) {
  return (
    <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950 text-white p-6 sm:p-7 rounded-3xl border border-slate-800 shadow-xl space-y-6 text-left" id="carbon-savings-alert">
      {/* Alert Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 border border-emerald-500/30 rounded-2xl text-emerald-400">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-white">
                CarbonSavingsAlert: Alertas de Hitos de CO₂
              </h3>
              <span className="text-[10px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-full uppercase">
                DEMO
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Notifique automáticamente a los líderes de gestión humana cuando se alcancen metas clave de carbono para celebrar y elevar la moral corporativa.
            </p>
          </div>
        </div>
      </div>

      {/* Empty State */}
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-full text-amber-400 mb-4">
          <EyeOff className="w-8 h-8" />
        </div>
        <h4 className="text-lg font-black text-white mb-2">Sin alertas de hitos de carbono</h4>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          Las alertas de hitos de CO₂, el progreso hacia metas y las notificaciones automáticas para RRHH aparecerán aquí cuando el sistema esté conectado a datos reales.
        </p>
        <div className="px-4 py-2 bg-amber-500/10 border border-amber-500/20 rounded-xl">
          <p className="text-amber-400 text-xs font-bold flex items-center gap-2">
            <EyeOff className="w-3.5 h-3.5" />
            DATOS DE EJEMPLO - Los datos mostrados son ilustrativos.
          </p>
        </div>
      </div>
    </div>
  );
}
