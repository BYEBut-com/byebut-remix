'use client';

import { Stethoscope } from 'lucide-react';
import { OrgVerticalDashboard } from '@/components/dashboard/OrgVerticalDashboard';
import { VerticalMetricsPanel } from '@/components/dashboard/OfficeMetricsPanel';

export default function HealthcareProfessionalsPage() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Stethoscope className="w-6 h-6 text-rose-400" />
          <h1 className="text-3xl font-bold tracking-tight text-white">Profesionales</h1>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
            Sector: Salud
          </span>
        </div>
        <p className="text-slate-400 mt-1">
          Padrones de médicos y staff con sus dispositivos y métricas de bienestar
        </p>
      </div>

      <VerticalMetricsPanel
        endpoint="/api/v1/healthcare/metrics"
        title="Métricas del servicio de salud"
        subtitle="Datos reales de tu organización — pantalla, carbono, flota"
      />

      <OrgVerticalDashboard verticalLabel="de salud" />
    </div>
  );
}
