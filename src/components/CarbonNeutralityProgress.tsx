import { TrendingUp, EyeOff } from 'lucide-react';

interface CarbonNeutralityProgressProps {
  companyName?: string;
  totalCo2SavedTn?: number;
}

export default function CarbonNeutralityProgress({}: CarbonNeutralityProgressProps) {
  return (
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="carbon-neutrality-progress">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                CarbonNeutralityProgress: Progreso de Neutralidad de Carbono
              </h3>
              <span className="text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-500/30 px-2.5 py-0.5 rounded-full uppercase">
                DEMO
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Monitoreo en tiempo real de ahorros de CO₂ por departamento comparados con metas de bienestar y simulación de mercado de créditos de carbono.
            </p>
          </div>
        </div>
      </div>

      {/* Empty State */}
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-full text-amber-600 mb-4">
          <EyeOff className="w-8 h-8" />
        </div>
        <h4 className="text-lg font-black text-slate-900 mb-2">Sin datos de progreso de carbono</h4>
        <p className="text-sm text-slate-500 max-w-md mb-6">
          Las gráficas de progreso departamental, tendencias mensuales acumuladas y el simulador de mercado de créditos de carbono aparecerán aquí cuando el sistema esté conectado a datos reales.
        </p>
        <div className="px-4 py-2 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-amber-700 text-xs font-bold flex items-center gap-2">
            <EyeOff className="w-3.5 h-3.5" />
            DATOS DE EJEMPLO - Los datos mostrados son ilustrativos.
          </p>
        </div>
      </div>
    </div>
  );
}
