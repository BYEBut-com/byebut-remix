'use client';

import { useState } from 'react';
import { SidebarGroup } from './SidebarGroup';

// Local icon components with correct SVG paths
const Folder = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

const Search = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const AlertCircle = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const Activity = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

const Brain = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z" />
    <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z" />
  </svg>
);

const Sparkles = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    <path d="M5 3v4" />
    <path d="M19 17v4" />
    <path d="M3 5h4" />
    <path d="M17 19h4" />
  </svg>
);

const Shield = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
  </svg>
);

const FileText = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </svg>
);

const Dna = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M2 15c6.667-6 13.333 0 20-6" />
    <path d="M9 22c1.798-1.998 2.518-3.995 2.807-5.993" />
    <path d="M15 2c-1.798 1.998-2.518 3.995-2.807 5.993" />
    <path d="m17 6-2.5-2.5" />
    <path d="m14 8-1-1" />
    <path d="m7 18 2.5 2.5" />
    <path d="m3.5 14.5.5.5" />
    <path d="m20 9 .5.5" />
    <path d="m6.5 12.5 1 1" />
    <path d="m16.5 10.5 1 1" />
    <path d="m10 16 1 1" />
  </svg>
);

const Globe = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const Zap = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);

const Heart = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </svg>
);

const Book = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
    <path d="M6 6h10" />
    <path d="M6 10h10" />
  </svg>
);

const Play = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <polygon points="6 3 20 12 6 21" />
  </svg>
);

export type SidebarMode =
  | 'explorer'
  | 'search'
  | 'git'
  | 'problems'
  | 'activity'
  | 'testing'
  | 'predictions'
  | 'app-generator'
  | 'auto-discovery'
  | 'technical-debt'
  | 'local-rust'
  | 'full-stack'
  | 'continuous-learning'
  | 'tech-radar'
  | 'biological-systems'
  | 'multiverse'
  | 'quantum-swarm'
  | 'knowledge-synthesizer'
  | 'energy-lab'
  | 'chat-build'
  | 'workflows'
  | 'metrics'
  | 'voice-commands';

interface SemanticSidebarProps {
  activePanel: SidebarMode;
  onPanelSelect: (panel: SidebarMode) => void;
  collapsed?: boolean;
}

export function SemanticSidebar({
  activePanel,
  onPanelSelect,
  collapsed = false,
}: SemanticSidebarProps) {
  const PanelButton = ({
    panel,
    icon,
    label,
  }: {
    panel: SidebarMode;
    icon: React.ReactNode;
    label: string;
  }) => (
    <button
      type="button"
      onClick={() => onPanelSelect(panel)}
      aria-label={label}
      aria-pressed={activePanel === panel}
      className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors ${
        activePanel === panel
          ? 'bg-slate-800 text-white'
          : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
      } focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400`}
      title={label}
    >
      {icon}
      {!collapsed && <span>{label}</span>}
    </button>
  );

  if (collapsed) {
    return (
      <nav aria-label="Paneles del IDE" className="flex flex-col gap-1 p-1">
        {(
          [
            ['explorer', 'Explorador', <Folder size={16} />],
            ['search', 'Búsqueda', <Search size={16} />],
            ['git', 'Git', <Activity size={16} />],
            ['problems', 'Problemas', <AlertCircle size={16} />],
            ['activity', 'Actividad', <Activity size={16} />],
            ['testing', 'Testing', <Shield size={16} />],
            ['predictions', 'Predicciones', <Brain size={16} />],
            ['app-generator', 'Generador de apps', <FileText size={16} />],
            ['auto-discovery', 'Auto Discovery', <Sparkles size={16} />],
            ['technical-debt', 'Deuda técnica', <Zap size={16} />],
            ['local-rust', 'Local Rust', <Zap size={16} />],
            ['full-stack', 'Full Stack', <FileText size={16} />],
            ['continuous-learning', 'Aprendizaje continuo', <Brain size={16} />],
            ['tech-radar', 'Tech Radar', <Globe size={16} />],
            ['biological-systems', 'Sistemas biológicos', <Dna size={16} />],
            ['multiverse', 'Multiverso', <Globe size={16} />],
            ['quantum-swarm', 'Quantum Swarm', <Zap size={16} />],
            ['knowledge-synthesizer', 'Knowledge Synthesizer', <Book size={16} />],
            ['energy-lab', 'Energy Lab', <Heart size={16} />],
            ['chat-build', 'Chat Build', <FileText size={16} />],
            ['workflows', 'Workflows', <Play size={16} />],
            ['metrics', 'Métricas', <Activity size={16} />],
            ['voice-commands', 'Comandos de voz', <Sparkles size={16} />],
          ] as const
        ).map(([panel, label, icon]) => (
          <button
            key={panel}
            type="button"
            onClick={() => onPanelSelect(panel)}
            aria-label={label}
            aria-pressed={activePanel === panel}
            title={label}
            className={`rounded p-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 ${
              activePanel === panel
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:bg-slate-800/40 hover:text-white'
            }`}
          >
            {icon}
          </button>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Paneles del IDE" className="flex flex-col gap-1 p-2">
      <SidebarGroup
        title="Desarrollo"
        icon={<Folder size={14} />}
        color="blue"
        defaultExpanded={true}
      >
        <PanelButton panel="explorer" icon={<Folder size={12} />} label="Explorador" />
        <PanelButton panel="search" icon={<Search size={12} />} label="Búsqueda" />
        <PanelButton panel="git" icon={<Activity size={12} />} label="Git" />
      </SidebarGroup>

      <SidebarGroup
        title="Testing & Calidad"
        icon={<Shield size={14} />}
        color="amber"
        defaultExpanded={true}
      >
        <PanelButton panel="problems" icon={<AlertCircle size={12} />} label="Problemas" />
        <PanelButton panel="activity" icon={<Activity size={12} />} label="Actividad" />
        <PanelButton panel="testing" icon={<Shield size={12} />} label="Testing" />
      </SidebarGroup>

      <SidebarGroup
        title="Análisis & Predicciones"
        icon={<Brain size={14} />}
        color="purple"
        defaultExpanded={true}
      >
        <PanelButton panel="predictions" icon={<Brain size={12} />} label="Predicciones" />
        <PanelButton panel="auto-discovery" icon={<Sparkles size={12} />} label="Auto Discovery" />
        <PanelButton panel="technical-debt" icon={<Zap size={12} />} label="Deuda Técnica" />
      </SidebarGroup>

      <SidebarGroup
        title="Experimentación"
        icon={<Dna size={14} />}
        color="emerald"
        defaultExpanded={false}
      >
        <PanelButton panel="biological-systems" icon={<Dna size={12} />} label="Biológicos" />
        <PanelButton panel="multiverse" icon={<Globe size={12} />} label="Multiverso" />
        <PanelButton panel="quantum-swarm" icon={<Zap size={12} />} label="Quantum Swarm" />
        <PanelButton panel="knowledge-synthesizer" icon={<Book size={12} />} label="Knowledge" />
        <PanelButton panel="energy-lab" icon={<Heart size={12} />} label="Energy Lab" />
      </SidebarGroup>

      <SidebarGroup
        title="Excelencia"
        icon={<Sparkles size={14} />}
        color="blue"
        defaultExpanded={true}
      >
        <PanelButton panel="workflows" icon={<Play size={12} />} label="Workflows" />
        <PanelButton panel="metrics" icon={<Activity size={12} />} label="Métricas" />
        <PanelButton panel="voice-commands" icon={<Sparkles size={12} />} label="Comandos de Voz" />
      </SidebarGroup>
    </nav>
  );
}
