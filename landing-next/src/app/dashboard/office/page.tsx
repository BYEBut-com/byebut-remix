'use client';

import { Building } from 'lucide-react';
import { OrgVerticalDashboard } from '@/components/dashboard/OrgVerticalDashboard';
import { OfficeMetricsPanel } from '@/components/dashboard/OfficeMetricsPanel';

export default function OfficeDashboard() {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Building className="w-6 h-6 text-teal-400" />
          <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard Oficina</h1>
        </div>
        <p className="text-slate-400 mt-1">
          Productividad, bienestar laboral y eficiencia energética del espacio de trabajo
        </p>
      </div>

      <OfficeMetricsPanel />

      <OrgVerticalDashboard verticalLabel="de oficina" />
    </div>
  );
}
