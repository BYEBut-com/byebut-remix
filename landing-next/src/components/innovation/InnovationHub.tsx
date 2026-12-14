'use client';

import { useState } from 'react';
import {
  Sparkles,
  TrendingUp,
  Zap,
  Shield,
  Users,
  Brain,
  Lightbulb,
  ArrowRight,
} from 'lucide-react';
import { Sector, SECTORS, SECTOR_LABELS, SECTOR_COLORS } from '@/types/sector-shared';

interface InnovationFeature {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  sectors: Sector[];
  status: 'exploring';
}

const INNOVATION_FEATURES: InnovationFeature[] = [
  {
    id: 'eco-dimming',
    title: 'Eco-Dimming Inteligente',
    description:
      'Idea en exploración para ajustar pantallas. No implica un ahorro cuantificado ni garantizado.',
    icon: Zap,
    sectors: ['casino', 'retail', 'office'],
    status: 'exploring',
  },
  {
    id: 'esg-automation',
    title: 'ESG Reporting Automatizado',
    description:
      'Exploración de reportes. No constituye una certificación ni determina cumplimiento regulatorio.',
    icon: Shield,
    sectors: ['enterprise', 'school', 'government', 'healthcare', 'retail', 'office'],
    status: 'exploring',
  },
  {
    id: 'burnout-prediction',
    title: 'Predicción de Burnout',
    description:
      'Concepto en evaluación; no es una herramienta disponible ni un diagnóstico clínico.',
    icon: Brain,
    sectors: ['enterprise', 'healthcare', 'office'],
    status: 'exploring',
  },
  {
    id: 'focus-mode',
    title: 'Modo Enfoque Adaptativo',
    description:
      'Funcionalidad en evaluación. La disponibilidad depende del módulo y la configuración.',
    icon: TrendingUp,
    sectors: ['enterprise', 'school', 'office'],
    status: 'exploring',
  },
  {
    id: 'family-rewards',
    title: 'Recompensas Familiares $BYE',
    description:
      'Mecánicas de recompensa en evaluación; esta sección no ofrece beneficios canjeables.',
    icon: Sparkles,
    sectors: ['family'],
    status: 'exploring',
  },
  {
    id: 'anti-cyberbullying',
    title: 'Anti-Ciberacoso Proactivo',
    description:
      'Línea de investigación; no se presenta como detección disponible ni como mecanismo de alerta.',
    icon: Users,
    sectors: ['school', 'family'],
    status: 'exploring',
  },
  {
    id: 'energy-forecast',
    title: 'Forecast Energético',
    description: 'Idea en evaluación. No se ofrece aquí una predicción ni optimización activa.',
    icon: Lightbulb,
    sectors: ['casino', 'retail', 'office'],
    status: 'exploring',
  },
];

interface InnovationHubProps {
  currentSector?: Sector;
  className?: string;
}

export function InnovationHub({ currentSector, className = '' }: InnovationHubProps) {
  const [selectedSector, setSelectedSector] = useState<Sector | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'exploring'>('all');

  const filteredFeatures = INNOVATION_FEATURES.filter((feature) => {
    const sectorMatch = selectedSector === 'all' || feature.sectors.includes(selectedSector);
    const statusMatch = selectedStatus === 'all' || feature.status === selectedStatus;
    return sectorMatch && statusMatch;
  });

  return (
    <div className={`min-h-screen bg-zinc-950 ${className}`}>
      {/* Header */}
      <div className="bg-zinc-900 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-xl bg-zinc-900 from-emerald-500 to-indigo-600 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-zinc-100">Ideas en evaluación</h1>
              <p className="text-zinc-400">
                {currentSector
                  ? `Ideas en evaluación para ${SECTOR_LABELS[currentSector]}`
                  : 'Estas ideas no representan funcionalidades disponibles'}
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-4">
            {/* Sector Filter */}
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700" htmlFor="fld-sector">
                Sector:
              </label>
              <select
                id="fld-sector"
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value as Sector | 'all')}
                className="px-3 py-2 border border-zinc-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                <option value="all">Todos los Sectores</option>
                {SECTORS.map((sector) => (
                  <option key={sector} value={sector}>
                    {SECTOR_LABELS[sector]}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700" htmlFor="fld-estado">
                Estado:
              </label>
              <select
                id="fld-estado"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as 'all' | 'exploring')}
                className="px-3 py-2 border border-zinc-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                <option value="all">Todos</option>
                <option value="exploring">En evaluación</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Features Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredFeatures.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.id}
                className="bg-zinc-900 rounded-lg shadow hover:shadow-lg transition-shadow p-6 border border-zinc-800"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 rounded-lg bg-indigo-50 flex items-center justify-center">
                    <Icon className="w-6 h-6 text-indigo-600" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-1 rounded-full text-xs font-medium border bg-zinc-800 text-zinc-300 border-zinc-700">
                      En evaluación
                    </span>
                  </div>
                </div>

                <h3 className="text-lg font-semibold text-zinc-100 mb-2">{feature.title}</h3>
                <p className="text-sm text-zinc-400 mb-4">{feature.description}</p>

                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap gap-1">
                    {feature.sectors.map((sector) => (
                      <span
                        key={sector}
                        className="px-2 py-1 rounded-full text-xs font-medium"
                        style={{
                          backgroundColor: `${SECTOR_COLORS[sector].primary}15`,
                          color: SECTOR_COLORS[sector].primary,
                        }}
                      >
                        {SECTOR_LABELS[sector]}
                      </span>
                    ))}
                  </div>
                </div>

                {currentSector && feature.sectors.includes(currentSector) && (
                  <button
                    disabled
                    title="En evaluación, todavía no disponible"
                    className="mt-4 w-full bg-indigo-600/50 text-white py-2 rounded-lg flex items-center justify-center gap-2 text-sm font-medium cursor-not-allowed"
                  >
                    No disponible todavía
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {filteredFeatures.length === 0 && (
          <div className="text-center py-12">
            <Sparkles className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-zinc-400">
              No hay innovaciones que coincidan con los filtros seleccionados.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
