'use client';

import { useEffect, useState } from 'react';
import DevicesListClient from '@/components/dashboard/DevicesList';
import { Download } from 'lucide-react';

export default function DevicesPage() {
  const [isMounted, setIsMounted] = useState(false);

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

        <button
          onClick={() => (window.location.href = '/api/download/agent/windows')}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors shadow-sm whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          Descargar agente para Windows
        </button>
      </div>

      <DevicesListClient userId="" />
    </div>
  );
}
