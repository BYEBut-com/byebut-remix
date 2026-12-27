'use client';

import { useState } from 'react';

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

const Layers = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 17 12 22 22 17" />
    <polyline points="2 12 12 17 22 12" />
  </svg>
);

const Terminal = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" y1="19" x2="20" y2="19" />
  </svg>
);

const Radar = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <path d="M19.07 4.93A10 10 0 0 0 6.99 3.34" />
    <path d="M4 6h.01" />
    <path d="M2.29 9.62A10 10 0 1 0 21.31 8.35" />
    <path d="M16.24 7.76A6 6 0 1 0 8.23 16.67" />
    <path d="M12 18h.01" />
    <path d="M17.99 11.66A6 6 0 0 1 15.77 16.67" />
    <circle cx="12" cy="12" r="2" />
    <path d="m13.41 10.59 5.66-5.66" />
  </svg>
);

const TrendingUp = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </svg>
);

const Atom = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <circle cx="12" cy="12" r="1" />
    <path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z" />
    <path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z" />
  </svg>
);

const Orbit = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <circle cx="12" cy="12" r="3" />
    <circle cx="19" cy="5" r="2" />
    <circle cx="5" cy="19" r="2" />
    <path d="M10.4 21.9a10 10 0 0 0 9.9-15.4" />
    <path d="M13.5 2.1a10 10 0 0 0-9.8 15.4" />
  </svg>
);

const Box = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5" />
    <path d="M12 22V12" />
  </svg>
);

const MessageSquare = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

const Mic = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <line x1="12" y1="19" x2="12" y2="23" />
    <line x1="8" y1="23" x2="16" y2="23" />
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
  | 'topology-3d'
  | 'auto-discovery'
  | 'technical-debt'
  | 'local-rust'
  | 'full-stack'
  | 'continuous-learning'
  | 'tech-radar'
  | 'biological-systems'
  | 'multiverse'
  | 'quantum-swarm'
  | 'quantum-speculative'
  | 'knowledge-synthesizer'
  | 'evolution-ledger'
  | 'energy-lab'
  | 'chat-build'
  | 'self-play'
  | 'workflows'
  | 'duo-playground'
  | 'nervio-monitor'
  | 'metrics'
  | 'voice-commands'
  | 'audio-recorder'
  | 'panel-order';

export interface SemanticSidebarProps {
  activePanel: SidebarMode;
  onPanelSelect: (panel: SidebarMode) => void;
  collapsed?: boolean;
  onOpenSettings?: () => void;
  visibleModes?: SidebarMode[];
}

// ─── Activity bar items (used in both collapsed and expanded modes) ────────────
interface ActivityItem {
  panel: SidebarMode;
  label: string;
  icon: React.ReactNode;
}

const GitBranch = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <circle cx="6" cy="3" r="2" />
    <circle cx="18" cy="19" r="2" />
    <circle cx="18" cy="5" r="2" />
    <path d="M8 3h6a2 2 0 0 1 2 2v9" />
    <path d="M8 3v12a2 2 0 0 0 2 2h8" />
  </svg>
);

