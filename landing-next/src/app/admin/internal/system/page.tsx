'use client';

import { useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import Link from 'next/link';
import SystemPulsePanel from '@/components/dashboard/SystemPulsePanel';
import CompassPanel from '@/components/dashboard/CompassPanel';
import SystemAgentsPanel from '@/components/dashboard/SystemAgentsPanel';
import SquarePanel from '@/components/dashboard/SquarePanel';
import {
  SystemBatteryPanel,
  SystemEventsPanel,
  SystemLogsPanel,
} from '@/components/dashboard/SystemOpsPanels';
import { SystemCodePanel } from '@/components/dashboard/SystemCodePanel';
import { Avatar3D } from '@/components/avatar3d/Avatar3D';
import { Activity, Bot, Code2, Compass, Database, FileText, Gauge, Ruler } from 'lucide-react';

// Mismo criterio que lib/ide-access.ts::isInternalIDEUser — el Control
// Center (controles + ejecución de agentes) es interno, nunca para
// usuarios finales. app_metadata.role viene del JWT de Supabase.
function isInternalAdmin(user: unknown): boolean {
  const u = user as { app_metadata?: { role?: string } } | null;
  const role = u?.app_metadata?.role;
  return role === 'admin' || role === 'super_admin';
}

type Tab = 'compass' | 'pulso' | 'agentes' | 'escuadra' | 'eventos' | 'logs' | 'battery' | 'codigo';

const TABS: { id: Tab; label: string; icon: typeof Gauge; adminOnly?: boolean }[] = [
  { id: 'compass', label: 'Compass', icon: Compass, adminOnly: true },
  { id: 'pulso', label: 'Pulso', icon: Gauge },
  { id: 'agentes', label: 'Agentes', icon: Bot, adminOnly: true },
  { id: 'escuadra', label: 'Escuadra', icon: Ruler, adminOnly: true },
  { id: 'eventos', label: 'Eventos', icon: Activity, adminOnly: true },
  { id: 'logs', label: 'Logs', icon: FileText, adminOnly: true },
  { id: 'battery', label: 'Batería', icon: Database, adminOnly: true },
  { id: 'codigo', label: 'Código', icon: Code2, adminOnly: true },
];

export default function SystemPulsePage() {
  const { isAuthenticated, user } = useAuthStore();
  const admin = isInternalAdmin(user);
  const [tab, setTab] = useState<Tab>('compass');

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4 text-white">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para ver el pulso del sistema</p>
          <Link href="/auth" className="text-emerald-400 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  const visibleTabs = TABS.filter((t) => admin || !t.adminOnly);
  const activeTab = visibleTabs.some((t) => t.id === tab) ? tab : (visibleTabs[0]?.id ?? 'pulso');

  return (
    <div className="min-h-screen bg-[#0B0F19]">
      <div className="space-y-6">
        {/* Zona C — pestañas del centro de control */}
        <div className="flex gap-1 border-b border-slate-800">
          {visibleTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-t-lg border-b-2 -mb-px transition-colors ${
                activeTab === id
                  ? 'border-emerald-400 text-emerald-300 bg-slate-800/40'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/20'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'compass' && admin && <CompassPanel />}
        {activeTab === 'pulso' && <SystemPulsePanel readOnly={!admin} />}
        {activeTab === 'agentes' && admin && <SystemAgentsPanel />}
        {activeTab === 'escuadra' && admin && <SquarePanel />}
        {activeTab === 'eventos' && admin && <SystemEventsPanel />}
        {activeTab === 'logs' && admin && <SystemLogsPanel />}
        {activeTab === 'battery' && admin && <SystemBatteryPanel />}
        {activeTab === 'codigo' && admin && <SystemCodePanel />}
      </div>
      {/* Espíritu del repo: avatar 3D consciente del estado del código. */}
      <Avatar3D soul="code" storageKey="byebut:avatar3d:code-pos" />
    </div>
  );
}
