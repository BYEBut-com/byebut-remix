import React from 'react';

interface SynchronyChartProps {
  synchronyHistory: number[];
}

export const SynchronyChart: React.FC<SynchronyChartProps> = ({ synchronyHistory }) => {
  const currentSynchrony = synchronyHistory[synchronyHistory.length - 1] || 75;

  return (
    <div className="bg-slate-900/80 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between">
      <div>
        <div className="flex justify-between items-center mb-4">
          <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
            Índice de Sincronía Familiar
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            {currentSynchrony}% Armonía
          </span>
        </div>

        <div className="text-3xl font-extrabold text-white mb-2">
          {currentSynchrony} / 100
        </div>
        <p className="text-xs text-slate-400">
          Calculado en tiempo real basado en cumplimiento de curfews, habitos saludables y acuerdos familiares.
        </p>
      </div>

      <div className="mt-4 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
        <span>Tendencia 7 días</span>
        <span className="text-emerald-400 font-medium">↗ +12% esta semana</span>
      </div>
    </div>
  );
};
