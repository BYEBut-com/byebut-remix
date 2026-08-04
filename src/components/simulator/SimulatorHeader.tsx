import React from 'react';

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  role: 'padre' | 'hijo' | 'escuela';
  avatar: string;
  label?: string;
}

interface SimulatorHeaderProps {
  activeRole: 'padre' | 'hijo' | 'escuela';
  setActiveRole: (role: 'padre' | 'hijo' | 'escuela') => void;
  familyMembers: FamilyMember[];
}

export const SimulatorHeader: React.FC<SimulatorHeaderProps> = ({
  activeRole,
  setActiveRole,
  familyMembers,
}) => {
  return (
    <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4 bg-slate-900/60 p-6 rounded-2xl border border-slate-800 backdrop-blur-md">
      <div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <span>🎮</span> Simulador Interactivo de Bienestar Familiar
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          Experimenta cómo ByeBut gamifica los pactos familiares y reduce la fricción digital.
        </p>
      </div>

      <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
        <button
          onClick={() => setActiveRole('padre')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            activeRole === 'padre'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          👨‍👩‍👧 Vista Padres
        </button>
        <button
          onClick={() => setActiveRole('hijo')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            activeRole === 'hijo'
              ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/25'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          🧒 Vista Hijos
        </button>
        <button
          onClick={() => setActiveRole('escuela')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            activeRole === 'escuela'
              ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/25'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          🏫 Escuelas
        </button>
      </div>
    </div>
  );
};
