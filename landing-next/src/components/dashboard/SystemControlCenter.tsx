'use client';

/**
 * SystemControlCenter — centro de control del sistema (tabs + paneles).
 *
 * Componente compartido entre /admin/internal/system (coexistencia con /admin)
 * y el módulo "Sistema" del dashboard admin (/admin). El flag `isAdmin`
 * decide qué tabs son visibles; el caller es responsable del gate de acceso
 * (/api/admin/access en ambos casos — misma fuente de verdad).
 */

import { useState } from 'react';
import SystemPulsePanel from '@/components/dashboard/SystemPulsePanel';
import CompassPanel from '@/components/dashboard/CompassPanel';
import SquarePanel from '@/components/dashboard/SquarePanel';
import SystemAgentsPanel from '@/components/dashboard/SystemAgentsPanel';
import {
  SystemBatteryPanel,
  SystemEventsPanel,
  SystemLogsPanel,
} from '@/components/dashboard/SystemOpsPanels';
import { SystemCodePanel } from '@/components/dashboard/SystemCodePanel';
import { Avatar3D } from '@/components/avatar3d/Avatar3D';
import { Activity, Bot, Code2, Compass, Database, FileText, Gauge, Ruler } from 'lucide-react';

type Tab = 'compass' | 'escuadra' | 'pulso' | 'agentes' | 'eventos' | 'logs' | 'battery' | 'codigo';

const TABS: { id: Tab; label: string; icon: typeof Gauge; adminOnly?: boolean }[] = [
  { id: 'compass', label: 'Compass', icon: Compass, adminOnly: true },
  { id: 'escuadra', label: 'Escuadra', icon: Ruler, adminOnly: true },
  { id: 'pulso', label: 'Pulso', icon: Gauge },
  { id: 'agentes', label: 'Agentes', icon: Bot, adminOnly: true },
  { id: 'eventos', label: 'Eventos', icon: Activity, adminOnly: true },
  { id: 'logs', label: 'Logs', icon: FileText, adminOnly: true },
  { id: 'battery', label: 'Batería', icon: Database, adminOnly: true },
  { id: 'codigo', label: 'Código', icon: Code2, adminOnly: true },
];

export function SystemControlCenter({ isAdmin }: { isAdmin: boolean }) {
  const [tab, setTab] = useState<Tab>('compass');

  const visibleTabs = TABS.filter((t) => isAdmin || !t.adminOnly);
  const activeTab = visibleTabs.some((t) => t.id === tab) ? tab : (visibleTabs[0]?.id ?? 'pulso');

  return (
    <div className="space-y-6">
      {/* Zona C — pestañas del centro de control */}
      <div className="flex gap-1 border-b border-slate-800 overflow-x-auto">
        {visibleTabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-t-lg border-b-2 -mb-px transition-colors whitespace-nowrap ${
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

      {activeTab === 'compass' && isAdmin && <CompassPanel />}
      {activeTab === 'escuadra' && isAdmin && <SquarePanel />}
      {activeTab === 'pulso' && <SystemPulsePanel readOnly={!isAdmin} />}
      {activeTab === 'agentes' && isAdmin && <SystemAgentsPanel />}
      {activeTab === 'eventos' && isAdmin && <SystemEventsPanel />}
      {activeTab === 'logs' && isAdmin && <SystemLogsPanel />}
      {activeTab === 'battery' && isAdmin && <SystemBatteryPanel />}
      {activeTab === 'codigo' && isAdmin && <SystemCodePanel />}

      {/* Espíritu del repo: avatar 3D consciente del estado del código. */}
      <Avatar3D soul="code" storageKey="byebut:avatar3d:code-pos" />
    </div>
  );
}