const SettingsIcon = ({ size = 16, className = '' }: { size?: number; className?: string }) => (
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
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

const ACTIVITY_GROUPS: Array<{ items: ActivityItem[] }> = [
  {
    items: [
      { panel: 'explorer', label: 'Archivos', icon: <Folder size={17} /> },
      { panel: 'search', label: 'Búsqueda', icon: <Search size={17} /> },
      { panel: 'git', label: 'Control de Fuente', icon: <GitBranch size={17} /> },
    ],
  },
  {
    items: [
      { panel: 'problems', label: 'Problemas', icon: <AlertCircle size={17} /> },
      { panel: 'activity', label: 'Actividad', icon: <Activity size={17} /> },
      { panel: 'testing', label: 'Testing', icon: <Shield size={17} /> },
    ],
  },
  {
    items: [
      { panel: 'predictions', label: 'Predicciones', icon: <Brain size={17} /> },
      { panel: 'self-play', label: 'Self-Play', icon: <Activity size={17} /> },
      { panel: 'auto-discovery', label: 'Auto Discovery', icon: <Sparkles size={17} /> },
      { panel: 'evolution-ledger', label: 'Evolución', icon: <Dna size={17} /> },
      { panel: 'technical-debt', label: 'Deuda Técnica', icon: <Zap size={17} /> },
      { panel: 'chat-build', label: 'Chat Build', icon: <MessageSquare size={17} /> },
    ],
  },
  {
    items: [
      { panel: 'app-generator', label: 'App Generator', icon: <FileText size={17} /> },
      { panel: 'full-stack', label: 'Full Stack', icon: <Layers size={17} /> },
      { panel: 'local-rust', label: 'Local Rust', icon: <Terminal size={17} /> },
      { panel: 'tech-radar', label: 'Tech Radar', icon: <Radar size={17} /> },
      { panel: 'continuous-learning', label: 'Aprendizaje', icon: <TrendingUp size={17} /> },
    ],
  },
  {
    items: [
      { panel: 'workflows', label: 'Workflows', icon: <Play size={17} /> },
      { panel: 'duo-playground', label: 'Duo', icon: <MessageSquare size={17} /> },
      { panel: 'nervio-monitor', label: 'Nervio', icon: <Activity size={17} /> },
      { panel: 'metrics', label: 'Métricas', icon: <Activity size={17} /> },
      { panel: 'voice-commands', label: 'Voz', icon: <Sparkles size={17} /> },
      { panel: 'audio-recorder', label: 'Audio', icon: <Mic size={17} /> },
    ],
  },
  {
    items: [
      { panel: 'biological-systems', label: 'Biológicos', icon: <Dna size={17} /> },
      { panel: 'multiverse', label: 'Multiverso', icon: <Globe size={17} /> },
      { panel: 'quantum-swarm', label: 'Quantum Swarm', icon: <Atom size={17} /> },
      { panel: 'quantum-speculative', label: 'Quantum Spec.', icon: <Orbit size={17} /> },
      { panel: 'knowledge-synthesizer', label: 'Knowledge', icon: <Book size={17} /> },
      { panel: 'energy-lab', label: 'Energy Lab', icon: <Heart size={17} /> },
      { panel: 'topology-3d', label: 'Topología 3D', icon: <Box size={17} /> },
    ],
  },
];

// ─── Collapsible group for expanded mode ─────────────────────────────────────
function PanelGroup({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-3 py-[5px] text-[10px] font-semibold uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-colors select-none"
      >
        <svg
          width={8}
          height={8}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
        {title}
      </button>
      {open && <div className="py-0.5">{children}</div>}
    </div>
  );
}

// ─── Panel button for expanded mode ──────────────────────────────────────────
function PanelBtn({
  panel,
  icon,
  label,
  active,
  onSelect,
}: {
  panel: SidebarMode;
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onSelect: (p: SidebarMode) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(panel)}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`w-full flex items-center gap-2.5 rounded-md transition-all duration-100 text-[11.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 ${
        active
          ? 'bg-slate-700/50 text-white font-medium'
          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
      }`}
      style={{ padding: '5px 12px 5px 14px' }}
    >
      <span
        className={`shrink-0 ${active ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-300'}`}
      >
        {icon}
      </span>
      <span className="truncate leading-none">{label}</span>
    </button>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────
export function SemanticSidebar({
  activePanel,
  onPanelSelect,
  collapsed = false,
  onOpenSettings,
  visibleModes,
}: SemanticSidebarProps) {
  const filteredGroups = visibleModes
    ? ACTIVITY_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => visibleModes.includes(item.panel)),
      })).filter((group) => group.items.length > 0)
    : ACTIVITY_GROUPS;
  // ── Collapsed: VS Code Activity Bar — icons only with tooltip + active indicator
  if (collapsed) {
    return (
      <nav
        aria-label="Actividad del IDE"
        className="flex h-full w-12 flex-col justify-between items-center py-2 bg-[#0B0F19] border-r border-white/[0.08] select-none shrink-0"
      >
        {/* Top: Tool Icons */}
        <div className="flex flex-col items-center w-full overflow-y-auto no-scrollbar gap-0.5">
          {filteredGroups.map((group, gi) => (
            <div key={gi} className="flex flex-col items-center w-full">
              {group.items.map(({ panel, label, icon }) => {
                const isActive = activePanel === panel;
                return (
                  <button
                    key={panel}
                    type="button"
                    onClick={() => onPanelSelect(panel)}
                    aria-label={label}
                    aria-pressed={isActive}
                    title={label}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 ${
                      isActive
                        ? 'bg-blue-600/20 text-blue-400'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[2px] bg-blue-500 rounded-r" />
                    )}
                    {icon}
                  </button>
                );
              })}
              {gi < filteredGroups.length - 1 && (
                <div className="my-1.5 w-6 border-t border-white/[0.08]" />
              )}
            </div>
          ))}
        </div>

        {/* Bottom: Settings & Diagnostics */}
        <div className="flex flex-col items-center w-full pt-2 border-t border-white/[0.08] shrink-0 gap-1">
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Configuración"
            title="Configuración"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
          >
            <SettingsIcon size={18} />
          </button>
        </div>
      </nav>
    );
  }

  // ── Expanded: grouped collapsible panels
  return (
    <nav aria-label="Paneles del IDE" className="py-1.5">
      <PanelGroup title="Explorador" defaultOpen={true}>
        <PanelBtn
          panel="explorer"
          icon={<Folder size={13} />}
          label="Archivos"
          active={activePanel === 'explorer'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="search"
          icon={<Search size={13} />}
          label="Búsqueda"
          active={activePanel === 'search'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="git"
          icon={<GitBranch size={13} />}
          label="Control de Fuente"
          active={activePanel === 'git'}
          onSelect={onPanelSelect}
        />
      </PanelGroup>

      <PanelGroup title="Diagnósticos" defaultOpen={true}>
        <PanelBtn
          panel="problems"
          icon={<AlertCircle size={13} />}
          label="Problemas"
          active={activePanel === 'problems'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="activity"
          icon={<Activity size={13} />}
          label="Actividad"
          active={activePanel === 'activity'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="testing"
          icon={<Shield size={13} />}
          label="Testing"
          active={activePanel === 'testing'}
          onSelect={onPanelSelect}
        />
      </PanelGroup>

      <PanelGroup title="Inteligencia" defaultOpen={true}>
        <PanelBtn
          panel="predictions"
          icon={<Brain size={13} />}
          label="Predicciones"
          active={activePanel === 'predictions'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="auto-discovery"
          icon={<Sparkles size={13} />}
          label="Auto Discovery"
          active={activePanel === 'auto-discovery'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="evolution-ledger"
          icon={<Dna size={13} />}
          label="Evolución"
          active={activePanel === 'evolution-ledger'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="technical-debt"
          icon={<Zap size={13} />}
          label="Deuda Técnica"
          active={activePanel === 'technical-debt'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="chat-build"
          icon={<MessageSquare size={13} />}
          label="Chat Build"
          active={activePanel === 'chat-build'}
          onSelect={onPanelSelect}
        />
      </PanelGroup>

      <PanelGroup title="Generación" defaultOpen={false}>
        <PanelBtn
          panel="app-generator"
          icon={<FileText size={13} />}
          label="App Generator"
          active={activePanel === 'app-generator'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="full-stack"
          icon={<Layers size={13} />}
          label="Full Stack"
          active={activePanel === 'full-stack'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="local-rust"
          icon={<Terminal size={13} />}
          label="Local Rust"
          active={activePanel === 'local-rust'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="tech-radar"
          icon={<Radar size={13} />}
          label="Tech Radar"
          active={activePanel === 'tech-radar'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="continuous-learning"
          icon={<TrendingUp size={13} />}
          label="Aprendizaje"
          active={activePanel === 'continuous-learning'}
          onSelect={onPanelSelect}
        />
      </PanelGroup>

      <PanelGroup title="Excelencia" defaultOpen={true}>
        <PanelBtn
          panel="workflows"
          icon={<Play size={13} />}
          label="Workflows"
          active={activePanel === 'workflows'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="duo-playground"
          icon={<MessageSquare size={13} />}
          label="Duo"
          active={activePanel === 'duo-playground'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="nervio-monitor"
          icon={<Activity size={13} />}
          label="Nervio"
          active={activePanel === 'nervio-monitor'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="metrics"
          icon={<Activity size={13} />}
          label="Métricas"
          active={activePanel === 'metrics'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="voice-commands"
          icon={<Sparkles size={13} />}
          label="Comandos de Voz"
          active={activePanel === 'voice-commands'}
          onSelect={onPanelSelect}
        />
      </PanelGroup>

      <PanelGroup title="Lab" defaultOpen={false}>
        <PanelBtn
          panel="biological-systems"
          icon={<Dna size={13} />}
          label="Biológicos"
          active={activePanel === 'biological-systems'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="multiverse"
          icon={<Globe size={13} />}
          label="Multiverso"
          active={activePanel === 'multiverse'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="quantum-swarm"
          icon={<Atom size={13} />}
          label="Quantum Swarm"
          active={activePanel === 'quantum-swarm'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="quantum-speculative"
          icon={<Orbit size={13} />}
          label="Quantum Speculative"
          active={activePanel === 'quantum-speculative'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="knowledge-synthesizer"
          icon={<Book size={13} />}
          label="Knowledge"
          active={activePanel === 'knowledge-synthesizer'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="energy-lab"
          icon={<Heart size={13} />}
          label="Energy Lab"
          active={activePanel === 'energy-lab'}
          onSelect={onPanelSelect}
        />
        <PanelBtn
          panel="topology-3d"
          icon={<Box size={13} />}
          label="Topología 3D"
          active={activePanel === 'topology-3d'}
          onSelect={onPanelSelect}
        />
      </PanelGroup>
    </nav>
  );
}
