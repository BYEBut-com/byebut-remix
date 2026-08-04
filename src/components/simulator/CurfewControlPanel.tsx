import React from 'react';

interface CurfewControlPanelProps {
  curfewActive: boolean;
  setCurfewActive: (active: boolean) => void;
  curfewStart: string;
  setCurfewStart: (time: string) => void;
  curfewEnd: string;
  setCurfewEnd: (time: string) => void;
  curfewNudgeMessage: string;
  setCurfewNudgeMessage: (msg: string) => void;
}

export const CurfewControlPanel: React.FC<CurfewControlPanelProps> = ({
  curfewActive,
  setCurfewActive,
  curfewStart,
  setCurfewStart,
  curfewEnd,
  setCurfewEnd,
  curfewNudgeMessage,
  setCurfewNudgeMessage,
}) => {
  return (
    <div className="bg-slate-900/80 p-6 rounded-2xl border border-slate-800">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <span>🌙</span> Hangar Nocturno (Curfew Automation)
          </h3>
          <p className="text-xs text-slate-400">
            Bloqueo automático suave con mensajes empáticos durante horas de descanso.
          </p>
        </div>
        <button
          onClick={() => setCurfewActive(!curfewActive)}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            curfewActive
              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
          }`}
        >
          {curfewActive ? '🔴 Curfew Activo' : '🟢 Modo Libre'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Inicio de Hangar</label>
          <input
            type="time"
            value={curfewStart}
            onChange={(e) => setCurfewStart(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">Fin de Hangar</label>
          <input
            type="time"
            value={curfewEnd}
            onChange={(e) => setCurfewEnd(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-xs font-medium text-slate-400 mb-1">Nudge Empático (Notificación)</label>
        <input
          type="text"
          value={curfewNudgeMessage}
          onChange={(e) => setCurfewNudgeMessage(e.target.value)}
          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>
  );
};
