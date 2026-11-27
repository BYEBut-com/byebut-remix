'use client';

import { useEffect, useState } from 'react';
import DevicesListClient from '@/components/dashboard/DevicesList';
import { Download, Link2, Tv, Settings2 } from 'lucide-react';
import { DeviceEnrollmentWizard } from '@/components/dashboard/dashboard/DeviceEnrollmentWizard';
import SmartTvControlPanel from '@/components/dashboard/dashboard/SmartTvControlPanel';
import DeviceRulesManager from '@/components/dashboard/dashboard/DeviceRulesManager';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

export default function DevicesPage() {
  const [isMounted, setIsMounted] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showTvPanel, setShowTvPanel] = useState(false);
  const [showRules, setShowRules] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Evitar renderizado durante SSR/build
  if (!isMounted) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mx-auto"></div>
          <p className="text-slate-400 mt-4">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Mis Dispositivos</h1>
          <p className="text-slate-400 mt-2">Aquí puedes ver todos tus dispositivos registrados</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowWizard((v) => !v)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors whitespace-nowrap ${
              showWizard
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                : 'bg-[#151B2E] hover:bg-white/[0.06] border border-white/[0.08] text-slate-200'
            }`}
          >
            <Link2 className="w-4 h-4" />
            {showWizard ? 'Cerrar vinculación' : 'Vincular dispositivo'}
          </button>
          <button
            onClick={() => setShowTvPanel((v) => !v)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors whitespace-nowrap ${
              showTvPanel
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-[#151B2E] hover:bg-white/[0.06] border border-white/[0.08] text-slate-200'
            }`}
          >
            <Tv className="w-4 h-4" />
            {showTvPanel ? 'Ocultar Smart TVs' : 'Smart TVs'}
          </button>
          <button
            onClick={() => setShowRules((v) => !v)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors whitespace-nowrap ${
              showRules
                ? 'bg-purple-600 hover:bg-purple-700 text-white'
                : 'bg-[#151B2E] hover:bg-white/[0.06] border border-white/[0.08] text-slate-200'
            }`}
          >
            <Settings2 className="w-4 h-4" />
            {showRules ? 'Ocultar reglas' : 'Reglas'}
          </button>
          <button
            onClick={() => (window.location.href = '/api/v1/downloads/windows/exe')}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors shadow-sm whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Descargar agente para Windows
          </button>
        </div>
      </div>

      {showWizard && (
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
          <DeviceEnrollmentWizard onCancel={() => setShowWizard(false)} />
        </div>
      )}

      <DevicesListClient userId="" />

      {showTvPanel && (
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
          <div className="flex items-center gap-2.5 mb-5">
            <div className="p-2 bg-amber-500/10 rounded-xl text-amber-400">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Control de Smart TVs</h2>
              <p className="text-xs text-slate-400">
                Bloqueo, modo ambient y ahorro de energía en tiempo real
              </p>
            </div>
          </div>
          <SmartTvControlPanel />
        </div>
      )}

      {showRules && <DeviceRulesManager />}
    </div>
  );
}
