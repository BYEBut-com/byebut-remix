import { useState } from 'react';
import { Bell, EyeOff } from 'lucide-react';

export default function EnterpriseAlertCenterWidget() {
  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-5 text-left" id="enterprise-alert-center-widget">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600 relative">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                Centro de Alertas & Telemetría
              </h3>
              <span className="text-[10px] font-mono font-black bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full uppercase">
                DEMO
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Monitoreo unificado de seguridad SSO, logs de auditoría y umbrales de fatiga laboral.
            </p>
          </div>
        </div>
      </div>

      {/* Empty State */}
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-full text-amber-600 mb-4">
          <EyeOff className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-black text-slate-900 mb-1">Sin alertas en tiempo real</h4>
        <p className="text-xs text-slate-500 max-w-sm">
          Las alertas de seguridad, compliance y fatiga laboral aparecerán aquí cuando el sistema esté conectado a datos reales. Actualmente en modo demo.
        </p>
        <div className="mt-4 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-amber-700 text-xs font-bold flex items-center gap-2">
            <EyeOff className="w-3.5 h-3.5" />
            DATOS DE EJEMPLO - Vista preliminar sin conexión a backend.
          </p>
        </div>
      </div>
    </div>
  );
}
