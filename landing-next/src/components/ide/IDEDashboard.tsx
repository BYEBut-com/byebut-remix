'use client';

import { useState, useCallback, useEffect, useTransition, useRef, Suspense } from 'react';
import React from 'react';
import Editor from '@monaco-editor/react';
import { ByeButAgentConsole } from '../agent/ByeButAgentConsole';
import { authenticatedFetch } from '@/lib/api';
import { filterTreeByQuery, fuzzyMatchScore, parseFavoritePaths } from './ideSearch';
import {
  closeTerminalSession,
  createTerminalSession,
  updateTerminalInput,
  updateTerminalOutput,
} from './terminalSessions';
import type { IDETerminalSession } from './terminalSessions';
import { reorderEditorTabs } from './editorTabs';
import {
  DEFAULT_IDE_EDITOR_PREFERENCES,
  IDE_EDITOR_PREFERENCES_KEY,
  parseIDEEditorPreferences,
} from './editorPreferences';
import type { IDEEditorPreferences } from './editorPreferences';
// Self-contained SVG Icons to eliminate module factory cache issues
import dynamic from 'next/dynamic';

// Dynamic code-split panels to reduce initial bundle and improve TBT
const PredictionsPanel = dynamic(() => import('./PredictionsPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Cargando Predictions...</div>
  ),
  ssr: false,
});
const DRPStatusPanel = dynamic(() => import('./DRPStatusPanel').then((m) => m.DRPStatusPanel), {
  ssr: false,
});
const DRPSmokeTestPanel = dynamic(
  () => import('./DRPSmokeTestPanel').then((m) => m.DRPSmokeTestPanel),
  {
    ssr: false,
  }
);
const AppGeneratorPanel = dynamic(() => import('./AppGeneratorPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Cargando App Generator...</div>
  ),
  ssr: false,
});
const ChatBuildPanel = dynamic(
  () => import('../agent/ChatBuildPanel').then((m) => m.ChatBuildPanel),
  {
    loading: () => (
      <div className="p-4 text-xs font-mono text-slate-400 flex items-center gap-2">
        <div className="w-3 h-3 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
        Cargando Build Mode...
      </div>
    ),
    ssr: false,
  }
);
const AutoDiscoveryPanel = dynamic(() => import('./AutoDiscoveryPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Cargando Auto Discovery...</div>
  ),
  ssr: false,
});
const TechnicalDebtPanel = dynamic(() => import('./TechnicalDebtPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Cargando Technical Debt...</div>
  ),
  ssr: false,
});
const FullStackPanel = dynamic(() => import('./FullStackPanel'), {
  loading: () => <div className="p-4 text-xs font-mono text-slate-400">Cargando Full Stack...</div>,
  ssr: false,
});
const LocalRustPanel = dynamic(() => import('./LocalRustPanel'), {
  loading: () => <div className="p-4 text-xs font-mono text-slate-400">Cargando Local Rust...</div>,
  ssr: false,
});
const ContinuousLearningPanel = dynamic(() => import('./ContinuousLearningPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Cargando Continuous Learning...</div>
  ),
  ssr: false,
});
const TechRadarPanel = dynamic(() => import('./TechRadarPanel'), {
  loading: () => <div className="p-4 text-xs font-mono text-slate-400">Cargando Tech Radar...</div>,
  ssr: false,
});
const SettingsPanel = dynamic(() => import('./SettingsPanel').then((m) => m.SettingsPanel), {
  ssr: false,
});
const BiologicalSystemsPanel = dynamic(() => import('./BiologicalSystemsPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Cargando Organismo Biológico...</div>
  ),
  ssr: false,
});
const MultiversePanel = dynamic(() => import('./MultiversePanel').then((m) => m.MultiversePanel), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Sintonizando Multiverso Cuántico...</div>
  ),
  ssr: false,
});

const QuantumSwarmPanel = dynamic(() => import('./QuantumSwarmPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Activando Quantum Swarm Copilot...</div>
  ),
  ssr: false,
});

const BiologicalHealingPanel = dynamic(
  () => import('./BiologicalHealingPanel').then((m) => m.BiologicalHealingPanel),
  {
    loading: () => (
      <div className="p-4 text-xs font-mono text-slate-400">
        Inicializando Biological Self-Healing...
      </div>
    ),
    ssr: false,
  }
);

const KnowledgeSynthesizerPanel = dynamic(
  () => import('./KnowledgeSynthesizerPanel').then((m) => m.KnowledgeSynthesizerPanel),
  {
    loading: () => (
      <div className="p-4 text-xs font-mono text-slate-400">Cargando Knowledge Synthesizer...</div>
    ),
    ssr: false,
  }
);

const EnergyDiscoveryLabPanel = dynamic(() => import('./EnergyDiscoveryLabPanel'), {
  loading: () => (
    <div className="p-4 text-xs font-mono text-slate-400">Iniciando Quantum Energy Lab...</div>
  ),
  ssr: false,
});

// Loading fallback component for Suspense
const PanelLoadingFallback = ({ name }: { name: string }) => (
  <div className="p-4 text-xs font-mono text-slate-400 flex items-center gap-2">
    <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
    Cargando {name}...
  </div>
);
import { IDEPredictorBar } from './IDEPredictorBar';
import { IDEIconButton, IDEActionButton, IDEStatusBar, IDEPanelHeader } from './IDEDesignSystem';
import { IDEResizeHandle } from './IDEResizeHandle';
import { IDE_SIDEBAR_WIDTH, normalizeIDESidebarWidth, parseIDESidebarWidth } from './sidebarWidth';

// Self-contained SVG Icons to eliminate module factory cache issues
interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const FileText = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </svg>
);

const Terminal = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <polyline points="4 17 10 11 4 5" />
    <line x1="12" y1="19" x2="20" y2="19" />
  </svg>
);

const BrainIcon = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
    <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
    <path d="M12 5v13" />
  </svg>
);

const Folder = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
  </svg>
);

const BookIcon = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
    <path d="M6 6h10" />
    <path d="M6 10h10" />
  </svg>
);

const DnaIcon = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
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

const FolderOpen = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
  </svg>
);

const File = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
  </svg>
);

const Search = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const ChevronRight = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

const ChevronDown = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const ChevronLeft = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="m15 18-6-6-6-6" />
  </svg>
);

const ChevronUp = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="m18 15-6-6-6-6" />
  </svg>
);

const GitBranch = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <circle cx="6" cy="3" r="2" />
    <circle cx="18" cy="19" r="2" />
    <circle cx="18" cy="5" r="2" />
    <path d="M8 3h6a2 2 0 0 1 2 2v9" />
    <path d="M8 3v12a2 2 0 0 0 2 2h8" />
  </svg>
);

const X = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

const CheckCircle = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <path d="m9 11 3 3L22 4" />
  </svg>
);

const AlertCircle = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const ShieldCheck = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M12 3 5 6v6c0 5 3.4 9.4 7 11 3.6-1.6 7-6 7-11V6l-7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const Clock = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const Activity = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

const Minimize2 = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="21" y2="3" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

const Maximize2 = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

const Sparkles = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
  </svg>
);

const Play = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <polygon points="6 3 20 12 6 21 6 3" />
  </svg>
);

const RefreshCw = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </svg>
);

const Save = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
    <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
    <path d="M7 3v4a1 1 0 0 0 1 1h7" />
  </svg>
);

const ShieldAlert = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const ExternalLink = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </svg>
);

const Columns = ({ size = 16, className = '', ...props }: IconProps) => (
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
    {...props}
  >
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <line x1="12" y1="3" x2="12" y2="21" />
  </svg>
);

// Custom scrollbar styles
const customScrollbarStyles = `
  .custom-scrollbar::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  .custom-scrollbar::-webkit-scrollbar-track {
    background: rgba(15, 23, 42, 0.6);
    border-radius: 3px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: rgba(71, 85, 105, 0.6);
    border-radius: 3px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: rgba(100, 116, 139, 0.9);
  }
`;

// Monaco Editor Premium Dark Theme
const monacoPremiumTheme = {
  base: 'vs-dark' as const,
  inherit: true,
  rules: [
    { token: '', foreground: 'D4D4D4', background: '0B0F19' },
    { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'C084FC' },
    { token: 'string', foreground: '86EFAC' },
    { token: 'number', foreground: 'FDBA74' },
    { token: 'type', foreground: '38BDF8' },
    { token: 'function', foreground: '60A5FA' },
    { token: 'delimiter.bracket', foreground: '93C5FD', fontStyle: 'bold' },
  ],
  colors: {
    'editor.background': '#0B0F19',
    'editorLineNumber.foreground': '#475569',
    'editorLineNumber.activeForeground': '#94A3B8',
    'editorCursor.foreground': '#38BDF8',
    'editor.selectionBackground': '#1E3A5F88',
    'editor.inactiveSelectionBackground': '#1E293B55',
  },
};

// Inject custom scrollbar styles safely
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = customScrollbarStyles;
  document.head.appendChild(style);
}

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: FileNode[];
  expanded?: boolean;
  hasChildren?: boolean;
  loaded?: boolean;
}

interface OpenTab {
  path: string;
  name: string;
}

interface ProblemItem {
  id: string;
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  category?: string;
  suggestedFix?: string;
}

interface GitChange {
  file: string;
  status: 'modified' | 'added' | 'deleted';
  changes: number;
}

interface DevelopmentTask {
  id: string;
  label: string;
  command: string;
  workingDirectory: string;
  tone: 'emerald' | 'blue' | 'amber' | 'purple';
}

interface ActivityEntry {
  id: string;
  title: string;
  detail: string;
  command?: string;
  workingDirectory?: string;
  status: 'running' | 'success' | 'error' | 'info';
  timestamp: string;
  file?: string;
  output?: string;
  repeat?: () => void;
  rating?: 'up' | 'down';
}

interface SearchItem {
  file: string;
  line?: number;
  snippet?: string;
}

const DEVELOPMENT_TASKS: DevelopmentTask[] = [
  {
    id: 'rust-check',
    label: 'Cargo Check (Rust)',
    command: 'cargo check --bin byebut-sidecar',
    workingDirectory: 'rust-sidecar',
    tone: 'amber',
  },
  {
    id: 'rust-tests',
    label: 'Tests Rust',
    command: 'cargo test --lib',
    workingDirectory: 'rust-sidecar',
    tone: 'amber',
  },
  {
    id: 'frontend-types',
    label: 'Next Type-Check',
    command: 'npm run type-check',
    workingDirectory: 'landing-next',
    tone: 'blue',
  },
  {
    id: 'frontend-lint',
    label: 'Lint Frontend',
    command: 'npm run lint -- --quiet',
    workingDirectory: 'landing-next',
    tone: 'blue',
  },
  {
    id: 'git-status',
    label: 'Git Status',
    command: 'git status --short',
    workingDirectory: '.',
    tone: 'emerald',
  },
  {
    id: 'git-diff',
    label: 'Git Diff Resumen',
    command: 'git diff --stat',
    workingDirectory: '.',
    tone: 'purple',
  },
];

function getLanguageFromPath(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'rs':
      return 'rust';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'jsx':
      return 'javascript';
    case 'py':
      return 'python';
    case 'json':
      return 'json';
    case 'md':
      return 'markdown';
    case 'toml':
    case 'ini':
      return 'ini';
    case 'sql':
      return 'sql';
    case 'css':
      return 'css';
    case 'html':
      return 'html';
    case 'sh':
    case 'ps1':
      return 'shell';
    default:
      return 'plaintext';
  }
}

function getChangeSummary(before: string, after: string) {
  const beforeLines = before ? before.split('\n') : [];
  const afterLines = after ? after.split('\n') : [];
  const commonLines = Math.min(beforeLines.length, afterLines.length);
  let changedLines = 0;

  for (let index = 0; index < commonLines; index += 1) {
    if (beforeLines[index] !== afterLines[index]) changedLines += 1;
  }

  return {
    added: Math.max(afterLines.length - commonLines, 0) + changedLines,
    removed: Math.max(beforeLines.length - commonLines, 0) + changedLines,
    total: before === after ? 0 : 1,
  };
}

function getDiffLines(before: string, after: string) {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  const lines: Array<{ type: 'added' | 'removed' | 'context'; text: string }> = [];
  const maxLines = Math.max(beforeLines.length, afterLines.length);

  for (let index = 0; index < maxLines; index += 1) {
    const previous = beforeLines[index];
    const next = afterLines[index];
    if (previous === next) {
      lines.push({ type: 'context', text: next ?? '' });
    } else {
      if (previous !== undefined) lines.push({ type: 'removed', text: previous });
      if (next !== undefined) lines.push({ type: 'added', text: next });
    }
  }

  return lines;
}

export function IDEDashboard() {
  const [activePanel, setActivePanel] = useState<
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
  >('explorer');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const draggedTabPathRef = useRef<string | null>(null);
  const [editorContent, setEditorContent] = useState<string>('');
  const [originalContent, setOriginalContent] = useState<string>('');
  const [showSaveReview, setShowSaveReview] = useState(false);
  const [runningTask, setRunningTask] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [rustAgent, setRustAgent] = useState<{
    status: string;
    version?: string;
    capabilities: string[];
  }>({ status: 'connecting', capabilities: [] });
  const [problems, setProblems] = useState<ProblemItem[]>([]);
  const [isInspecting, setIsInspecting] = useState(false);
  const [gitChanges, setGitChanges] = useState<GitChange[]>([]);
  const [showAgent, setShowAgent] = useState(false);
  const [showAgentLoaded, setShowAgentLoaded] = useState(false);
  const [agentMaximized, setAgentMaximized] = useState(false);
  const [fileTree, setFileTree] = useState<FileNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeSearchQuery, setTreeSearchQuery] = useState('');
  const [favoritePaths, setFavoritePaths] = useState<string[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [editorPreferences, setEditorPreferences] = useState<IDEEditorPreferences>(
    DEFAULT_IDE_EDITOR_PREFERENCES
  );
  const [editorPreferencesLoaded, setEditorPreferencesLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'files' | 'content'>('all');
  const [recentFiles, setRecentFiles] = useState<string[]>([]);

  // ─── Panel visibility/collapse states ─────────────────────────────────
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarMaximized, setSidebarMaximized] = useState(false);
  const [agentCollapsed, setAgentCollapsed] = useState(false);
  const [agentCompactMode, setAgentCompactMode] = useState(false);
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const [systemHealthCollapsed, setSystemHealthCollapsed] = useState(true); // Colapsado por defecto al inicio
  const [systemHealthHidden, setSystemHealthHidden] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandPaletteQuery, setCommandPaletteQuery] = useState('');
  const [quickOpenOpen, setQuickOpenOpen] = useState(false);
  const [quickOpenQuery, setQuickOpenQuery] = useState('');
  const [quickOpenSelectedIndex, setQuickOpenSelectedIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [terminalTabs, setTerminalTabs] = useState<IDETerminalSession[]>([
    createTerminalSession(1),
  ]);
  const [activeTerminalTab, setActiveTerminalTab] = useState(1);
  const nextTerminalIdRef = useRef(2);
  const activeTerminal = terminalTabs.find((tab) => tab.id === activeTerminalTab);
  const terminalOutput = activeTerminal?.output ?? [];
  const terminalInput = activeTerminal?.input ?? '';
  const setTerminalOutput: React.Dispatch<React.SetStateAction<string[]>> = useCallback(
    (update) => {
      setTerminalTabs((sessions) => updateTerminalOutput(sessions, activeTerminalTab, update));
    },
    [activeTerminalTab]
  );
  const setTerminalInput = useCallback(
    (input: string) => {
      setTerminalTabs((sessions) => updateTerminalInput(sessions, activeTerminalTab, input));
    },
    [activeTerminalTab]
  );
  const createTerminal = useCallback(() => {
    const newId = nextTerminalIdRef.current;
    nextTerminalIdRef.current += 1;
    setTerminalTabs((sessions) => [...sessions, createTerminalSession(newId)]);
    setActiveTerminalTab(newId);
  }, []);
  const closeTerminal = useCallback(
    (id: number) => {
      const next = closeTerminalSession(terminalTabs, activeTerminalTab, id);
      setTerminalTabs(next.sessions);
      setActiveTerminalTab(next.activeId);
    },
    [activeTerminalTab, terminalTabs]
  );

  // Split Editor state
  const [splitEditorEnabled, setSplitEditorEnabled] = useState(false);
  const [secondaryFile, setSecondaryFile] = useState<string | null>(null);
  const [secondaryContent, setSecondaryContent] = useState<string>('');
  const [secondaryOriginalContent, setSecondaryOriginalContent] = useState<string>('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; path: string } | null>(
    null
  );

  // Predictions Panel mode
  const [predictionsPanelCompact, setPredictionsPanelCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [primarySidebarVisible, setPrimarySidebarVisible] = useState(true);
  const [secondarySidebarVisible, setSecondarySidebarVisible] = useState(true);
  const [layoutMode, setLayoutMode] = useState<'classic' | 'compact' | 'focus'>('classic');
  const focusLayoutSnapshotRef = useRef<{
    sidebarCollapsed: boolean;
    sidebarWidth: number;
    secondarySidebarVisible: boolean;
    showAgent: boolean;
    terminalCollapsed: boolean;
    terminalHeight: number;
  } | null>(null);
  const [explorerMoreOpen, setExplorerMoreOpen] = useState(false);
  const [gitViewFilter, setGitViewFilter] = useState<'all' | 'modified' | 'added' | 'branch'>(
    'all'
  );
  const normalizeGitHubRepoUrl = useCallback((rawRemote: string) => {
    if (!rawRemote) return '';

    const cleaned = rawRemote
      .replace(/\.git$/, '')
      .replace(/^git@github\.com:/i, 'https://github.com/')
      .replace(/^ssh:\/\/git@github\.com\//i, 'https://github.com/')
      .replace(/^git@github\.com\//i, 'https://github.com/');

    const githubMatch = cleaned.match(/github\.com[/:]([^/]+)\/([^/]+)/i);
    if (!githubMatch) return '';

    return `https://github.com/${githubMatch[1]}/${githubMatch[2]}`;
  }, []);

  const [repoMeta, setRepoMeta] = useState({
    branch: 'main',
    baseBranch: 'main',
    remoteUrl: '',
    remoteLabel: 'Local workspace',
    githubRepoUrl: '',
    compareUrl: '',
    actionsUrl: '',
    workflowCount: 0,
    readyForPr: false,
  });
  const [workflowRuns, setWorkflowRuns] = useState<
    Array<{
      id: string;
      name: string;
      status: 'success' | 'failure' | 'queued' | 'in_progress' | 'unknown';
      runNumber: number | null;
      url: string;
      startedAt?: string;
    }>
  >([]);
  const workflowSummary = workflowRuns.reduce(
    (acc, run) => {
      if (run.status === 'success') acc.success += 1;
      if (run.status === 'failure') acc.failed += 1;
      if (run.status === 'queued' || run.status === 'in_progress' || run.status === 'unknown') {
        acc.pending += 1;
      }
      if (run.startedAt) {
        const timestamp = new Date(run.startedAt).getTime();
        if (!acc.lastRunAtMs || timestamp > acc.lastRunAtMs) {
          acc.lastRunAtMs = timestamp;
          acc.lastRunAt = run.startedAt;
        }
      }
      return acc;
    },
    {
      success: 0,
      failed: 0,
      pending: 0,
      lastRunAt: '',
      lastRunAtMs: 0,
    } as {
      success: number;
      failed: number;
      pending: number;
      lastRunAt: string;
      lastRunAtMs: number;
    }
  );
  const githubWorkflowNames = [
    'ci.yml',
    'ci-cd.yml',
    'ci-layers.yml',
    'ci-simple.yml',
    'deploy.yml',
    'deploy-staging.yml',
    'e2e-tests.yml',
    'e2e.yml',
    'test-and-build.yml',
    'security-snyk.yml',
  ];

  const [suiteResults, setSuiteResults] = useState([
    {
      name: 'TypeScript',
      status: 'queued',
      duration: 'pending',
      command: 'npm --prefix landing-next run type-check',
      workingDirectory: 'landing-next',
    },
    {
      name: 'Rust check',
      status: 'queued',
      duration: 'pending',
      command: 'cargo check --bin byebut-sidecar',
      workingDirectory: 'rust-sidecar',
    },
    {
      name: 'Frontend lint',
      status: 'queued',
      duration: 'pending',
      command: 'npm --prefix landing-next run lint',
      workingDirectory: 'landing-next',
    },
    {
      name: 'E2E smoke',
      status: 'queued',
      duration: 'pending',
      command: 'npm test -- --runInBand',
      workingDirectory: '.',
    },
  ]);

  // ─── Command Palette Commands ───────────────────────────────────────────
  const commands = [
    {
      id: 'explorer',
      label: 'Go to Explorer',
      shortcut: 'Ctrl+P',
      category: 'Navigation',
      action: () => setActivePanel('explorer'),
    },
    {
      id: 'search',
      label: 'Go to Search',
      shortcut: 'Ctrl+Shift+F',
      category: 'Navigation',
      action: () => setActivePanel('search'),
    },
    {
      id: 'problems',
      label: 'Go to Diagnostics',
      shortcut: '',
      category: 'Navigation',
      action: () => setActivePanel('problems'),
    },
    {
      id: 'activity',
      label: 'Go to Activity',
      shortcut: '',
      category: 'Navigation',
      action: () => setActivePanel('activity'),
    },
    {
      id: 'predictions',
      label: 'Go to Predictions',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('predictions'),
    },
    {
      id: 'app-generator',
      label: 'Go to App Generator',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('app-generator'),
    },
    {
      id: 'auto-discovery',
      label: 'Go to Auto Discovery',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('auto-discovery'),
    },
    {
      id: 'technical-debt',
      label: 'Go to Technical Debt',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('technical-debt'),
    },
    {
      id: 'local-rust',
      label: 'Go to Local Rust',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('local-rust'),
    },
    {
      id: 'full-stack',
      label: 'Go to Full Stack',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('full-stack'),
    },
    {
      id: 'quantum-swarm',
      label: 'Go to Quantum Swarm Copilot',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('quantum-swarm'),
    },
    {
      id: 'energy-lab',
      label: 'Go to Quantum Energy Discovery Lab',
      shortcut: '',
      category: 'Panels',
      action: () => setActivePanel('energy-lab'),
    },
    {
      id: 'toggle-sidebar',
      label: 'Toggle Sidebar',
      shortcut: 'Ctrl+B',
      category: 'Toggles',
      action: () => setSidebarCollapsed(!sidebarCollapsed),
    },
    {
      id: 'toggle-terminal',
      label: 'Toggle Terminal',
      shortcut: 'Ctrl+`',
      category: 'Toggles',
      action: () => setTerminalCollapsed(!terminalCollapsed),
    },
    {
      id: 'toggle-agent',
      label: 'Toggle Agent Console',
      shortcut: '',
      category: 'Toggles',
      action: () => setShowAgent(!showAgent),
    },
    {
      id: 'toggle-system-health',
      label: 'Toggle System Health',
      shortcut: '',
      category: 'Toggles',
      action: () => setSystemHealthCollapsed(!systemHealthCollapsed),
    },
    {
      id: 'toggle-split-editor',
      label: 'Toggle Split Editor',
      shortcut: 'Ctrl+\\',
      category: 'Toggles',
      action: () => setSplitEditorEnabled(!splitEditorEnabled),
    },
  ];

  const filteredCommands = commands
    .map((cmd) => ({ command: cmd, score: fuzzyMatchScore(commandPaletteQuery, cmd.label) }))
    .filter((result) => result.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .map((result) => result.command);

  const explorerQuickActions = [
    { label: 'New File', action: () => setActivePanel('explorer'), icon: FileText },
    { label: 'New Folder', action: () => setActivePanel('explorer'), icon: Folder },
    { label: 'Refresh', action: () => void loadWorkspaceTree(), icon: RefreshCw },
    { label: 'Search', action: () => setActivePanel('search'), icon: Search },
    { label: 'Source Control', action: () => setActivePanel('git'), icon: GitBranch },
    { label: 'Testing', action: () => setActivePanel('testing'), icon: CheckCircle },
    { label: 'GitHub', action: () => setActivePanel('git'), icon: ExternalLink },
  ];

  const explorerMoreGroups = [
    {
      label: 'Workspace',
      items: [
        { label: 'Open Folder', action: () => setActivePanel('explorer') },
        { label: 'Open Recent', action: () => setQuickOpenOpen(true) },
        { label: 'Save Workspace', action: () => setShowSaveReview(true) },
      ],
    },
    {
      label: 'Editor',
      items: [
        { label: 'Split Editor', action: () => setSplitEditorEnabled((v) => !v) },
        { label: 'Close Editor', action: () => setSelectedFile(null) },
        { label: 'Open in Secondary', action: () => setSecondarySidebarVisible(true) },
      ],
    },
    {
      label: 'Developer',
      items: [
        { label: 'Run Task', action: () => setActivePanel('local-rust') },
        { label: 'Extensions', action: () => setActivePanel('activity') },
        { label: 'Preferences', action: () => setSettingsOpen(true) },
      ],
    },
  ];

  const workspaceSummaryCards = [
    {
      label: 'Branch',
      value: repoMeta.branch,
      tone: 'cyan',
    },
    {
      label: 'Git',
      value: gitChanges.length > 0 ? `${gitChanges.length} files` : 'clean',
      tone: gitChanges.length > 0 ? 'amber' : 'emerald',
    },
    {
      label: 'Rust',
      value: rustAgent.status === 'offline' ? 'offline' : 'healthy',
      tone: rustAgent.status === 'offline' ? 'red' : 'emerald',
    },
    {
      label: 'Actions',
      value: `${DEVELOPMENT_TASKS.length} tasks`,
      tone: 'purple',
    },
  ];

  const isCompact = layoutMode === 'compact';
  const isFocus = layoutMode === 'focus';
  const workspaceDensity = isFocus ? 'focus' : isCompact ? 'compact' : 'comfortable';

  useEffect(() => {
    if (layoutMode === 'focus') {
      focusLayoutSnapshotRef.current ??= {
        sidebarCollapsed,
        sidebarWidth,
        secondarySidebarVisible,
        showAgent,
        terminalCollapsed,
        terminalHeight,
      };
      setSecondarySidebarVisible(false);
      setShowAgent(false);
      setTerminalCollapsed(true);
      setSidebarWidth((prev) => Math.min(prev, 240));
      return;
    }

    const focusSnapshot = focusLayoutSnapshotRef.current;
    if (focusSnapshot) {
      focusLayoutSnapshotRef.current = null;
      setSidebarCollapsed(focusSnapshot.sidebarCollapsed);
      setSidebarWidth(focusSnapshot.sidebarWidth);
      setSecondarySidebarVisible(focusSnapshot.secondarySidebarVisible);
      setShowAgent(focusSnapshot.showAgent);
      setTerminalCollapsed(focusSnapshot.terminalCollapsed);
      setTerminalHeight(focusSnapshot.terminalHeight);
    }

    if (layoutMode === 'compact') {
      setSidebarWidth((prev) => (prev < 220 ? prev : 220));
      setTerminalHeight((prev) => (prev > 160 ? 160 : prev));
    }
  }, [layoutMode]);

  const menuGroups = [
    {
      id: 'file',
      label: 'File',
      items: [
        { label: 'New File', action: () => setActivePanel('explorer') },
        { label: 'Open Folder', action: () => setActivePanel('explorer') },
        { label: 'Save', action: () => setShowSaveReview(true), shortcut: 'Ctrl+S' },
        { label: 'Close Editor', action: () => setSelectedFile(null), shortcut: 'Ctrl+W' },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { label: 'Undo', action: () => setEditorContent((prev) => prev), shortcut: 'Ctrl+Z' },
        { label: 'Redo', action: () => setEditorContent((prev) => prev), shortcut: 'Ctrl+Y' },
        {
          label: 'Find in Files',
          action: () => setActivePanel('search'),
          shortcut: 'Ctrl+Shift+F',
        },
        { label: 'Select All', action: () => setEditorContent((prev) => prev), shortcut: 'Ctrl+A' },
      ],
    },
    {
      id: 'selection',
      label: 'Selection',
      items: [
        { label: 'Expand Selection', action: () => setSplitEditorEnabled(true) },
        { label: 'Collapse Sidebar', action: () => setSidebarCollapsed((v) => !v) },
        { label: 'Toggle Split View', action: () => setSplitEditorEnabled((v) => !v) },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { label: 'Classic Layout', action: () => setLayoutMode('classic') },
        { label: 'Compact Layout', action: () => setLayoutMode('compact') },
        { label: 'Focus Layout', action: () => setLayoutMode('focus') },
        { label: 'Toggle Primary Sidebar', action: () => setPrimarySidebarVisible((v) => !v) },
        { label: 'Toggle Secondary Sidebar', action: () => setSecondarySidebarVisible((v) => !v) },
        { label: 'Toggle Panel', action: () => setShowAgent((v) => !v) },
        {
          label: 'Toggle Terminal',
          action: () => setTerminalCollapsed((v) => !v),
          shortcut: 'Ctrl+`',
        },
      ],
    },
    {
      id: 'go',
      label: 'Go',
      items: [
        { label: 'Explorer', action: () => setActivePanel('explorer') },
        { label: 'Search', action: () => setActivePanel('search') },
        { label: 'Problems', action: () => setActivePanel('problems') },
        { label: 'Testing', action: () => setActivePanel('testing') },
        { label: 'Source Control', action: () => setActivePanel('git') },
        { label: 'Predictions', action: () => setActivePanel('predictions') },
        { label: 'Organismo Biológico', action: () => setActivePanel('biological-systems') },
      ],
    },
    {
      id: 'run',
      label: 'Run',
      items: [
        {
          label: 'Run Current File',
          action: () => {
            if (!selectedFile) return;
            const ext = selectedFile.split('.').pop();
            let command = '';
            if (ext === 'rs') {
              command = `cargo run --bin ${selectedFile}`;
            } else if (ext === 'ts' || ext === 'tsx' || ext === 'js' || ext === 'jsx') {
              command = 'npm run dev';
            } else if (ext === 'py') {
              command = `python ${selectedFile}`;
            }
            if (command) void executeCommand(command);
          },
        },
        { label: 'Run Dev Task', action: () => setActivePanel('local-rust') },
        { label: 'Open Agent Console', action: () => setShowAgent(true) },
      ],
    },
    {
      id: 'terminal',
      label: 'Terminal',
      items: [
        {
          label: 'New Terminal',
          action: createTerminal,
        },
        { label: 'Toggle Terminal', action: () => setTerminalCollapsed((v) => !v) },
        { label: 'Clear Output', action: () => setTerminalOutput([]) },
      ],
    },
    {
      id: 'help',
      label: 'Help',
      items: [
        {
          label: 'Open Command Palette',
          action: () => setCommandPaletteOpen(true),
          shortcut: 'Ctrl+Shift+P',
        },
        { label: 'Quick Open', action: () => setQuickOpenOpen(true), shortcut: 'Ctrl+P' },
        { label: 'About ByeBut IDE', action: () => setActivePanel('activity') },
      ],
    },
  ];

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-menu-root]')) {
        setMenuOpen(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // ─── Quick Open Files ─────────────────────────────────────────────────
  const getAllFiles = (nodes: FileNode[]): string[] => {
    const files: string[] = [];
    const traverse = (node: FileNode) => {
      if (node.type === 'file') {
        files.push(node.path);
      }
      if (node.children) {
        node.children.forEach(traverse);
      }
    };
    nodes.forEach(traverse);
    return files;
  };

  const allFiles = getAllFiles(fileTree);
  const filteredFiles = allFiles
    .map((file) => ({ file, score: fuzzyMatchScore(quickOpenQuery, file) }))
    .filter((result) => result.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .map((result) => result.file)
    .slice(0, 10); // Limit to top 10 results

  // Combine recent files with filtered results
  const quickOpenResults = quickOpenQuery
    ? filteredFiles
    : [...new Set([...recentFiles.slice(0, 5), ...filteredFiles.slice(0, 5)])].slice(0, 10);

  // Reset selected index when query changes
  useEffect(() => {
    setQuickOpenSelectedIndex(0);
  }, [quickOpenQuery]);

  // ─── Keyboard shortcuts ─────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+P: Open command palette
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'P') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
        setCommandPaletteQuery('');
      }
      // Ctrl+B: Toggle sidebar
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        e.preventDefault();
        setSidebarCollapsed(!sidebarCollapsed);
      }
      // Ctrl+`: Toggle terminal
      if ((e.ctrlKey || e.metaKey) && e.key === '`') {
        e.preventDefault();
        setTerminalCollapsed(!terminalCollapsed);
      }
      // Ctrl+\: Toggle Split Editor
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setSplitEditorEnabled(!splitEditorEnabled);
      }
      // Ctrl+P: Quick Open (file search)
      if ((e.ctrlKey || e.metaKey) && e.key === 'p' && !e.shiftKey) {
        e.preventDefault();
        setQuickOpenOpen(true);
        setQuickOpenQuery('');
      }
      // Ctrl+Shift+F: Search
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'F') {
        e.preventDefault();
        setActivePanel('search');
      }
      // Escape: Close command palette, quick open, or panel
      if (e.key === 'Escape') {
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
          setCommandPaletteQuery('');
        } else if (quickOpenOpen) {
          setQuickOpenOpen(false);
          setQuickOpenQuery('');
          setQuickOpenSelectedIndex(0);
        } else if (activePanel !== 'explorer') {
          setActivePanel('explorer');
        }
      }
      // Quick Open keyboard navigation
      if (quickOpenOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setQuickOpenSelectedIndex((prev) => Math.min(prev + 1, quickOpenResults.length - 1));
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setQuickOpenSelectedIndex((prev) => Math.max(prev - 1, 0));
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          if (quickOpenResults[quickOpenSelectedIndex]) {
            void selectFile(quickOpenResults[quickOpenSelectedIndex]);
            setQuickOpenOpen(false);
            setQuickOpenQuery('');
            setQuickOpenSelectedIndex(0);
          }
        }
      }
      // F12: Go to Definition (placeholder - currently shows alert)
      if (e.key === 'F12') {
        e.preventDefault();
        if (selectedFile) {
          alert('Go to Definition - Funcionalidad pendiente de implementación con Monaco API');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarCollapsed, terminalCollapsed, activePanel, commandPaletteOpen]);

  // ─── Resizable panel dimensions ────────────────────────────────────────
  const [sidebarWidth, setSidebarWidth] = useState<number>(IDE_SIDEBAR_WIDTH.default);
  const [sidebarWidthLoaded, setSidebarWidthLoaded] = useState(false);
  const [agentWidth, setAgentWidth] = useState(400); // px, min 300 max 780
  const [terminalHeight, setTerminalHeight] = useState(176); // px, min 80 max 520

  useEffect(() => {
    try {
      setSidebarWidth(
        parseIDESidebarWidth(window.localStorage.getItem(IDE_SIDEBAR_WIDTH.storageKey))
      );
    } catch (error) {
      console.error('[IDE] No se pudo recuperar el ancho de la barra lateral:', error);
    } finally {
      setSidebarWidthLoaded(true);
    }

    try {
      setFavoritePaths(parseFavoritePaths(window.localStorage.getItem('byebut-ide-favorites')));
    } catch (error) {
      console.error('[IDE] No se pudieron recuperar los favoritos:', error);
    } finally {
      setFavoritesLoaded(true);
    }

    try {
      setEditorPreferences(
        parseIDEEditorPreferences(window.localStorage.getItem(IDE_EDITOR_PREFERENCES_KEY))
      );
    } catch (error) {
      console.error('[IDE] No se pudieron recuperar las preferencias del editor:', error);
    } finally {
      setEditorPreferencesLoaded(true);
    }

    try {
      const savedShowAgent = window.localStorage.getItem('byebut-ide-show-agent');
      setShowAgent(savedShowAgent === 'true');
    } catch (error) {
      console.error('[IDE] No se pudo recuperar el estado del agente:', error);
    } finally {
      setShowAgentLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!sidebarWidthLoaded) return;

    try {
      window.localStorage.setItem(IDE_SIDEBAR_WIDTH.storageKey, String(sidebarWidth));
    } catch (error) {
      console.error('[IDE] No se pudo guardar el ancho de la barra lateral:', error);
    }
  }, [sidebarWidth, sidebarWidthLoaded]);

  useEffect(() => {
    if (!favoritesLoaded) return;

    try {
      window.localStorage.setItem('byebut-ide-favorites', JSON.stringify(favoritePaths));
    } catch (error) {
      console.error('[IDE] No se pudieron guardar los favoritos:', error);
    }
  }, [favoritePaths, favoritesLoaded]);

  useEffect(() => {
    if (!editorPreferencesLoaded) return;

    try {
      window.localStorage.setItem(IDE_EDITOR_PREFERENCES_KEY, JSON.stringify(editorPreferences));
    } catch (error) {
      console.error('[IDE] No se pudieron guardar las preferencias del editor:', error);
    }
  }, [editorPreferences, editorPreferencesLoaded]);

  useEffect(() => {
    if (!showAgentLoaded) return;

    try {
      window.localStorage.setItem('byebut-ide-show-agent', String(showAgent));
    } catch (error) {
      console.error('[IDE] No se pudo guardar el estado del agente:', error);
    }
  }, [showAgent, showAgentLoaded]);

  const updateEditorPreferences = useCallback((preferences: Partial<IDEEditorPreferences>) => {
    setEditorPreferences((current) => ({ ...current, ...preferences }));
  }, []);

  const toggleFavorite = useCallback((path: string) => {
    setFavoritePaths((previous) =>
      previous.includes(path)
        ? previous.filter((favorite) => favorite !== path)
        : [...previous, path].slice(-100)
    );
  }, []);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragSidebarRef = useRef<{ active: boolean; startX: number; startWidth: number }>({
    active: false,
    startX: 0,
    startWidth: 0,
  });
  const dragAgentRef = useRef<{ active: boolean; startX: number; startWidth: number }>({
    active: false,
    startX: 0,
    startWidth: 0,
  });
  const dragTermRef = useRef<{ active: boolean; startY: number; startHeight: number }>({
    active: false,
    startY: 0,
    startHeight: 0,
  });

  // Global pointer-move / pointer-up handlers for all resizers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (dragSidebarRef.current.active) {
        const delta = e.clientX - dragSidebarRef.current.startX;
        setSidebarWidth(normalizeIDESidebarWidth(dragSidebarRef.current.startWidth + delta));
      }
      if (dragAgentRef.current.active) {
        const delta = dragAgentRef.current.startX - e.clientX; // drag left = wider
        setAgentWidth(Math.min(780, Math.max(300, dragAgentRef.current.startWidth + delta)));
      }
      if (dragTermRef.current.active) {
        const delta = dragTermRef.current.startY - e.clientY; // drag up = taller
        setTerminalHeight(Math.min(520, Math.max(80, dragTermRef.current.startHeight + delta)));
      }
    };
    const onUp = () => {
      dragSidebarRef.current.active = false;
      dragAgentRef.current.active = false;
      dragTermRef.current.active = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);
  const [searchResults, setSearchResults] = useState<SearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [, startTransition] = useTransition();

  const addActivity = useCallback((entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => {
    setActivity((current) =>
      [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          timestamp: new Date().toLocaleTimeString('es-UY', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
        ...current,
      ].slice(0, 40)
    );
  }, []);

  // Cargar árbol raíz del repositorio completo ByeBut Remix
  const loadWorkspaceTree = useCallback(async () => {
    setTreeLoading(true);
    try {
      const res = await fetch('/api/ide/tree');
      if (res.ok) {
        const data = await res.json();
        setFileTree(data.items || []);
        addActivity({
          title: 'Espacio de trabajo cargado',
          detail: `Repositorio raíz: ${data.rootName || 'ByeBut Remix'} (${(data.items || []).length} elementos)`,
          status: 'success',
        });
      } else {
        throw new Error('Error al listar directorio raíz');
      }
    } catch (err) {
      addActivity({
        title: 'Error al explorar workspace',
        detail: 'No se pudo conectar a la API del explorador',
        status: 'error',
      });
    } finally {
      setTreeLoading(false);
    }
  }, [addActivity]);

  useEffect(() => {
    void loadWorkspaceTree();
  }, [loadWorkspaceTree]);

  // Close context menu on click outside
  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Verificar estado del Rust Sidecar (:8080) - Conexión directa para IDE interno
  useEffect(() => {
    let cancelled = false;
    const rustApiUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

    const checkRust = async () => {
      try {
        // Conexión directa al Rust Sidecar sin pasar por Express (IDE interno)
        const res = await fetch(`${rustApiUrl}/health`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('health failed');
        const health = await res.json();

        let capabilities: string[] = [];
        try {
          const capRes = await fetch(`${rustApiUrl}/api/agent/capabilities`, {
            cache: 'no-store',
          });
          if (capRes.ok) {
            const capData = await capRes.json();
            capabilities = Object.values(capData.capabilities ?? {}).flatMap((items) =>
              Array.isArray(items) ? items : []
            ) as string[];
          }
        } catch {
          // ignore capabilities fetch error
        }

        if (!cancelled) {
          setRustAgent({
            status: health.status ?? 'healthy',
            version: health.version ?? '0.1.0',
            capabilities,
          });
        }
      } catch {
        if (!cancelled) {
          setRustAgent({ status: 'offline', capabilities: [] });
        }
      }
    };

    void checkRust();
    const interval = setInterval(() => {
      void checkRust();
    }, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // Expandir carpeta con lazy-loading
  const toggleFolder = useCallback(
    async (targetPath: string) => {
      // Buscar si ya está cargada
      const updateNodes = async (nodes: FileNode[]): Promise<FileNode[]> => {
        const updated: FileNode[] = [];
        for (const node of nodes) {
          if (node.path === targetPath) {
            const nextExpanded = !node.expanded;
            let children = node.children;

            if (nextExpanded && (!children || children.length === 0)) {
              try {
                const res = await fetch(`/api/ide/tree?path=${encodeURIComponent(targetPath)}`);
                if (res.ok) {
                  const data = await res.json();
                  children = data.items || [];
                }
              } catch (err) {
                // Subcarpeta failed to load; node marked as failed
              }
            }

            updated.push({
              ...node,
              expanded: nextExpanded,
              children: children || [],
              loaded: true,
            });
          } else if (node.children && targetPath.startsWith(node.path + '/')) {
            updated.push({
              ...node,
              children: await updateNodes(node.children),
            });
          } else {
            updated.push(node);
          }
        }
        return updated;
      };

      const newTree = await updateNodes(fileTree);
      setFileTree(newTree);
    },
    [fileTree]
  );

  // Seleccionar y abrir un archivo en el editor
  const selectFile = useCallback(
    async (path: string, target: 'primary' | 'secondary' = 'primary') => {
      if (target === 'primary') {
        setSelectedFile(path);
      } else {
        setSecondaryFile(path);
      }

      // Track recent files
      setRecentFiles((prev) => {
        const newRecent = [path, ...prev.filter((f) => f !== path)].slice(0, 10);
        return newRecent;
      });

      // Agregar a pestañas si no está ya
      setOpenTabs((prev) => {
        if (prev.some((t) => t.path === path)) return prev;
        return [...prev, { path, name: path.split('/').pop() || path }];
      });

      try {
        const res = await fetch(`/api/ide/file?path=${encodeURIComponent(path)}`);
        if (res.ok) {
          const data = await res.json();
          if (target === 'primary') {
            setEditorContent(data.content || '');
            setOriginalContent(data.content || '');
          } else {
            setSecondaryContent(data.content || '');
            setSecondaryOriginalContent(data.content || '');
          }
          setShowSaveReview(false);
          addActivity({
            title: 'Archivo cargado',
            detail: `${path} (${data.sizeBytes ?? 0} bytes)`,
            status: 'success',
            file: path,
          });
        } else {
          // Fallback a Rust Sidecar
          const rustRes = await authenticatedFetch('/api/agent/file/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path }),
          });
          if (rustRes.ok) {
            const rustData = await rustRes.json();
            if (target === 'primary') {
              setEditorContent(rustData.content || '');
              setOriginalContent(rustData.content || '');
            } else {
              setSecondaryContent(rustData.content || '');
              setSecondaryOriginalContent(rustData.content || '');
            }
            setShowSaveReview(false);
            addActivity({
              title: 'Archivo leído desde Rust Sidecar',
              detail: path,
              status: 'success',
              file: path,
            });
          } else {
            if (target === 'primary') {
              setEditorContent('// Error al leer archivo en el espacio de trabajo');
            } else {
              setSecondaryContent('// Error al leer archivo en el espacio de trabajo');
            }
            addActivity({
              title: 'Error de lectura',
              detail: `No se pudo abrir ${path}`,
              status: 'error',
              file: path,
            });
          }
        }
      } catch {
        if (target === 'primary') {
          setEditorContent('// Error de red al solicitar archivo');
        } else {
          setSecondaryContent('// Error de red al solicitar archivo');
        }
        addActivity({
          title: 'Fallo de conexión',
          detail: `No se pudo conectar para leer ${path}`,
          status: 'error',
          file: path,
        });
      }
    },
    [addActivity]
  );

  const closeTab = useCallback(
    (path: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setOpenTabs((prev) => {
        const filtered = prev.filter((t) => t.path !== path);
        if (selectedFile === path) {
          if (filtered.length > 0) {
            void selectFile(filtered[filtered.length - 1].path);
          } else {
            setSelectedFile(null);
            setEditorContent('');
            setOriginalContent('');
          }
        }
        return filtered;
      });
    },
    [selectedFile, selectFile]
  );

  const runShellCommand = useCallback(async (command: string, workingDirectory = '.') => {
    if (!command.trim()) {
      return {
        success: false,
        stdout: '',
        stderr: 'Comando vacío',
        execution_time_ms: 0,
      };
    }

    try {
      const res = await authenticatedFetch('/api/agent/shell/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          working_directory: workingDirectory,
          timeout_ms: 60000,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return {
          success: false,
          stdout: '',
          stderr: errData.error || `HTTP ${res.status}`,
          execution_time_ms: 0,
        };
      }

      const result = await res.json();
      return {
        success: !!result.success,
        stdout: result.stdout || '',
        stderr: result.stderr || '',
        execution_time_ms: result.execution_time_ms ?? 0,
      };
    } catch {
      return {
        success: false,
        stdout: '',
        stderr: 'No se pudo contactar con Rust Sidecar (8080)',
        execution_time_ms: 0,
      };
    }
  }, []);

  // Ejecutar comando en terminal (vía Rust Sidecar)
  const executeCommand = useCallback(
    async (command: string, workingDirectory = '.') => {
      if (!command.trim()) return;
      setTerminalOutput((prev) => [...prev, `$ ${command}`]);
      addActivity({
        title: 'Comando iniciado',
        detail: `${command} en [${workingDirectory}]`,
        command,
        workingDirectory,
        status: 'running',
      });

      const result = await runShellCommand(command, workingDirectory);
      const stdout = result.stdout || '';
      const stderr = result.stderr || '';
      const output = `${stdout}${stderr ? `\n${stderr}` : ''}`;

      setTerminalOutput((prev) => [...prev, output || '(sin salida)']);
      addActivity({
        title: result.success ? 'Comando finalizado con éxito' : 'Comando terminó con errores',
        detail: `${command} (${result.execution_time_ms ?? 0}ms)`,
        command,
        workingDirectory,
        status: result.success ? 'success' : 'error',
        output,
      });
    },
    [addActivity, runShellCommand, setTerminalOutput]
  );

  const runDevelopmentTask = useCallback(
    async (task: DevelopmentTask) => {
      setRunningTask(task.id);
      try {
        await executeCommand(task.command, task.workingDirectory);
      } finally {
        setRunningTask(null);
      }
    },
    [executeCommand]
  );

  // Guardar archivo
  const applySave = useCallback(async () => {
    if (!selectedFile) return;

    try {
      const res = await fetch('/api/ide/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: selectedFile,
          content: editorContent,
        }),
      });

      if (res.ok) {
        setOriginalContent(editorContent);
        setShowSaveReview(false);
        setTerminalOutput((prev) => [...prev, `✅ Archivo guardado: ${selectedFile}`]);
        addActivity({
          title: 'Archivo guardado',
          detail: selectedFile,
          status: 'success',
          file: selectedFile,
        });
      } else {
        // Fallback a Rust
        const rustRes = await authenticatedFetch('/api/agent/file/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: selectedFile,
            content: editorContent,
            create_dirs: false,
          }),
        });

        if (rustRes.ok) {
          setOriginalContent(editorContent);
          setShowSaveReview(false);
          setTerminalOutput((prev) => [...prev, `✅ Guardado vía Rust Sidecar: ${selectedFile}`]);
          addActivity({
            title: 'Archivo guardado vía Rust',
            detail: selectedFile,
            status: 'success',
            file: selectedFile,
          });
        } else {
          setTerminalOutput((prev) => [...prev, `❌ Error al escribir archivo: ${selectedFile}`]);
          addActivity({
            title: 'Fallo al guardar',
            detail: 'El motor no autorizó la escritura',
            status: 'error',
            file: selectedFile,
          });
        }
      }
    } catch {
      setTerminalOutput((prev) => [...prev, `❌ Error de red al guardar: ${selectedFile}`]);
      addActivity({
        title: 'Error de red',
        detail: 'No se pudo guardar el archivo',
        status: 'error',
        file: selectedFile,
      });
    }
  }, [selectedFile, editorContent, addActivity, setTerminalOutput]);

  // Búsqueda en el repositorio
  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetch(`/api/ide/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results || []);
      }
    } catch (err) {
      // Search operation failed
    } finally {
      setIsSearching(false);
    }
  }, []);

  const refreshSuiteResults = useCallback(async () => {
    const checks = [
      {
        name: 'TypeScript',
        command: 'npm --prefix landing-next run type-check',
        workingDirectory: 'landing-next',
      },
      {
        name: 'Rust check',
        command: 'cargo check --bin byebut-sidecar',
        workingDirectory: 'rust-sidecar',
      },
      {
        name: 'Frontend lint',
        command: 'npm --prefix landing-next run lint',
        workingDirectory: 'landing-next',
      },
      {
        name: 'E2E smoke',
        command: 'npm test -- --runInBand',
        workingDirectory: '.',
      },
    ];

    setSuiteResults((prev) =>
      prev.map((suite) => ({
        ...suite,
        status: 'running',
        duration: 'running',
      }))
    );

    for (const check of checks) {
      const result = await runShellCommand(check.command, check.workingDirectory);
      const status = result.success ? 'pass' : 'fail';
      const duration =
        result.execution_time_ms > 0
          ? `${String(Math.floor(result.execution_time_ms / 1000)).padStart(2, '0')}:${String(result.execution_time_ms % 60).padStart(2, '0')}`
          : 'running';

      setSuiteResults((prev) =>
        prev.map((suite) =>
          suite.name ===
          (check.name === 'TypeScript'
            ? 'TypeScript'
            : check.name === 'Rust check'
              ? 'Rust check'
              : check.name === 'Frontend lint'
                ? 'Frontend lint'
                : 'E2E smoke')
            ? { ...suite, status, duration }
            : suite
        )
      );
    }
  }, [runShellCommand]);

  const refreshGitHubStatus = useCallback(async () => {
    if (!repoMeta.githubRepoUrl) {
      setWorkflowRuns([]);
      return;
    }

    try {
      const repoPath = repoMeta.githubRepoUrl.replace(/^https?:\/\/github\.com\//i, '');
      const workflowRes = await fetch(
        `https://api.github.com/repos/${repoPath}/actions/workflows`,
        {
          headers: { Accept: 'application/vnd.github+json' },
        }
      );

      if (!workflowRes.ok) {
        setWorkflowRuns([]);
        return;
      }

      const workflowData = await workflowRes.json();
      const workflows = Array.isArray(workflowData?.workflows) ? workflowData.workflows : [];

      if (!workflows.length) {
        setWorkflowRuns([]);
        return;
      }

      const runsRes = await fetch(
        `https://api.github.com/repos/${repoPath}/actions/runs?per_page=10`,
        {
          headers: { Accept: 'application/vnd.github+json' },
        }
      );

      if (!runsRes.ok) {
        setWorkflowRuns([]);
        return;
      }

      const runsData = await runsRes.json();
      const runs = Array.isArray(runsData?.workflow_runs) ? runsData.workflow_runs : [];
      const mappedRuns = workflows.slice(0, 5).map((workflow: any) => {
        const run = runs.find(
          (item: any) => item.name === workflow.name || item.path === workflow.path
        );
        const status =
          run?.conclusion === 'success'
            ? 'success'
            : run?.conclusion === 'failure'
              ? 'failure'
              : run?.status === 'in_progress'
                ? 'in_progress'
                : run?.status === 'queued'
                  ? 'queued'
                  : 'unknown';

        return {
          id: String(run?.id ?? workflow.id ?? workflow.name),
          name: workflow.name || 'Workflow',
          status,
          runNumber: run?.run_number ?? null,
          url: run?.html_url || workflow.html_url || repoMeta.actionsUrl,
          startedAt: run?.created_at,
        };
      });

      setWorkflowRuns(mappedRuns);
    } catch {
      setWorkflowRuns([]);
    }
  }, [repoMeta.actionsUrl, repoMeta.githubRepoUrl]);

  const syncRepositoryStatus = useCallback(async () => {
    try {
      const [branchResult, remoteResult, statusResult, defaultBranchResult] = await Promise.all([
        runShellCommand('git branch --show-current', '.'),
        runShellCommand('git remote get-url origin || git remote -v | head -n 1', '.'),
        runShellCommand('git status --short', '.'),
        runShellCommand(
          'git remote show origin 2>nul | findstr /R /C:"HEAD branch:" 2>nul || git symbolic-ref --short refs/remotes/origin/HEAD 2>nul',
          '.'
        ),
      ]);

      const branchName = branchResult.stdout.trim() || 'main';
      const remoteText = remoteResult.stdout.trim() || '';
      const remoteLabel = remoteText.includes('github.com')
        ? remoteText.replace(/^https?:\/\//, '').replace(/\.git$/, '')
        : remoteText || 'Local workspace';
      const githubRepoUrl = normalizeGitHubRepoUrl(remoteText);
      const inferredBaseBranch =
        defaultBranchResult.stdout
          .split(/\r?\n/)
          .map((line: string) => line.trim())
          .find(
            (line: string) =>
              line.toLowerCase().includes('head branch:') || line.includes('origin/')
          )
          ?.replace(/^.*HEAD branch:\s*/i, '')
          ?.replace(/^.*origin\//, '')
          ?.trim() || 'main';
      const baseBranch = inferredBaseBranch || 'main';
      const compareUrl = githubRepoUrl
        ? branchName && branchName !== baseBranch
          ? `${githubRepoUrl}/compare/${baseBranch}...${branchName}?expand=1`
          : `${githubRepoUrl}/compare/${baseBranch}...${branchName || 'main'}?expand=1`
        : '';
      const actionsUrl = githubRepoUrl ? `${githubRepoUrl}/actions` : '';

      setRepoMeta({
        branch: branchName,
        baseBranch,
        remoteUrl: remoteText,
        remoteLabel,
        githubRepoUrl,
        compareUrl,
        actionsUrl,
        workflowCount: githubWorkflowNames.length,
        readyForPr: !!githubRepoUrl && branchName !== baseBranch,
      });

      const stdout = statusResult.stdout || '';
      const lines = stdout
        .split(/\r?\n/)
        .map((line: string) => line.trim())
        .filter(Boolean)
        .slice(0, 6);

      const nextChanges: GitChange[] = lines.map((line: string) => {
        const statusCode = line.slice(0, 2).trim();
        const file = line.slice(3).trim();
        const status: GitChange['status'] =
          statusCode === '??' ? 'added' : statusCode.startsWith('D') ? 'deleted' : 'modified';

        return {
          file,
          status,
          changes: 1,
        };
      });

      setGitChanges(nextChanges);
    } catch {
      setGitChanges([]);
      setRepoMeta({
        branch: 'main',
        baseBranch: 'main',
        remoteUrl: '',
        remoteLabel: 'Local workspace',
        githubRepoUrl: '',
        compareUrl: '',
        actionsUrl: '',
        workflowCount: githubWorkflowNames.length,
        readyForPr: false,
      });
    }
  }, [runShellCommand]);

  useEffect(() => {
    void syncRepositoryStatus();
    void refreshSuiteResults();
  }, [syncRepositoryStatus, refreshSuiteResults]);

  useEffect(() => {
    if (!repoMeta.githubRepoUrl) {
      setWorkflowRuns([]);
      return;
    }

    void refreshGitHubStatus();
  }, [refreshGitHubStatus, repoMeta.githubRepoUrl]);

  // Inspección de código proactiva con Rust
  const runCodeInspection = useCallback(async () => {
    setIsInspecting(true);
    addActivity({
      title: 'Inspección de código iniciada',
      detail: 'Rust Code Inspector analizando el repositorio...',
      status: 'running',
    });

    try {
      const res = await authenticatedFetch('/api/agent/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paths: [
            'landing-next/src/app/page.tsx',
            'server/index.ts',
            'rust-sidecar/src/main.rs',
            'device-agent/main.py',
          ],
        }),
      });

      if (res.ok) {
        const report = await res.json();
        const findings: ProblemItem[] = (report.findings || []).map(
          (f: {
            id: string;
            file_path: string;
            line_start: number;
            severity: string;
            title: string;
            category?: string;
            suggested_fix?: string;
          }) => ({
            id: f.id,
            file: f.file_path,
            line: f.line_start || 1,
            severity:
              f.severity?.toLowerCase() === 'high'
                ? 'error'
                : f.severity?.toLowerCase() === 'medium'
                  ? 'warning'
                  : 'info',
            message: f.title,
            category: f.category,
            suggestedFix: f.suggested_fix,
          })
        );

        setProblems(findings);
        setActivePanel('problems');
        addActivity({
          title: 'Inspección de Rust finalizada',
          detail: `Analizados ${report.files_analyzed ?? 0} archivos · ${findings.length} observaciones detectadas (${report.latency_us ?? 0}µs)`,
          status: 'success',
        });
      } else {
        throw new Error('Error devuelto por /agent/inspect');
      }
    } catch (err) {
      addActivity({
        title: 'Error al inspeccionar código',
        detail: 'No se pudo completar el escaneo con Rust Sidecar',
        status: 'error',
      });
    } finally {
      setIsInspecting(false);
    }
  }, [addActivity]);

  const hasUnsavedChanges = editorContent !== originalContent;
  const changeSummary = getChangeSummary(originalContent, editorContent);
  const diffLines = getDiffLines(originalContent, editorContent);

  const visibleTree = useCallback(
    (nodes: FileNode[]): FileNode[] => {
      if (gitViewFilter === 'all') return nodes;

      return nodes
        .map((node) => {
          if (node.type === 'folder') {
            const filteredChildren = visibleTree(node.children ?? []);
            if (filteredChildren.length > 0 || gitViewFilter === 'branch') {
              return { ...node, children: filteredChildren };
            }
            return null;
          }

          const keyedPath = node.path.toLowerCase();
          const matches = gitChanges.some((change) => change.file.toLowerCase() === keyedPath);

          if (
            gitViewFilter === 'modified' &&
            matches &&
            gitChanges.some(
              (change) => change.file.toLowerCase() === keyedPath && change.status === 'modified'
            )
          ) {
            return node;
          }

          if (
            gitViewFilter === 'added' &&
            matches &&
            gitChanges.some(
              (change) => change.file.toLowerCase() === keyedPath && change.status === 'added'
            )
          ) {
            return node;
          }

          if (gitViewFilter === 'branch') {
            return node.path.includes('landing-next') ||
              node.path.includes('rust-sidecar') ||
              node.path.includes('server')
              ? node
              : null;
          }

          return null;
        })
        .filter(Boolean) as FileNode[];
    },
    [gitChanges, gitViewFilter]
  );

  // Renderizador recursivo de carpetas y archivos
  const renderTreeNodes = (nodes: FileNode[], depth = 0) => {
    return nodes.map((node) => {
      const isSelected = selectedFile === node.path;
      const isFavorite = favoritePaths.includes(node.path);
      return (
        <div key={node.path}>
          <div
            onClick={() => {
              if (node.type === 'folder') {
                void toggleFolder(node.path);
              } else {
                void selectFile(node.path);
              }
            }}
            onContextMenu={(e) => {
              if (node.type === 'file') {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu({ x: e.clientX, y: e.clientY, path: node.path });
              }
            }}
            className={`group flex items-center gap-1.5 py-1 px-2 rounded-md cursor-pointer transition-colors text-xs select-none ${
              isSelected
                ? 'bg-blue-600/30 text-white font-medium border-l-2 border-blue-400'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
          >
            {node.type === 'folder' ? (
              <>
                {node.expanded ? (
                  <ChevronDown size={13} className="text-slate-500 shrink-0" />
                ) : (
                  <ChevronRight size={13} className="text-slate-500 shrink-0" />
                )}
                {node.expanded ? (
                  <FolderOpen size={14} className="text-amber-400 shrink-0" />
                ) : (
                  <Folder size={14} className="text-amber-500 shrink-0" />
                )}
              </>
            ) : (
              <>
                <span className="w-3" />
                <File
                  size={13}
                  className={`${node.path.endsWith('.rs') ? 'text-orange-400' : node.path.endsWith('.tsx') || node.path.endsWith('.ts') ? 'text-blue-400' : node.path.endsWith('.py') ? 'text-emerald-400' : 'text-slate-400'} shrink-0`}
                />
              </>
            )}
            <span className="truncate">{node.name}</span>
            <button
              type="button"
              aria-label={`${isFavorite ? 'Quitar de' : 'Agregar a'} favoritos: ${node.path}`}
              aria-pressed={isFavorite}
              onClick={(event) => {
                event.stopPropagation();
                toggleFavorite(node.path);
              }}
              className={`ml-auto rounded px-1 text-amber-300 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 ${
                isFavorite
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
              }`}
              title={isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
            >
              {isFavorite ? '★' : '☆'}
            </button>
          </div>

          {node.type === 'folder' && node.expanded && (
            <div>
              {node.children && node.children.length > 0 ? (
                renderTreeNodes(node.children, depth + 1)
              ) : (
                <div
                  className="text-[11px] text-slate-600 italic py-0.5"
                  style={{ paddingLeft: `${(depth + 1) * 14 + 18}px` }}
                >
                  (vacío)
                </div>
              )}
            </div>
          )}
        </div>
      );
    });
  };

  const findTreeNode = (nodes: FileNode[], path: string): FileNode | undefined => {
    for (const node of nodes) {
      if (node.path === path) return node;
      const match = node.children ? findTreeNode(node.children, path) : undefined;
      if (match) return match;
    }
    return undefined;
  };

  const displayedTree = filterTreeByQuery(visibleTree(fileTree), treeSearchQuery);

  return (
    <div
      className={`flex h-screen flex-col font-sans antialiased overflow-hidden transition-all duration-200 ${
        isFocus ? 'bg-[#050A12] text-slate-50' : 'bg-[#07090E] text-slate-100'
      }`}
    >
      <a
        href="#ide-main-content"
        className="sr-only z-[200] rounded bg-blue-600 px-4 py-2 text-white focus:not-sr-only focus:absolute focus:left-3 focus:top-3"
      >
        Saltar al editor
      </a>
      {/* Top Bar Header */}
      <header className="flex shrink-0 items-center justify-between h-10 px-3 border-b border-white/[0.08] bg-[#0B0F19]/95 backdrop-blur z-20 transition-all duration-200">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors group"
              title={`${sidebarCollapsed ? 'Expandir' : 'Colapsar'} Sidebar (Ctrl+B)`}
            >
              {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
              <span className="hidden group-hover:inline-block text-[9px] text-slate-500 ml-1">
                ⌘B
              </span>
            </button>
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 text-black font-black text-xs shadow-md shadow-orange-500/20">
              🦀
            </div>
            <span className="font-bold text-xs tracking-wider text-white">BYEBUT IDE</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
              ByeBut Remix
            </span>
          </div>

          <nav className="flex min-w-0 flex-1 items-center">
            <div
              className={`flex items-center gap-1 ${isCompact ? 'text-[10px]' : ''}`}
              data-menu-root
            >
              {menuGroups.map((menu) => (
                <div key={menu.id} className="relative" data-menu-root>
                  <button
                    onClick={() => setMenuOpen((current) => (current === menu.id ? null : menu.id))}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${menuOpen === menu.id ? 'bg-slate-800 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800/60'}`}
                  >
                    {menu.label}
                  </button>
                  {menuOpen === menu.id && (
                    <div className="absolute left-0 top-full z-[100] mt-1.5 min-w-56 rounded-lg border border-slate-700/80 bg-[#0d131f] p-1.5 shadow-2xl backdrop-blur-md">
                      {menu.items.map((item) => (
                        <button
                          key={item.label}
                          onClick={() => {
                            item.action();
                            setMenuOpen(null);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-200 transition-colors hover:bg-slate-800/80 hover:text-white"
                        >
                          <span>{item.label}</span>
                          {item.shortcut && (
                            <span className="rounded bg-slate-800/80 border border-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Visibility & Density Toggles */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setLayoutMode((c) => (c === 'compact' ? 'classic' : 'compact'))}
              aria-label={`Densidad: ${workspaceDensity}`}
              title={`Densidad: ${workspaceDensity}`}
              className="rounded border border-white/[0.08] bg-[#0F1422] px-2 py-1 text-[10px] font-mono text-slate-300 hover:text-white hover:border-slate-600 transition-colors"
            >
              {workspaceDensity === 'compact' ? 'Comfort' : 'Dense'}
            </button>

            <button
              onClick={() => setPrimarySidebarVisible((v) => !v)}
              aria-label="Alternar barra lateral primaria"
              title="Barra lateral primaria"
              className={`rounded border px-2 py-1 text-[10px] font-mono transition-colors ${
                primarySidebarVisible
                  ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                  : 'border-white/[0.08] bg-[#0F1422] text-slate-500'
              }`}
            >
              Sidebar
            </button>
          </div>

          {/* Status Badges */}
          <div className="flex items-center gap-1.5">
            {/* System Health */}
            <button
              onClick={() => {
                if (systemHealthHidden) {
                  setSystemHealthHidden(false);
                  setSystemHealthCollapsed(false);
                } else {
                  setSystemHealthCollapsed(!systemHealthCollapsed);
                }
              }}
              aria-label="Monitor de System Health"
              title="Monitor de System Health"
              className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-mono transition-colors ${
                systemHealthHidden
                  ? 'border-white/[0.08] bg-[#0F1422] text-slate-500'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${systemHealthHidden ? 'bg-slate-500' : 'bg-emerald-400 animate-pulse'}`}
              />
              <span>Health</span>
            </button>

            {/* Rust Sidecar Port */}
            <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Rust :8080</span>
            </div>
          </div>

          {/* Agent Console Button */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                if (agentMaximized) {
                  setAgentMaximized(false);
                  setAgentCollapsed(false);
                } else if (agentCollapsed) {
                  setAgentCollapsed(false);
                  setAgentCompactMode(false);
                } else if (agentCompactMode) {
                  setAgentCompactMode(false);
                  setAgentCollapsed(true);
                } else {
                  setAgentCompactMode(true);
                }
              }}
              aria-label="Cambiar tamaño del panel del agente"
              className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
              title={
                agentMaximized
                  ? 'Normal'
                  : agentCollapsed
                    ? 'Expandir'
                    : agentCompactMode
                      ? 'Minimizar'
                      : 'Compacto'
              }
            >
              {agentMaximized ? (
                <Minimize2 size={14} />
              ) : agentCollapsed ? (
                <Columns size={14} />
              ) : agentCompactMode ? (
                <ChevronRight size={14} />
              ) : (
                <Columns size={14} />
              )}
            </button>
            {showAgentLoaded && (
              <button
                onClick={() => setShowAgent(!showAgent)}
                aria-label="Alternar consola del Agente Autónomo Rust"
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all ${
                  showAgent
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
                    : 'text-slate-300 hover:text-white bg-[#0F1422] border border-white/[0.08] hover:border-slate-600'
                }`}
              >
                <Sparkles size={12} className="text-blue-400" />
                <span>Agente Rust</span>
              </button>
            )}
          </div>

          {/* Settings Button */}
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Configuración del IDE"
            className="text-slate-400 hover:text-white p-1.5 rounded hover:bg-slate-800 transition-colors"
            title="Settings"
          >
            <svg
              width={16}
              height={16}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </button>
        </div>
      </header>

      {/* Predictor Status Bar — muestra estado del agente predictor en tiempo real */}
      <IDEPredictorBar
        onNavigateToPredictions={() => setActivePanel('predictions')}
        onNavigateToDebt={() => setActivePanel('technical-debt')}
      />

      {/* Main Workspace Body */}
      <div ref={containerRef} className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Left Side Panel — resizable */}
        {primarySidebarVisible && (
          <aside
            id="ide-sidebar"
            style={{
              width: sidebarCollapsed ? 44 : sidebarMaximized ? '100%' : sidebarWidth,
              position: sidebarMaximized ? 'absolute' : 'relative',
              top: sidebarMaximized ? 0 : 'auto',
              left: sidebarMaximized ? 0 : 'auto',
              bottom: sidebarMaximized ? 0 : 'auto',
              height: sidebarMaximized ? '100%' : 'auto',
              zIndex: sidebarMaximized ? 40 : 'auto',
            }}
            className={`border-r border-white/[0.08] bg-[#0F1422] flex flex-col shrink-0 select-none transition-all duration-200 ${
              sidebarCollapsed ? 'items-center' : ''
            }`}
          >
            {sidebarCollapsed ? (
              // Icon-only view when collapsed
              <div className="flex flex-col items-center gap-3 py-4">
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('explorer');
                  }}
                  aria-label="Abrir panel Explorador"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'explorer' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Explorador"
                >
                  <Folder size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('search');
                  }}
                  aria-label="Abrir panel Buscar"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'search' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Buscar"
                >
                  <Search size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('problems');
                  }}
                  aria-label="Abrir panel Diagnósticos Rust"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'problems' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Diagnósticos"
                >
                  <AlertCircle size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('activity');
                  }}
                  aria-label="Abrir panel Historial de Actividad"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'activity' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Actividad"
                >
                  <Activity size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('predictions');
                  }}
                  aria-label="Abrir panel Predictions (7 motores)"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'predictions' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Predictions"
                >
                  <Sparkles size={16} />
                </button>
                {/* ── Build Mode (Unicorn Phase 1) ── */}
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('chat-build');
                  }}
                  aria-label="Abrir Build Mode (Unicorn)"
                  className={`p-2 rounded-lg transition-all duration-200 relative group ${
                    activePanel === 'chat-build'
                      ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/30'
                      : 'text-slate-400 hover:text-violet-300 hover:bg-violet-900/30'
                  }`}
                  title="✨ Build Mode — Crear apps desde el chat"
                >
                  <span className="text-base leading-none">✨</span>
                  {/* Active indicator */}
                  {activePanel === 'chat-build' && (
                    <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-violet-400 rounded-full" />
                  )}
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('app-generator');
                  }}
                  aria-label="Abrir panel App Generator"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'app-generator' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="App Generator"
                >
                  <Play size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('auto-discovery');
                  }}
                  aria-label="Abrir panel Auto Discovery"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'auto-discovery' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Auto Discovery"
                >
                  <Search size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('technical-debt');
                  }}
                  aria-label="Abrir panel Technical Debt"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'technical-debt' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Technical Debt"
                >
                  <AlertCircle size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('local-rust');
                  }}
                  aria-label="Abrir panel Local Rust"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'local-rust' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Local Rust"
                >
                  <ShieldCheck size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('full-stack');
                  }}
                  aria-label="Abrir panel Full Stack"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'full-stack' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Full Stack"
                >
                  <Activity size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('continuous-learning');
                  }}
                  aria-label="Abrir panel 5 Loops de Aprendizaje Rust"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'continuous-learning' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="5 Loops de Aprendizaje Rust"
                >
                  <BrainIcon size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('tech-radar');
                  }}
                  aria-label="Abrir panel Tech Radar"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'tech-radar' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'}`}
                  title="Tech Radar — Señales de Mercado"
                >
                  <svg
                    width={16}
                    height={16}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z" />
                  </svg>
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('biological-systems');
                  }}
                  aria-label="Abrir panel Organismo Biológico"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'biological-systems' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-emerald-400 hover:bg-slate-800/40'}`}
                  title="Organismo Digital — 5 Subsistemas Biológicos"
                >
                  <DnaIcon size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('multiverse');
                  }}
                  aria-label="Abrir panel Quantum Multiverse & Wormholes"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'multiverse' ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-emerald-300 hover:bg-slate-800/40'}`}
                  title="Quantum Multiverse & Wormholes (Portal Gun Engine)"
                >
                  <span className="text-base leading-none">🌀</span>
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('quantum-swarm');
                  }}
                  aria-label="Abrir panel Quantum Swarm Copilot"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'quantum-swarm' ? 'bg-slate-800 text-purple-400' : 'text-slate-400 hover:text-purple-400 hover:bg-slate-800/40'}`}
                  title="Quantum Swarm Copilot — Bio-Inspired Multi-Agent System"
                >
                  <span className="text-base leading-none">🐝</span>
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('knowledge-synthesizer');
                  }}
                  aria-label="Abrir panel Knowledge Synthesizer"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'knowledge-synthesizer' ? 'bg-slate-800 text-purple-400' : 'text-slate-400 hover:text-purple-400 hover:bg-slate-800/40'}`}
                  title="Knowledge Synthesizer (Hybrid RAG + IAEA)"
                >
                  <BookIcon size={16} />
                </button>
                <button
                  onClick={() => {
                    setSidebarCollapsed(false);
                    setActivePanel('energy-lab');
                  }}
                  aria-label="Abrir panel Quantum Energy Discovery Lab"
                  className={`p-2 rounded-lg transition-colors ${activePanel === 'energy-lab' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400 hover:text-emerald-400 hover:bg-slate-800/40'}`}
                  title="Quantum Energy Discovery Lab"
                >
                  <span className="text-base leading-none">⚡</span>
                </button>
              </div>
            ) : (
              // Full panel content when expanded
              <>
                {activePanel === 'explorer' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-800/60 px-2 py-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Explorer
                        </span>
                        <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-slate-400 font-mono">
                          {fileTree.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-1" data-menu-root>
                        {explorerQuickActions.map(({ label, action, icon: Icon }) => (
                          <button
                            key={label}
                            onClick={action}
                            className="inline-flex items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/70 px-1.5 py-1 text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
                            title={label}
                            aria-label={label}
                          >
                            <Icon size={11} />
                          </button>
                        ))}

                        <div className="relative">
                          <button
                            onClick={() => setExplorerMoreOpen((v) => !v)}
                            className="inline-flex items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/70 px-1.5 py-1 text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
                            title="Más acciones"
                            aria-label="Más acciones del explorador"
                          >
                            <ChevronDown size={11} />
                          </button>

                          {explorerMoreOpen && (
                            <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-slate-700 bg-[#111827] p-1 shadow-2xl">
                              {explorerMoreGroups.map((group) => (
                                <div key={group.label} className="py-1 first:pt-0 last:pb-0">
                                  <div className="px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                                    {group.label}
                                  </div>
                                  {group.items.map((item) => (
                                    <button
                                      key={item.label}
                                      onClick={() => {
                                        item.action();
                                        setExplorerMoreOpen(false);
                                      }}
                                      className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[10px] text-slate-200 transition-colors hover:bg-slate-800"
                                    >
                                      <span>{item.label}</span>
                                    </button>
                                  ))}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border-b border-slate-800/60 bg-gradient-to-r from-slate-900/80 to-slate-900/40 p-2">
                      <div className="mb-2 flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0F19]/80 px-2 py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex h-5 w-5 items-center justify-center rounded bg-blue-500/15 text-[10px] font-bold text-blue-300">
                            B
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[10px] font-semibold text-slate-200">
                              ByeBut Remix
                            </div>
                            <div className="truncate text-[9px] text-slate-500">
                              Workspace · internal IDE
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              setLayoutMode(layoutMode === 'compact' ? 'classic' : 'compact')
                            }
                            className="rounded border px-1.5 py-0.5 text-[9px] font-mono transition-colors hover:bg-slate-800"
                            title={layoutMode === 'compact' ? 'Modo confortable' : 'Modo compacto'}
                          >
                            {layoutMode === 'compact' ? 'Compact' : 'Normal'}
                          </button>
                          <div className="rounded-full border border-emerald-800/60 bg-emerald-950/40 px-1.5 py-0.5 text-[9px] text-emerald-300">
                            live
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {workspaceSummaryCards.map((card) => (
                          <div
                            key={card.label}
                            className={`rounded-md border px-1.5 py-1.5 ${
                              card.tone === 'cyan'
                                ? 'border-cyan-900/60 bg-cyan-950/20'
                                : card.tone === 'amber'
                                  ? 'border-amber-900/60 bg-amber-950/20'
                                  : card.tone === 'red'
                                    ? 'border-red-900/60 bg-red-950/20'
                                    : card.tone === 'emerald'
                                      ? 'border-emerald-900/60 bg-emerald-950/20'
                                      : 'border-blue-900/60 bg-blue-950/20'
                            }`}
                          >
                            <div className="text-[8px] uppercase tracking-wider text-slate-500">
                              {card.label}
                            </div>
                            <div className="mt-0.5 text-[10px] font-semibold text-slate-200 truncate">
                              {card.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto custom-scrollbar p-2">
                      <label className="mb-2 flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900/70 px-2 py-1.5">
                        <Search size={12} className="shrink-0 text-slate-500" />
                        <input
                          type="search"
                          value={treeSearchQuery}
                          onChange={(event) => setTreeSearchQuery(event.target.value)}
                          placeholder="Filtrar archivos y carpetas…"
                          aria-label="Filtrar archivos y carpetas"
                          className="min-w-0 flex-1 bg-transparent text-xs text-slate-200 outline-none placeholder:text-slate-600"
                        />
                        {treeSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setTreeSearchQuery('')}
                            aria-label="Limpiar filtro del explorador"
                            className="text-slate-500 hover:text-white"
                          >
                            ×
                          </button>
                        )}
                      </label>
                      {favoritePaths.length > 0 && (
                        <section aria-label="Archivos favoritos" className="mb-2">
                          <div className="mb-1 px-1 text-[9px] font-semibold uppercase tracking-wider text-amber-400">
                            Favoritos
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {favoritePaths.map((path) => {
                              const node = findTreeNode(fileTree, path);
                              return (
                                <button
                                  key={path}
                                  type="button"
                                  onClick={() => {
                                    if (node?.type === 'folder') void toggleFolder(path);
                                    else if (node) void selectFile(path);
                                    else toggleFavorite(path);
                                  }}
                                  title={node ? path : `${path} — clic para quitar de favoritos`}
                                  className="max-w-full truncate rounded border border-amber-900/50 bg-amber-950/20 px-1.5 py-1 text-[10px] text-amber-100 hover:bg-amber-900/40"
                                >
                                  ★ {path.split('/').pop() || path}
                                </button>
                              );
                            })}
                          </div>
                        </section>
                      )}
                      {treeLoading ? (
                        <div className="flex items-center gap-2 p-3 text-xs text-slate-500">
                          <RefreshCw size={12} className="animate-spin text-blue-400" />
                          <span>Cargando repositorio completo...</span>
                        </div>
                      ) : displayedTree.length > 0 ? (
                        renderTreeNodes(displayedTree)
                      ) : (
                        <div className="p-3 text-xs text-slate-500 text-center">
                          {treeSearchQuery
                            ? 'No hay coincidencias para este filtro'
                            : 'No se encontraron elementos en el workspace'}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activePanel === 'git' && (
                  <div className="flex flex-col h-full overflow-hidden p-3">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Source Control & GitHub
                      </span>
                      <button
                        onClick={() => void syncRepositoryStatus()}
                        className="rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                      >
                        Refresh
                      </button>
                    </div>

                    <div className="mb-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-cyan-900/60 bg-cyan-950/20 p-2.5">
                        <div className="text-[8px] uppercase tracking-wider text-cyan-400">
                          Branch
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-white">
                          {repoMeta.branch}
                        </div>
                      </div>
                      <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/20 p-2.5">
                        <div className="text-[8px] uppercase tracking-wider text-emerald-400">
                          PR status
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-white">
                          {repoMeta.readyForPr
                            ? 'ready'
                            : repoMeta.remoteUrl
                              ? 'on main'
                              : 'local-only'}
                        </div>
                      </div>
                    </div>

                    <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/50 p-2">
                      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Actions / CI
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {githubWorkflowNames.slice(0, 5).map((workflow) => (
                          <span
                            key={workflow}
                            className={`rounded-full border px-2 py-0.5 text-[9px] ${repoMeta.githubRepoUrl ? 'border-blue-900/50 bg-blue-950/20 text-blue-300' : 'border-slate-700 bg-slate-800/60 text-slate-400'}`}
                          >
                            {workflow}
                          </span>
                        ))}
                        <span className="rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[9px] text-slate-300">
                          +{Math.max(repoMeta.workflowCount - 5, 0)} more
                        </span>
                      </div>
                    </div>

                    <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/50 p-2">
                      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Quick repository actions
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Status', cmd: 'git status --short' },
                          { label: 'Diff', cmd: 'git diff --stat' },
                          { label: 'Test', cmd: 'npm --prefix landing-next run type-check' },
                          { label: 'Rust', cmd: 'cargo check --bin byebut-sidecar' },
                        ].map((item) => (
                          <button
                            key={item.label}
                            onClick={() => void executeCommand(item.cmd, '.')}
                            className="rounded border border-slate-700 bg-slate-800/60 px-2 py-1 text-[10px] text-slate-200 hover:border-slate-500 hover:text-white"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/50 p-2">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          PR details
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] ${
                            repoMeta.readyForPr
                              ? workflowRuns.length === 0 ||
                                workflowRuns.every((run) => run.status === 'success')
                                ? 'border-emerald-700 bg-emerald-900/40 text-emerald-200'
                                : 'border-amber-700 bg-amber-900/30 text-amber-200'
                              : 'border-slate-700 bg-slate-800/60 text-slate-300'
                          }`}
                        >
                          {repoMeta.readyForPr
                            ? workflowRuns.length === 0
                              ? 'ready'
                              : workflowRuns.every((run) => run.status === 'success')
                                ? 'ready'
                                : 'checks'
                            : 'local'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 overflow-hidden rounded border border-slate-800 bg-[#0B1018] px-2 py-1.5 text-[9px]">
                        <span className="rounded bg-emerald-950/70 px-1 py-0.5 font-semibold text-emerald-300">
                          {workflowSummary.success}
                        </span>
                        <span className="rounded bg-red-950/70 px-1 py-0.5 font-semibold text-red-300">
                          {workflowSummary.failed}
                        </span>
                        <span className="ml-auto truncate text-slate-400">
                          {workflowSummary.lastRunAt
                            ? `last ${new Date(workflowSummary.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                            : 'no runs'}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1.5 text-[10px] text-slate-300">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Branch</span>
                          <span className="font-mono text-slate-100">{repoMeta.branch}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Base</span>
                          <span className="font-mono text-slate-100">{repoMeta.baseBranch}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mb-3 rounded-lg border border-slate-800 bg-slate-900/50 p-2">
                      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Live workflow status
                      </div>
                      <div className="space-y-1.5">
                        {workflowRuns.length > 0 ? (
                          workflowRuns.map((run) => (
                            <button
                              key={run.id}
                              onClick={() =>
                                run.url && window.open(run.url, '_blank', 'noopener,noreferrer')
                              }
                              className="flex w-full items-center justify-between gap-2 rounded border border-slate-700 bg-slate-800/60 px-2 py-1 text-left text-[10px] text-slate-200 hover:border-slate-500 hover:text-white"
                            >
                              <span className="truncate">{run.name}</span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[8px] uppercase ${
                                  run.status === 'success'
                                    ? 'bg-emerald-900/40 text-emerald-200'
                                    : run.status === 'failure'
                                      ? 'bg-red-900/40 text-red-200'
                                      : run.status === 'in_progress'
                                        ? 'bg-amber-900/40 text-amber-200'
                                        : 'bg-slate-700 text-slate-200'
                                }`}
                              >
                                {run.status === 'in_progress' ? 'running' : run.status}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="text-[10px] text-slate-400">
                            {repoMeta.githubRepoUrl
                              ? 'Fetching live GitHub workflow runs…'
                              : 'Repository remoto no detectado'}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mb-2 rounded-lg border border-slate-800 bg-slate-900/50 p-2">
                      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Repository snapshot
                      </div>
                      <div className="space-y-1.5 text-[10px] text-slate-300">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Branch</span>
                          <span className="font-mono text-slate-100">{repoMeta.branch}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Remote</span>
                          <span
                            className="max-w-[120px] truncate font-mono text-slate-100"
                            title={repoMeta.remoteLabel}
                          >
                            {repoMeta.remoteLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Workflows</span>
                          <span className="font-mono text-slate-100">{repoMeta.workflowCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        onClick={() =>
                          repoMeta.githubRepoUrl &&
                          window.open(repoMeta.githubRepoUrl, '_blank', 'noopener,noreferrer')
                        }
                        disabled={!repoMeta.githubRepoUrl}
                        className="rounded border border-slate-700 bg-slate-800/60 px-2 py-1 text-[10px] text-slate-200 hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Open repo
                      </button>
                      <button
                        onClick={() =>
                          repoMeta.compareUrl &&
                          window.open(repoMeta.compareUrl, '_blank', 'noopener,noreferrer')
                        }
                        disabled={!repoMeta.compareUrl}
                        className="rounded border border-blue-700 bg-blue-900/30 px-2 py-1 text-[10px] text-blue-200 hover:border-blue-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        View PR
                      </button>
                      <button
                        onClick={() =>
                          repoMeta.actionsUrl &&
                          window.open(repoMeta.actionsUrl, '_blank', 'noopener,noreferrer')
                        }
                        disabled={!repoMeta.actionsUrl}
                        className="rounded border border-emerald-700 bg-emerald-900/30 px-2 py-1 text-[10px] text-emerald-200 hover:border-emerald-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Review checks
                      </button>
                    </div>
                  </div>
                )}

                {activePanel === 'search' && (
                  <div className="flex flex-col h-full overflow-hidden p-3">
                    <div className="mb-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Search
                        </span>
                        <div className="flex gap-1">
                          <button
                            onClick={() => setSearchFilter('all')}
                            className={`text-[10px] px-2 py-1 rounded ${searchFilter === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                          >
                            Todo
                          </button>
                          <button
                            onClick={() => setSearchFilter('files')}
                            className={`text-[10px] px-2 py-1 rounded ${searchFilter === 'files' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                          >
                            Archivos
                          </button>
                          <button
                            onClick={() => setSearchFilter('content')}
                            className={`text-[10px] px-2 py-1 rounded ${searchFilter === 'content' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                          >
                            Contenido
                          </button>
                        </div>
                      </div>
                      <div className="relative">
                        <input
                          id="ide-search-input"
                          name="ide-search-input"
                          type="text"
                          value={searchQuery}
                          onChange={(e) => void handleSearch(e.target.value)}
                          placeholder={
                            searchFilter === 'files'
                              ? 'Buscar archivos...'
                              : searchFilter === 'content'
                                ? 'Buscar contenido...'
                                : 'Buscar archivo o texto...'
                          }
                          className="w-full rounded bg-slate-900 border border-slate-700/80 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500"
                        />
                        {isSearching && (
                          <RefreshCw
                            size={12}
                            className="absolute right-2.5 top-2.5 animate-spin text-blue-400"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1">
                      {searchResults.map((item, idx) => (
                        <div
                          key={`${item.file}-${idx}`}
                          onClick={() => void selectFile(item.file)}
                          className="p-2 rounded bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 cursor-pointer text-xs transition-colors"
                        >
                          <div className="font-medium text-blue-300 truncate">{item.file}</div>
                          {item.line && (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Línea {item.line}
                            </div>
                          )}
                          {item.snippet && (
                            <div className="text-[11px] text-slate-400 font-mono mt-1 truncate">
                              {item.snippet}
                            </div>
                          )}
                        </div>
                      ))}
                      {searchQuery && !isSearching && searchResults.length === 0 && (
                        <div className="text-xs text-slate-500 text-center py-4">
                          Sin coincidencias para &ldquo;{searchQuery}&rdquo;
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activePanel === 'testing' && (
                  <div className="flex flex-col h-full overflow-hidden p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Testing & validation
                      </span>
                      <button
                        onClick={() => void refreshSuiteResults()}
                        className="rounded border border-slate-700 bg-slate-900/70 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                      >
                        Run checks
                      </button>
                    </div>

                    <div className="space-y-2">
                      {suiteResults.map((suite) => (
                        <div
                          key={suite.name}
                          className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-slate-100 truncate">
                                {suite.name}
                              </div>
                              <div className="mt-0.5 text-[9px] text-slate-500 font-mono truncate">
                                {suite.command}
                              </div>
                            </div>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9px] font-medium ${
                                suite.status === 'pass'
                                  ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                                  : suite.status === 'fail'
                                    ? 'bg-red-950/60 text-red-300 border border-red-800/60'
                                    : suite.status === 'running'
                                      ? 'bg-blue-950/60 text-blue-300 border border-blue-800/60'
                                      : 'bg-amber-950/60 text-amber-300 border border-amber-800/60'
                              }`}
                            >
                              {suite.status === 'pass'
                                ? 'pass'
                                : suite.status === 'fail'
                                  ? 'fail'
                                  : suite.status === 'running'
                                    ? 'running'
                                    : 'queued'}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[9px] text-slate-500">
                            <span>Duration</span>
                            <span className="font-mono text-slate-400">{suite.duration}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activePanel === 'problems' && (
                  <div className="flex flex-col h-full overflow-hidden p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Diagnósticos Rust
                      </span>
                      <button
                        onClick={() => void runCodeInspection()}
                        disabled={isInspecting}
                        className="flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-medium transition-colors disabled:opacity-50"
                      >
                        <Play size={10} />
                        <span>{isInspecting ? 'Escaneando...' : 'Escanear Repo'}</span>
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2 mt-1">
                      {problems.length === 0 ? (
                        <div className="p-4 rounded-lg bg-slate-900/50 border border-slate-800/80 text-center">
                          <CheckCircle
                            size={20}
                            className="mx-auto text-emerald-400 mb-2 opacity-80"
                          />
                          <p className="text-xs text-slate-400">No hay problemas reportados</p>
                          <p className="text-[11px] text-slate-600 mt-1">
                            Presiona &ldquo;Escanear Repo&rdquo; para que el Rust Code Inspector
                            examine el código.
                          </p>
                        </div>
                      ) : (
                        problems.map((prob) => (
                          <div
                            key={prob.id}
                            onClick={() => void selectFile(prob.file)}
                            className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all hover:brightness-110 ${
                              prob.severity === 'error'
                                ? 'border-red-900/60 bg-red-950/20 text-red-200'
                                : prob.severity === 'warning'
                                  ? 'border-amber-900/60 bg-amber-950/20 text-amber-200'
                                  : 'border-blue-900/60 bg-blue-950/20 text-blue-200'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                              <AlertCircle
                                size={12}
                                className={
                                  prob.severity === 'error' ? 'text-red-400' : 'text-amber-400'
                                }
                              />
                              <span className="uppercase tracking-wider">{prob.severity}</span>
                              {prob.category && (
                                <span className="text-[10px] text-slate-500 font-normal">
                                  · {prob.category}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-slate-300 font-medium">{prob.message}</p>
                            <div className="mt-1 text-[10px] text-slate-500 font-mono truncate">
                              {prob.file}:{prob.line}
                            </div>
                            {prob.suggestedFix && (
                              <div className="mt-2 p-1.5 rounded bg-black/40 text-[10px] font-mono text-emerald-300 border border-emerald-900/40">
                                Sugerencia: {prob.suggestedFix}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {activePanel === 'activity' && (
                  <div className="flex flex-col h-full overflow-hidden p-3">
                    <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-800">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Historial de Actividad
                      </span>
                      <button
                        onClick={() => setActivity([])}
                        className="text-[10px] text-slate-500 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-800"
                      >
                        Limpiar
                      </button>
                    </div>

                    {/* ── Rust Sidecar status + capabilities ── */}
                    <div
                      className={`mb-3 rounded-lg border p-2 text-xs transition-all ${
                        rustAgent.status === 'offline'
                          ? 'border-red-900/60 bg-red-950/30'
                          : 'border-emerald-900/50 bg-emerald-950/20'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${rustAgent.status === 'offline' ? 'bg-red-400' : 'bg-emerald-400 animate-pulse'}`}
                          />
                          Rust Sidecar :8080
                        </span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            rustAgent.status === 'offline'
                              ? 'text-red-400 bg-red-950/60'
                              : 'text-emerald-400 bg-emerald-950/60'
                          }`}
                        >
                          {rustAgent.status}
                          {rustAgent.version ? ` v${rustAgent.version}` : ''}
                        </span>
                      </div>
                      {rustAgent.status === 'offline' ? (
                        <p className="text-[10px] text-red-400/80">
                          Sidecar desconectado — ejecutá{' '}
                          <span className="font-mono bg-slate-900 px-1 rounded">cargo run</span> en{' '}
                          <span className="font-mono">rust-sidecar/</span>
                        </p>
                      ) : rustAgent.capabilities.length === 0 ? (
                        <p className="text-[10px] text-slate-500">Cargando capacidades…</p>
                      ) : (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {rustAgent.capabilities.map((cap, idx) => (
                            <span
                              key={`${cap}-${idx}`}
                              title={cap}
                              className="inline-block max-w-[120px] truncate rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[9px] text-slate-300 font-medium"
                            >
                              {cap}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
                      {activity.map((entry) => (
                        <article
                          key={entry.id}
                          className="rounded border border-slate-800/80 bg-slate-900/50 p-2 text-xs"
                        >
                          <div className="flex items-start gap-1.5">
                            {entry.status === 'success' ? (
                              <CheckCircle size={13} className="text-emerald-400 mt-0.5 shrink-0" />
                            ) : entry.status === 'error' ? (
                              <AlertCircle size={13} className="text-red-400 mt-0.5 shrink-0" />
                            ) : (
                              <Clock size={13} className="text-blue-400 mt-0.5 shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between">
                                <strong className="text-slate-200 text-[11px] truncate">
                                  {entry.title}
                                </strong>
                                <span className="text-[9px] text-slate-600">{entry.timestamp}</span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5">{entry.detail}</p>
                              {entry.file && (
                                <button
                                  onClick={() => void selectFile(entry.file!)}
                                  className="mt-1 flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                                >
                                  <ExternalLink size={10} />
                                  <span className="truncate">{entry.file}</span>
                                </button>
                              )}
                              {entry.command && (
                                <div className="mt-1 font-mono text-[9px] text-slate-500 bg-slate-950 p-1 rounded truncate">
                                  $ {entry.command}
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                {activePanel === 'predictions' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <div className="flex items-center justify-between h-8 px-3 border-b border-white/[0.08] bg-[#0F1422] shrink-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                        Predictions
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setPredictionsPanelCompact(!predictionsPanelCompact)}
                          className="text-[10px] text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 px-2 py-0.5 rounded transition-colors"
                          title={predictionsPanelCompact ? 'Vista completa' : 'Vista compacta'}
                          aria-label={
                            predictionsPanelCompact
                              ? 'Expandir panel de predicciones'
                              : 'Compactar panel de predicciones'
                          }
                        >
                          {predictionsPanelCompact ? 'Expandir' : 'Compactar'}
                        </button>
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800"
                          title="Cerrar panel"
                          aria-label="Cerrar panel de predicciones"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <PredictionsPanel compact={predictionsPanelCompact} />
                    </div>
                  </div>
                )}

                {activePanel === 'app-generator' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="App Generator"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel App Generator"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <AppGeneratorPanel />
                    </div>
                  </div>
                )}

                {/* ── Build Mode (Unicorn Plan Phase 1) ─────────────────── */}
                {activePanel === 'chat-build' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="✨ Build Mode"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar Build Mode"
                          aria-label="Cerrar panel Build Mode"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <ChatBuildPanel
                        userTier="pro"
                        onSwitchToChat={() => setActivePanel('explorer')}
                        className="h-full"
                      />
                    </div>
                  </div>
                )}

                {activePanel === 'auto-discovery' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Auto Discovery"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Auto Discovery"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <AutoDiscoveryPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'technical-debt' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Technical Debt"
                      actions={
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setSidebarMaximized((prev) => !prev)}
                            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                            title={
                              sidebarMaximized ? 'Restaurar ancho original' : 'Maximizar panel'
                            }
                            aria-label={
                              sidebarMaximized
                                ? 'Restaurar panel Technical Debt'
                                : 'Maximizar panel Technical Debt'
                            }
                          >
                            {sidebarMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                          </button>
                          <button
                            onClick={() => {
                              setSidebarMaximized(false);
                              setActivePanel('explorer');
                            }}
                            className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Cerrar panel"
                            aria-label="Cerrar panel Technical Debt"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <TechnicalDebtPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'local-rust' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Local Rust"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Local Rust"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <LocalRustPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'full-stack' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Full Stack"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Full Stack"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <FullStackPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'continuous-learning' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="5 Loops de Aprendizaje"
                      badge="Rust"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel de aprendizaje continuo"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <ContinuousLearningPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'tech-radar' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Tech Radar"
                      badge="Señales"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Tech Radar"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <TechRadarPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'biological-systems' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Organismo Biológico"
                      badge="Rust"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Organismo Biológico"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <BiologicalSystemsPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'multiverse' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Quantum Multiverse"
                      badge="Portal Gun"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Quantum Multiverse"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-y-auto custom-scrollbar p-3">
                      <MultiversePanel />
                    </div>
                  </div>
                )}

                {activePanel === 'quantum-swarm' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Quantum Swarm Copilot"
                      badge="Bio-Agents"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Quantum Swarm Copilot"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <QuantumSwarmPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'knowledge-synthesizer' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Knowledge Synthesizer"
                      badge="Hybrid RAG"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Knowledge Synthesizer"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <KnowledgeSynthesizerPanel />
                    </div>
                  </div>
                )}

                {activePanel === 'energy-lab' && (
                  <div className="flex flex-col h-full overflow-hidden">
                    <IDEPanelHeader
                      title="Quantum Energy Discovery Lab"
                      badge="Research"
                      actions={
                        <button
                          onClick={() => setActivePanel('explorer')}
                          className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                          title="Cerrar panel"
                          aria-label="Cerrar panel Energy Lab"
                        >
                          <X size={12} />
                        </button>
                      }
                    />
                    <div className="flex-1 overflow-hidden">
                      <EnergyDiscoveryLabPanel />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Sidebar resize handle — only when expanded and not maximized */}
            {!sidebarCollapsed && !sidebarMaximized && (
              <IDEResizeHandle
                value={sidebarWidth}
                min={IDE_SIDEBAR_WIDTH.min}
                max={IDE_SIDEBAR_WIDTH.max}
                controls="ide-sidebar"
                label="Redimensionar barra lateral"
                onValueChange={setSidebarWidth}
                onPointerDown={(e) => {
                  e.preventDefault();
                  dragSidebarRef.current = {
                    active: true,
                    startX: e.clientX,
                    startWidth: sidebarWidth,
                  };
                  document.body.style.cursor = 'col-resize';
                  document.body.style.userSelect = 'none';
                }}
              />
            )}
          </aside>
        )}

        {/* Central Editor Area */}
        <main
          id="ide-main-content"
          tabIndex={-1}
          className="flex-1 flex flex-col overflow-hidden bg-[#07090E] min-w-0"
          style={{ minHeight: 0 }}
        >
          {/* Tabs Bar */}
          <div
            className={`flex items-center border-b border-slate-800/80 bg-[#0B0F19] overflow-x-auto custom-scrollbar transition-all duration-200 ${
              workspaceDensity === 'compact'
                ? 'text-[10px]'
                : workspaceDensity === 'focus'
                  ? 'text-[9px]'
                  : ''
            }`}
          >
            <div role="tablist" aria-label="Archivos abiertos" className="flex items-center">
              {openTabs.map((tab) => {
                const isActive = selectedFile === tab.path;
                const tabId = `ide-editor-tab-${encodeURIComponent(tab.path)}`;
                return (
                  <div
                    key={tab.path}
                    className={`flex items-center border-r border-slate-800/60 ${
                      isActive ? 'border-t-2 border-t-blue-500 bg-[#07090E]' : ''
                    }`}
                  >
                    <button
                      id={tabId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls="ide-editor-tabpanel"
                      tabIndex={isActive ? 0 : -1}
                      draggable
                      onClick={() => void selectFile(tab.path)}
                      onAuxClick={(event) => {
                        if (event.button === 1) {
                          event.preventDefault();
                          closeTab(tab.path, event);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                        event.preventDefault();
                        const currentIndex = openTabs.findIndex((item) => item.path === tab.path);
                        const direction = event.key === 'ArrowRight' ? 1 : -1;
                        const nextIndex =
                          (currentIndex + direction + openTabs.length) % openTabs.length;
                        const nextTab = openTabs[nextIndex];
                        if (nextTab) {
                          void selectFile(nextTab.path);
                          document
                            .getElementById(`ide-editor-tab-${encodeURIComponent(nextTab.path)}`)
                            ?.focus();
                        }
                      }}
                      onDragStart={(event) => {
                        draggedTabPathRef.current = tab.path;
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', tab.path);
                      }}
                      onDragOver={(event) => {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const draggedPath = draggedTabPathRef.current;
                        if (draggedPath) {
                          setOpenTabs((tabs) => reorderEditorTabs(tabs, draggedPath, tab.path));
                        }
                        draggedTabPathRef.current = null;
                      }}
                      onDragEnd={() => {
                        draggedTabPathRef.current = null;
                      }}
                      className={`flex items-center gap-2 px-3 py-1.5 text-xs select-none transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-400 ${
                        isActive
                          ? 'text-white font-medium'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                      }`}
                      title={`${tab.path} · arrastrar para reordenar · click medio para cerrar`}
                    >
                      <File
                        size={12}
                        className={tab.path.endsWith('.rs') ? 'text-orange-400' : 'text-blue-400'}
                      />
                      <span className="truncate max-w-44">{tab.name}</span>
                      {isActive && hasUnsavedChanges && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-amber-400"
                          title="Cambios sin guardar"
                        />
                      )}
                    </button>
                    <button
                      onClick={(event) => closeTab(tab.path, event)}
                      className="mr-1 rounded p-0.5 text-slate-500 hover:bg-slate-700/50 hover:text-white"
                      title={`Cerrar ${tab.name}`}
                      aria-label={`Cerrar pestaña ${tab.name}`}
                    >
                      <X size={11} />
                    </button>
                  </div>
                );
              })}

              {openTabs.length === 0 && (
                <div className="px-3 py-1.5 text-xs text-slate-500">
                  Espacio de trabajo activo · Seleccioná cualquier archivo del explorador
                </div>
              )}
            </div>

            <div className="flex-1" />

            {selectedFile && (
              <div className={`flex items-center gap-2 ${isCompact ? 'pr-2' : 'pr-3'}`}>
                {hasUnsavedChanges && (
                  <span className="text-[10px] text-amber-300 font-medium">● Modificado</span>
                )}
                <button
                  onClick={() => setSplitEditorEnabled(!splitEditorEnabled)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-all ${
                    splitEditorEnabled
                      ? 'bg-purple-600 hover:bg-purple-500 text-white'
                      : 'text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-700'
                  }`}
                  title={`Split Editor (Ctrl+\\) - ${splitEditorEnabled ? 'Desactivar' : 'Activar'} vista dividida`}
                  aria-label="Alternar vista dividida del editor"
                >
                  <Columns size={12} />
                  <span>Split</span>
                </button>
                <button
                  onClick={() => {
                    const ext = selectedFile.split('.').pop();
                    let command = '';
                    if (ext === 'rs') {
                      command = `cargo run --bin ${selectedFile}`;
                    } else if (ext === 'ts' || ext === 'tsx' || ext === 'js' || ext === 'jsx') {
                      command = `npm run dev`;
                    } else if (ext === 'py') {
                      command = `python ${selectedFile}`;
                    }
                    if (command) {
                      void executeCommand(command);
                    }
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium transition-all"
                  title="Ejecutar archivo"
                  aria-label="Ejecutar archivo seleccionado"
                >
                  <Play size={12} />
                  <span>Run</span>
                </button>
                <button
                  onClick={() => setShowSaveReview(true)}
                  disabled={!hasUnsavedChanges}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  aria-label="Guardar cambios del archivo"
                >
                  <Save size={12} />
                  <span>Guardar</span>
                </button>
              </div>
            )}
          </div>

          {/* Monaco Editor Container */}
          <div
            id="ide-editor-tabpanel"
            role="tabpanel"
            aria-labelledby={
              selectedFile ? `ide-editor-tab-${encodeURIComponent(selectedFile)}` : undefined
            }
            tabIndex={0}
            className="flex-1 overflow-hidden relative flex flex-col"
          >
            {selectedFile && (
              <div className="flex items-center gap-1 px-3 py-1.5 border-b border-slate-800/60 bg-[#0B0F19] text-xs text-slate-400">
                {selectedFile.split('/').map((part, idx, arr) => (
                  <React.Fragment key={idx}>
                    <span
                      className={`cursor-pointer hover:text-blue-400 transition-colors ${
                        idx === arr.length - 1 ? 'text-slate-200 font-medium' : ''
                      }`}
                      onClick={() => {
                        // Navigate to directory or file
                        if (idx === arr.length - 1) {
                          // Already at this file
                        } else {
                          // Could implement directory navigation
                        }
                      }}
                    >
                      {part}
                    </span>
                    {idx < arr.length - 1 && <span className="text-slate-600">/</span>}
                  </React.Fragment>
                ))}
              </div>
            )}
            <div className={`flex-1 overflow-hidden relative ${splitEditorEnabled ? 'flex' : ''}`}>
              {selectedFile ? (
                <>
                  {/* Primary Editor */}
                  <div
                    className={`${splitEditorEnabled ? 'flex-1 border-r border-slate-800' : 'w-full'} overflow-hidden`}
                  >
                    <Editor
                      height="100%"
                      language={getLanguageFromPath(selectedFile)}
                      value={editorContent}
                      onChange={(value) => setEditorContent(value || '')}
                      beforeMount={(monaco) => {
                        monaco.editor.defineTheme('premium-dark', monacoPremiumTheme);
                      }}
                      theme={
                        editorPreferences.theme === 'light'
                          ? 'vs'
                          : editorPreferences.theme === 'high-contrast'
                            ? 'hc-black'
                            : 'premium-dark'
                      }
                      options={{
                        minimap: {
                          enabled: editorPreferences.minimapEnabled && !splitEditorEnabled,
                        },
                        fontSize: editorPreferences.fontSize,
                        lineNumbers: editorPreferences.lineNumbers ? 'on' : 'off',
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                        fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
                        fontLigatures: editorPreferences.fontLigatures,
                        smoothScrolling: editorPreferences.smoothScrolling,
                        cursorBlinking: 'smooth',
                        cursorSmoothCaretAnimation: 'on',
                        tabSize: 2,
                        wordWrap: editorPreferences.wordWrap ? 'on' : 'off',
                        renderWhitespace: editorPreferences.renderWhitespace ? 'all' : 'none',
                        bracketPairColorization: {
                          enabled: editorPreferences.bracketPairColorization,
                        },
                        guides: { indentation: editorPreferences.indentGuides },
                        folding: editorPreferences.folding,
                      }}
                    />
                  </div>

                  {/* Secondary Editor (Split View) */}
                  {splitEditorEnabled && (
                    <div className="flex-1 overflow-hidden flex flex-col">
                      {secondaryFile ? (
                        <>
                          <div
                            className={`flex items-center gap-1 border-b border-slate-800/60 bg-[#0B0F19] text-slate-400 ${
                              isCompact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-xs'
                            }`}
                          >
                            {secondaryFile.split('/').map((part, idx, arr) => (
                              <React.Fragment key={idx}>
                                <span
                                  className={`cursor-pointer hover:text-blue-400 transition-colors ${
                                    idx === arr.length - 1 ? 'text-slate-200 font-medium' : ''
                                  }`}
                                >
                                  {part}
                                </span>
                                {idx < arr.length - 1 && <span className="text-slate-600">/</span>}
                              </React.Fragment>
                            ))}
                            <button
                              onClick={() => setSecondaryFile(null)}
                              className="ml-auto text-slate-500 hover:text-white rounded p-0.5 hover:bg-slate-700/50"
                              title="Cerrar editor secundario"
                            >
                              <X size={11} />
                            </button>
                          </div>
                          <div className="flex-1 overflow-hidden">
                            <Editor
                              height="100%"
                              language={getLanguageFromPath(secondaryFile)}
                              value={secondaryContent}
                              onChange={(value) => setSecondaryContent(value || '')}
                              beforeMount={(monaco) => {
                                monaco.editor.defineTheme('premium-dark', monacoPremiumTheme);
                              }}
                              theme={
                                editorPreferences.theme === 'light'
                                  ? 'vs'
                                  : editorPreferences.theme === 'high-contrast'
                                    ? 'hc-black'
                                    : 'premium-dark'
                              }
                              options={{
                                minimap: {
                                  enabled: editorPreferences.minimapEnabled,
                                },
                                fontSize: editorPreferences.fontSize,
                                lineNumbers: editorPreferences.lineNumbers ? 'on' : 'off',
                                scrollBeyondLastLine: false,
                                automaticLayout: true,
                                fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
                                fontLigatures: editorPreferences.fontLigatures,
                                smoothScrolling: editorPreferences.smoothScrolling,
                                cursorBlinking: 'smooth',
                                cursorSmoothCaretAnimation: 'on',
                                tabSize: 2,
                                wordWrap: editorPreferences.wordWrap ? 'on' : 'off',
                                renderWhitespace: editorPreferences.renderWhitespace
                                  ? 'all'
                                  : 'none',
                                bracketPairColorization: {
                                  enabled: editorPreferences.bracketPairColorization,
                                },
                                guides: { indentation: editorPreferences.indentGuides },
                                folding: editorPreferences.folding,
                              }}
                            />
                          </div>
                        </>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-slate-500 p-6 select-none">
                          <Columns size={48} className="mb-3 text-purple-400" />
                          <p className="text-sm">
                            Seleccioná un archivo para abrir en el editor secundario
                          </p>
                          <p className="text-xs text-slate-600 mt-2">
                            Click derecho en el explorador → "Abrir en Split"
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 select-none relative overflow-hidden bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(59,130,246,0.12),rgba(255,255,255,0))]">
                  {/* Subtle Grid Ambient Light */}
                  <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f293710_1px,transparent_1px),linear-gradient(to_bottom,#1f293710_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

                  {/* Radial glow behind badge */}
                  <div className="absolute top-[15%] left-1/2 -translate-x-1/2 w-64 h-32 bg-blue-600/10 blur-3xl rounded-full pointer-events-none" />

                  {/* Studio Hero Badge */}
                  <div className="relative mb-5">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-b from-[#1C243B] to-[#0F1422] border border-white/[0.12] text-3xl shadow-2xl shadow-blue-500/10 ring-1 ring-white/[0.05]">
                      🦀
                    </div>
                    <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-black ring-2 ring-[#07090E] animate-pulse">
                      ✓
                    </span>
                  </div>

                  <h3 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
                    ByeBut IDE{' '}
                    <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
                      v2.0 Native
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1.5 max-w-md text-center leading-relaxed">
                    Entorno de ingeniería local de alta densidad con predicción determinística en
                    Rust (:8080).
                  </p>

                  {/* Live System Metrics Row */}
                  <div className="mt-5 flex items-center gap-3">
                    <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-mono">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-emerald-300">Rust :8080</span>
                      <span className="text-emerald-500 font-semibold">
                        {rustAgent.status === 'healthy' || rustAgent.status === 'connecting'
                          ? 'LIVE'
                          : rustAgent.status.toUpperCase()}
                      </span>
                    </div>
                    {problems.length > 0 ? (
                      <div className="flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-[10px] font-mono">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                        <span className="text-red-300">
                          {problems.filter((p) => p.severity === 'error').length} errores
                        </span>
                        {problems.filter((p) => p.severity === 'warning').length > 0 && (
                          <span className="text-amber-300 ml-1">
                            {problems.filter((p) => p.severity === 'warning').length} warnings
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1 text-[10px] font-mono">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        <span className="text-emerald-400">0 errores detectados</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-mono">
                      <span className="text-violet-300">
                        {rustAgent.capabilities.length > 0
                          ? `${rustAgent.capabilities.length} caps`
                          : 'Cargando caps...'}
                      </span>
                    </div>
                  </div>

                  {/* Predictive Workflow Shortcuts (Predicción Rust) */}
                  <div className="mt-5 w-full max-w-lg rounded-xl border border-white/[0.08] bg-[#0B0F19]/90 backdrop-blur p-4 shadow-xl">
                    <div className="flex items-center justify-between mb-3 px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 font-mono">
                        <Sparkles size={12} className="text-blue-400" />
                        Acciones Recomendadas por Rust
                      </span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                          rustAgent.status === 'offline'
                            ? 'text-red-400 bg-red-500/10 border-red-500/20'
                            : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                        }`}
                      >
                        {rustAgent.status === 'offline'
                          ? 'Sidecar Offline'
                          : 'Prediction Engine Activo'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => void selectFile('AGENTS.md')}
                        className="group flex flex-col items-start p-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06] hover:border-blue-500/40 transition-all text-left"
                      >
                        <span className="text-xs font-semibold text-slate-200 group-hover:text-blue-300 flex items-center gap-1">
                          AGENTS.md
                        </span>
                        <span className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                          Manual operativo vivo
                        </span>
                      </button>

                      <button
                        onClick={() => void selectFile('rust-sidecar/src/main.rs')}
                        className="group flex flex-col items-start p-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06] hover:border-orange-500/40 transition-all text-left"
                      >
                        <span className="text-xs font-semibold text-slate-200 group-hover:text-orange-300 flex items-center gap-1">
                          Rust Engine
                        </span>
                        <span className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                          Sidecar Local :8080
                        </span>
                      </button>

                      <button
                        onClick={() => void selectFile('server/index.ts')}
                        className="group flex flex-col items-start p-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06] hover:border-emerald-500/40 transition-all text-left"
                      >
                        <span className="text-xs font-semibold text-slate-200 group-hover:text-emerald-300 flex items-center gap-1">
                          API Express
                        </span>
                        <span className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                          Gateway Auth & Data
                        </span>
                      </button>
                    </div>

                    {/* Keyboard Cheatsheet bar */}
                    <div className="mt-3.5 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-slate-400 font-mono px-1">
                      <span className="flex items-center gap-1">
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          Ctrl
                        </kbd>
                        <span>+</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          B
                        </kbd>
                        <span className="text-slate-500 ml-1">Sidebar</span>
                      </span>

                      <span className="flex items-center gap-1">
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          Ctrl
                        </kbd>
                        <span>+</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          `
                        </kbd>
                        <span className="text-slate-500 ml-1">Terminal</span>
                      </span>

                      <span className="flex items-center gap-1">
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          Ctrl
                        </kbd>
                        <span>+</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                          \
                        </kbd>
                        <span className="text-slate-500 ml-1">Split View</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Integrated Terminal — resizable */}
          <div
            style={{ height: terminalCollapsed ? 32 : terminalHeight }}
            className="border-t border-white/[0.08] bg-[#090D16] flex flex-col relative shrink-0 transition-all duration-200"
          >
            {/* Terminal resize handle (top edge) */}
            {!terminalCollapsed && (
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  dragTermRef.current = {
                    active: true,
                    startY: e.clientY,
                    startHeight: terminalHeight,
                  };
                  document.body.style.cursor = 'row-resize';
                  document.body.style.userSelect = 'none';
                }}
                className="absolute top-0 left-0 right-0 h-1.5 cursor-row-resize z-30 group hover:bg-blue-500/20 transition-colors"
                title="Arrastrar para redimensionar terminal"
              >
                <div className="absolute inset-x-0 top-0 h-px bg-slate-800/80 group-hover:bg-blue-500/60 group-active:bg-blue-400 transition-colors" />
                <div className="absolute left-1/2 top-[-3px] -translate-x-1/2 w-10 h-1.5 rounded-full bg-slate-700 group-hover:bg-blue-500 opacity-0 group-hover:opacity-100 transition-all" />
              </div>
            )}
            <div className="flex items-center justify-between h-8 px-3 border-b border-white/[0.08] bg-[#0F1422]">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setTerminalCollapsed(!terminalCollapsed)}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 group"
                  title={`${terminalCollapsed ? 'Expandir' : 'Colapsar'} Terminal (Ctrl+\`)`}
                >
                  {terminalCollapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  <span className="hidden group-hover:inline-block text-[9px] text-slate-500 ml-1">
                    ⌘`
                  </span>
                </button>
                <Terminal size={12} className="text-emerald-400" />
                {!terminalCollapsed && (
                  <>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Terminal
                    </span>
                    {/* Terminal Tabs */}
                    <div
                      role="tablist"
                      aria-label="Terminales"
                      className="ml-4 flex items-center gap-1"
                    >
                      {terminalTabs.map((tab) => (
                        <span
                          key={tab.id}
                          className={`group flex items-center rounded text-[10px] ${
                            activeTerminalTab === tab.id
                              ? 'bg-slate-700 text-white'
                              : 'text-slate-500 hover:bg-slate-800 hover:text-slate-300'
                          }`}
                        >
                          <button
                            id={`terminal-tab-${tab.id}`}
                            role="tab"
                            aria-selected={activeTerminalTab === tab.id}
                            aria-controls="terminal-panel"
                            onClick={() => setActiveTerminalTab(tab.id)}
                            className="px-2 py-0.5"
                          >
                            {tab.name}
                          </button>
                          {terminalTabs.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Cerrar ${tab.name}`}
                              title={`Cerrar ${tab.name}`}
                              onClick={() => closeTerminal(tab.id)}
                              className="px-1 text-slate-500 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                      <button
                        onClick={createTerminal}
                        className="text-slate-500 hover:text-white px-1 rounded hover:bg-slate-800"
                        title="New Terminal"
                        aria-label="Crear terminal"
                      >
                        +
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Quick Task Buttons */}
              {!terminalCollapsed && (
                <div
                  className="flex items-center gap-1 overflow-x-auto"
                  style={{ scrollbarWidth: 'none' }}
                >
                  {DEVELOPMENT_TASKS.map((task) => (
                    <button
                      key={task.id}
                      onClick={() => void runDevelopmentTask(task)}
                      disabled={runningTask !== null}
                      className="px-2 py-0.5 rounded text-[10px] font-mono border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] hover:border-slate-500 text-slate-300 transition-colors disabled:opacity-40 shrink-0"
                    >
                      {runningTask === task.id ? 'Ejecutando...' : task.label}
                    </button>
                  ))}
                  <button
                    onClick={() => setTerminalOutput([])}
                    className="text-[10px] text-slate-400 hover:text-white px-2 py-0.5 rounded hover:bg-white/[0.06] transition-colors shrink-0"
                  >
                    Limpiar
                  </button>
                </div>
              )}
            </div>

            {!terminalCollapsed && (
              <>
                {/* Terminal Output */}
                <div
                  id="terminal-panel"
                  role="tabpanel"
                  aria-labelledby={`terminal-tab-${activeTerminalTab}`}
                  className={`flex-1 overflow-y-auto custom-scrollbar font-mono space-y-1 ${
                    workspaceDensity === 'compact'
                      ? 'p-2 text-[10px]'
                      : workspaceDensity === 'focus'
                        ? 'p-1.5 text-[10px]'
                        : 'p-2.5 text-[11px]'
                  }`}
                >
                  {terminalOutput.map((line, idx) => (
                    <div
                      key={idx}
                      className={`whitespace-pre-wrap ${
                        line.startsWith('$')
                          ? 'text-cyan-300 font-bold'
                          : line.startsWith('✅')
                            ? 'text-emerald-400'
                            : line.startsWith('❌')
                              ? 'text-red-400'
                              : 'text-slate-400'
                      }`}
                    >
                      {line}
                    </div>
                  ))}
                  {terminalOutput.length === 0 && (
                    <div className="space-y-1">
                      <div className="text-slate-500 text-[11px] font-mono">
                        <span className="text-emerald-400">byebut</span>
                        <span className="text-slate-600">@</span>
                        <span className="text-blue-400">ide</span>
                        <span className="text-slate-600">:~$</span>
                        <span className="text-slate-400 ml-2">_</span>
                      </div>
                      <div className="text-slate-600 text-[10px] font-mono pl-2 border-l border-slate-800">
                        Terminal lista · cargo, git, npm, tsc, python disponibles
                      </div>
                      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-800/40">
                        {['cargo check', 'git status', 'npm run type-check'].map((cmd) => (
                          <button
                            key={cmd}
                            onClick={() => {
                              setTerminalInput(cmd);
                            }}
                            className="text-[10px] font-mono px-2 py-0.5 rounded border border-slate-800 bg-slate-900/60 text-slate-500 hover:text-slate-300 hover:border-slate-700 transition-colors"
                          >
                            {cmd}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Terminal Prompt Input */}
                <div className="flex items-center gap-2 px-3 py-1.5 border-t border-slate-800/60 bg-black/40">
                  <span className="text-emerald-400 font-mono text-xs font-bold">$</span>
                  <input
                    id="ide-terminal-input"
                    name="ide-terminal-input"
                    type="text"
                    value={terminalInput}
                    onChange={(e) => setTerminalInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && terminalInput.trim()) {
                        void executeCommand(terminalInput);
                        setTerminalInput('');
                      }
                    }}
                    placeholder="Escribí un comando y presioná Enter..."
                    className="flex-1 bg-transparent text-xs text-white placeholder-slate-600 outline-none font-mono"
                  />
                </div>
              </>
            )}
          </div>
        </main>

        {/* Right Side Agent Console — resizable, Cursor/Devin style */}
        {showAgentLoaded && showAgent && secondarySidebarVisible && (
          <aside
            style={{
              width: agentMaximized ? '100%' : agentWidth,
              position: agentMaximized ? 'absolute' : 'relative',
              top: agentMaximized ? 0 : 'auto',
              right: agentMaximized ? 0 : 'auto',
              bottom: agentMaximized ? 0 : 'auto',
              height: agentMaximized ? '100%' : 'auto',
            }}
            className="border-l border-slate-800/80 bg-[#0B0F19] flex flex-col shrink-0 shadow-2xl z-10"
          >
            {/* Agent resize handle (left edge) */}
            {!agentMaximized && (
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  dragAgentRef.current = {
                    active: true,
                    startX: e.clientX,
                    startWidth: agentWidth,
                  };
                  document.body.style.cursor = 'col-resize';
                  document.body.style.userSelect = 'none';
                }}
                className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-30 group hover:bg-blue-500/20 transition-colors"
                title="Arrastrar para redimensionar consola del agente"
              >
                <div className="absolute inset-y-0 left-0 w-px bg-slate-800/80 group-hover:bg-blue-500/60 group-active:bg-blue-400 transition-colors" />
                <div className="absolute top-1/2 left-[-3px] -translate-y-1/2 h-10 w-1.5 rounded-full bg-slate-700 group-hover:bg-blue-500 opacity-0 group-hover:opacity-100 transition-all" />
              </div>
            )}

            {/* Agent Panel Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/80 bg-gradient-to-r from-blue-950/40 to-transparent shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-blue-400 animate-pulse" />
                <span className="text-xs font-bold tracking-wide text-white">
                  AGENTE AUTÓNOMO RUST
                </span>
                {!agentMaximized && !agentCompactMode && (
                  <span className="text-[9px] text-slate-500 font-mono ml-1">{agentWidth}px</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {/* Compact Mode toggle */}
                {!agentMaximized && (
                  <button
                    onClick={() => setAgentCompactMode(!agentCompactMode)}
                    className={`text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors ${agentCompactMode ? 'text-blue-400' : ''}`}
                    title={agentCompactMode ? 'Modo normal' : 'Modo compacto'}
                    aria-label={
                      agentCompactMode ? 'Modo normal de consola' : 'Modo compacto de consola'
                    }
                  >
                    <Minimize2 size={13} />
                  </button>
                )}
                {/* Maximize / Restore toggle */}
                <button
                  onClick={() => setAgentMaximized((v) => !v)}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                  title={agentMaximized ? 'Restaurar tamaño' : 'Maximizar consola'}
                  aria-label={
                    agentMaximized ? 'Restaurar tamaño de consola' : 'Maximizar consola del agente'
                  }
                >
                  <svg
                    width={13}
                    height={13}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {agentMaximized ? (
                      <>
                        <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                        <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                        <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                        <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                      </>
                    ) : (
                      <>
                        <polyline points="15 3 21 3 21 9" />
                        <polyline points="9 21 3 21 3 15" />
                        <line x1="21" y1="3" x2="14" y2="10" />
                        <line x1="3" y1="21" x2="10" y2="14" />
                      </>
                    )}
                  </svg>
                </button>
                <button
                  onClick={() => {
                    setShowAgent(false);
                    setAgentMaximized(false);
                    setAgentCompactMode(false);
                  }}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                  title="Cerrar consola"
                  aria-label="Cerrar consola del agente"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* Agent Console Body */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {agentCompactMode ? (
                <div className="h-full flex items-center justify-center p-4">
                  <div className="text-center">
                    <Sparkles size={24} className="text-blue-400 animate-pulse mx-auto mb-2" />
                    <p className="text-xs text-slate-400">Modo compacto activo</p>
                    <p className="text-[10px] text-slate-600 mt-1">
                      Click en el icono de minimizar para ver el panel completo
                    </p>
                  </div>
                </div>
              ) : (
                <ByeButAgentConsole />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* System Health — DRP Monitor */}
      {!systemHealthHidden && (
        <section className="shrink-0 border-t border-slate-800/80 z-20 bg-[#07090E]">
          <div
            className="flex items-center justify-between px-4 py-2 cursor-pointer hover:bg-slate-800/30 transition-colors"
            onClick={() => setSystemHealthCollapsed(!systemHealthCollapsed)}
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              System Health
            </h2>
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSystemHealthHidden(true);
                }}
                className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                title="Ocultar System Health"
                aria-label="Ocultar System Health"
              >
                <X size={14} />
              </button>
              <button
                className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                aria-label={
                  systemHealthCollapsed ? 'Expandir System Health' : 'Colapsar System Health'
                }
                title={systemHealthCollapsed ? 'Expandir System Health' : 'Colapsar System Health'}
              >
                {systemHealthCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>
            </div>
          </div>
          {!systemHealthCollapsed && (
            <div className="p-3 pt-0">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <DRPStatusPanel />
                <DRPSmokeTestPanel />
              </div>
            </div>
          )}
        </section>
      )}

      {/* Golden Viewport Metrics - IDE Bottom Status Bar (24px h-6) */}
      <IDEStatusBar
        items={
          <div className="flex items-center justify-between w-full h-full">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setActivePanel('git')}
                className="flex items-center gap-1 text-slate-400 hover:text-blue-300 transition-colors"
                title="Rama Git activa"
              >
                <GitBranch size={11} className="text-blue-400" />
                <span>{repoMeta.branch}</span>
              </button>
              <span className="text-slate-700">│</span>
              <span
                className={`flex items-center gap-1.5 ${
                  rustAgent.status === 'offline' ? 'text-red-400' : 'text-emerald-400'
                }`}
                title={`Rust Sidecar: ${rustAgent.status}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    rustAgent.status === 'offline' ? 'bg-red-400' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                <span className="font-semibold">:8080</span>
                <span className="text-slate-500 text-[9px] font-normal">{rustAgent.status}</span>
              </span>
              <span className="text-slate-700">│</span>
              <button
                onClick={() => setActivePanel('problems')}
                className={`flex items-center gap-1.5 transition-colors ${
                  problems.filter((p) => p.severity === 'error').length > 0
                    ? 'text-red-400 hover:text-red-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Ver diagnósticos"
              >
                <span>{problems.filter((p) => p.severity === 'error').length} errors</span>
                <span className="text-slate-600">·</span>
                <span
                  className={
                    problems.filter((p) => p.severity === 'warning').length > 0
                      ? 'text-amber-400'
                      : ''
                  }
                >
                  {problems.filter((p) => p.severity === 'warning').length} warnings
                </span>
              </button>
              {gitChanges.length > 0 && (
                <>
                  <span className="text-slate-700">│</span>
                  <button
                    onClick={() => setActivePanel('git')}
                    className="flex items-center gap-1 text-amber-400 hover:text-amber-300 transition-colors"
                    title="Ver cambios Git"
                  >
                    <span className="font-mono">{gitChanges.length}⊕</span>
                    <span className="text-[9px] text-slate-500">staged</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              {openTabs.length > 0 && (
                <>
                  <span className="text-slate-400">
                    {openTabs.length} tab{openTabs.length !== 1 ? 's' : ''}
                  </span>
                  <span className="text-slate-700">│</span>
                </>
              )}
              <span className="text-slate-500">
                DRP: <span className="text-emerald-400">OK</span>
              </span>
              <span className="text-slate-700">│</span>
              <span className="text-slate-400">UTF-8</span>
              <span className="text-slate-700">│</span>
              <span className="text-slate-400">
                {selectedFile
                  ? selectedFile.endsWith('.rs')
                    ? 'Rust'
                    : selectedFile.endsWith('.tsx')
                      ? 'TypeScript JSX'
                      : selectedFile.endsWith('.ts')
                        ? 'TypeScript'
                        : selectedFile.endsWith('.py')
                          ? 'Python'
                          : selectedFile.endsWith('.md')
                            ? 'Markdown'
                            : selectedFile.endsWith('.json')
                              ? 'JSON'
                              : selectedFile.endsWith('.toml')
                                ? 'TOML'
                                : 'Text'
                  : '— Ready —'}
              </span>
            </div>
          </div>
        }
      />

      {/* Save Diff Review Modal */}
      {showSaveReview && selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <section
            className="w-full max-w-xl rounded-xl border border-slate-700 bg-[#0D1117] p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldAlert size={16} className="text-orange-400" />
                  Revisar y Validar Cambios
                </h2>
                <p className="mt-1 text-xs text-slate-400 font-mono">{selectedFile}</p>
              </div>
              <button
                onClick={() => setShowSaveReview(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/20 p-2.5">
                <div className="text-base font-bold text-emerald-400">+{changeSummary.added}</div>
                <div className="text-[10px] text-slate-400 uppercase mt-0.5">Líneas agregadas</div>
              </div>
              <div className="rounded-lg border border-red-900/60 bg-red-950/20 p-2.5">
                <div className="text-base font-bold text-red-400">-{changeSummary.removed}</div>
                <div className="text-[10px] text-slate-400 uppercase mt-0.5">Líneas eliminadas</div>
              </div>
              <div className="rounded-lg border border-blue-900/60 bg-blue-950/20 p-2.5">
                <div className="text-base font-bold text-blue-400">1</div>
                <div className="text-[10px] text-slate-400 uppercase mt-0.5">
                  Archivo modificado
                </div>
              </div>
            </div>

            {/* Diff Preview */}
            <div className="mt-4 max-h-60 overflow-y-auto custom-scrollbar rounded-lg border border-slate-800 bg-black/60 font-mono text-[11px]">
              {diffLines.map((line, idx) => (
                <div
                  key={idx}
                  className={`px-3 py-0.5 whitespace-pre-wrap ${
                    line.type === 'added'
                      ? 'bg-emerald-950/50 text-emerald-300'
                      : line.type === 'removed'
                        ? 'bg-red-950/50 text-red-300'
                        : 'text-slate-500'
                  }`}
                >
                  <span className="select-none mr-2 opacity-50">
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                  </span>
                  {line.text || ' '}
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEditorContent(originalContent);
                  setShowSaveReview(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-red-900/60 text-red-400 hover:bg-red-950/30 transition-colors"
              >
                Descartar cambios
              </button>
              <button
                type="button"
                onClick={() => setShowSaveReview(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={() => void applySave()}
                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold transition-colors shadow-md shadow-orange-600/30"
              >
                Aplicar y Escribir en Disco
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Command Palette */}
      {commandPaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/70 backdrop-blur-sm"
          onClick={() => {
            setCommandPaletteOpen(false);
            setCommandPaletteQuery('');
          }}
        >
          <div
            className="w-full max-w-xl bg-[#0D1120] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden ring-1 ring-white/[0.05]"
            style={{ boxShadow: '0 32px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.06)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input */}
            <div className="flex items-center px-4 py-3.5 border-b border-white/[0.08] bg-[#0B0F19]/80">
              <svg
                width={16}
                height={16}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-slate-400 mr-3 shrink-0"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                id="command-palette-input"
                name="command-palette-input"
                type="text"
                value={commandPaletteQuery}
                onChange={(e) => setCommandPaletteQuery(e.target.value)}
                placeholder="Escribí un comando... (ej: terminal, sidebar, rust)"
                className="flex-1 bg-transparent text-white text-sm outline-none placeholder-slate-600 font-medium"
                autoFocus
              />
              <kbd className="text-[9px] text-slate-600 font-mono bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5 ml-3">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[60vh] overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
              {filteredCommands.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <div className="text-2xl mb-2">🔍</div>
                  <p className="text-sm text-slate-500">
                    Sin resultados para &quot;{commandPaletteQuery}&quot;
                  </p>
                </div>
              ) : (
                <>
                  {(['Navigation', 'Panels', 'Toggles'] as const).map((category) => {
                    const categoryCommands = filteredCommands.filter(
                      (cmd) => cmd.category === category
                    );
                    if (categoryCommands.length === 0) return null;
                    const catIcon =
                      category === 'Navigation' ? '⎈' : category === 'Panels' ? '▣' : '⇄';
                    const catColor =
                      category === 'Navigation'
                        ? 'text-blue-400'
                        : category === 'Panels'
                          ? 'text-violet-400'
                          : 'text-amber-400';
                    return (
                      <div key={category}>
                        <div
                          className={`flex items-center gap-2 px-4 py-2 text-[9px] font-bold uppercase tracking-widest ${catColor} bg-white/[0.02] border-b border-white/[0.05]`}
                        >
                          <span>{catIcon}</span>
                          <span>{category}</span>
                        </div>
                        {categoryCommands.map((cmd) => (
                          <button
                            key={cmd.id}
                            onClick={() => {
                              cmd.action();
                              setCommandPaletteOpen(false);
                              setCommandPaletteQuery('');
                            }}
                            className="group w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/[0.05] transition-colors text-left border-b border-white/[0.03] last:border-0"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-6 h-6 rounded-md bg-white/[0.04] group-hover:bg-white/[0.08] flex items-center justify-center text-slate-400 text-[11px] shrink-0 transition-colors">
                                <span className="font-mono text-xs">
                                  {category === 'Navigation'
                                    ? '⎈'
                                    : category === 'Panels'
                                      ? '▣'
                                      : '⇄'}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <span className="text-sm text-slate-100 group-hover:text-white font-medium block transition-colors">
                                  {cmd.label}
                                </span>
                              </div>
                            </div>
                            {cmd.shortcut && (
                              <div className="flex items-center gap-1 shrink-0 ml-4">
                                {cmd.shortcut.split('+').map((k, i) => (
                                  <kbd
                                    key={i}
                                    className="px-1.5 py-0.5 rounded text-[9px] font-mono text-slate-400 bg-slate-800 border border-slate-700"
                                  >
                                    {k}
                                  </kbd>
                                ))}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* Footer hint */}
            <div className="flex items-center justify-between px-4 py-2 border-t border-white/[0.06] bg-[#0B0F19]/60">
              <div className="flex items-center gap-3 text-[10px] text-slate-600">
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[9px]">
                    ↑↓
                  </kbd>{' '}
                  Navegar
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-[9px]">
                    ↵
                  </kbd>{' '}
                  Ejecutar
                </span>
              </div>
              <span className="text-[10px] text-slate-700 font-mono">
                {filteredCommands.length} comandos
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Quick Open Modal — Cursor style */}
      {quickOpenOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/70 backdrop-blur-sm"
          onClick={() => {
            setQuickOpenOpen(false);
            setQuickOpenQuery('');
            setQuickOpenSelectedIndex(0);
          }}
        >
          <div
            className="w-full max-w-xl bg-[#0D1120] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden ring-1 ring-white/[0.05]"
            style={{ boxShadow: '0 32px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.06)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input */}
            <div className="flex items-center px-4 py-3.5 border-b border-white/[0.08] bg-[#0B0F19]/80">
              <svg
                width={16}
                height={16}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-blue-400 mr-3 shrink-0"
              >
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <input
                id="quick-open-input"
                name="quick-open-input"
                type="text"
                value={quickOpenQuery}
                onChange={(e) => setQuickOpenQuery(e.target.value)}
                placeholder="Abrir archivo... (nombre o ruta)"
                className="flex-1 bg-transparent text-white text-sm outline-none placeholder-slate-600 font-medium"
                autoFocus
              />
              <div className="flex items-center gap-1 ml-3">
                <kbd className="text-[9px] text-slate-600 font-mono bg-slate-800 border border-slate-700 rounded px-1 py-0.5">
                  ↑↓
                </kbd>
                <kbd className="text-[9px] text-slate-600 font-mono bg-slate-800 border border-slate-700 rounded px-1 py-0.5">
                  ↵
                </kbd>
                <kbd className="text-[9px] text-slate-600 font-mono bg-slate-800 border border-slate-700 rounded px-1 py-0.5">
                  ESC
                </kbd>
              </div>
            </div>

            {/* File List */}
            <div className="max-h-[60vh] overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
              {!quickOpenQuery && recentFiles.length > 0 && (
                <div className="px-4 py-1.5 text-[9px] font-bold uppercase tracking-widest text-slate-600 bg-white/[0.02] border-b border-white/[0.04]">
                  Recientes
                </div>
              )}
              {quickOpenResults.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <div className="text-2xl mb-2">📂</div>
                  <p className="text-sm text-slate-500">Sin archivos que coincidan</p>
                </div>
              ) : (
                quickOpenResults.map((file, idx) => {
                  const isSelected = idx === quickOpenSelectedIndex;
                  const ext = file.split('.').pop() ?? '';
                  const filename = file.split('/').pop() ?? file;
                  const dir = file.includes('/') ? file.substring(0, file.lastIndexOf('/')) : '';
                  const extColor: Record<string, string> = {
                    rs: 'text-orange-400 bg-orange-500/10',
                    tsx: 'text-blue-400 bg-blue-500/10',
                    ts: 'text-blue-300 bg-blue-500/8',
                    py: 'text-yellow-400 bg-yellow-500/10',
                    md: 'text-slate-300 bg-slate-500/10',
                    toml: 'text-amber-400 bg-amber-500/10',
                    json: 'text-green-400 bg-green-500/10',
                    yaml: 'text-pink-400 bg-pink-500/10',
                    yml: 'text-pink-400 bg-pink-500/10',
                    sql: 'text-cyan-400 bg-cyan-500/10',
                  };
                  const colorClass = extColor[ext] ?? 'text-slate-400 bg-slate-500/10';
                  const isRecent = recentFiles.includes(file) && !quickOpenQuery;

                  return (
                    <button
                      key={file}
                      onClick={() => {
                        void selectFile(file);
                        setQuickOpenOpen(false);
                        setQuickOpenQuery('');
                        setQuickOpenSelectedIndex(0);
                      }}
                      className={`group w-full px-4 py-2.5 flex items-center gap-3 transition-colors text-left border-b border-white/[0.03] last:border-0 ${
                        isSelected
                          ? 'bg-blue-600/15 border-l-2 border-l-blue-500'
                          : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      {/* Extension badge */}
                      <div
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold font-mono uppercase ${colorClass}`}
                      >
                        {ext || 'file'}
                      </div>

                      {/* File info */}
                      <div className="flex-1 min-w-0">
                        <span
                          className={`text-sm font-medium truncate block ${
                            isSelected ? 'text-white' : 'text-slate-200 group-hover:text-white'
                          }`}
                        >
                          {filename}
                        </span>
                        {dir && (
                          <span className="text-[10px] text-slate-600 truncate block font-mono">
                            {dir}
                          </span>
                        )}
                      </div>

                      {/* Recent tag */}
                      {isRecent && (
                        <span className="shrink-0 text-[9px] font-mono text-slate-600 bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700">
                          reciente
                        </span>
                      )}

                      {/* Arrow on hover/select */}
                      <svg
                        width={12}
                        height={12}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={`shrink-0 transition-opacity ${isSelected ? 'opacity-100 text-blue-400' : 'opacity-0 group-hover:opacity-40 text-slate-400'}`}
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-2 border-t border-white/[0.06] bg-[#0B0F19]/60">
              <span className="text-[10px] text-slate-700 font-mono">
                {quickOpenResults.length} archivos
              </span>
              <div className="flex items-center gap-2 text-[10px] text-slate-600">
                <span>Ctrl+P → Quick Open</span>
                <span className="text-slate-800">·</span>
                <span>Ctrl+Shift+F → Buscar</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Context Menu for File Operations */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-slate-800 border border-slate-700 rounded-lg shadow-xl py-1 min-w-48"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => {
              void selectFile(contextMenu.path);
              setContextMenu(null);
            }}
            className="w-full px-4 py-2 text-left text-sm text-slate-200 hover:bg-slate-700 flex items-center gap-2"
          >
            <File size={14} />
            Abrir
          </button>
          {splitEditorEnabled && (
            <button
              onClick={() => {
                void selectFile(contextMenu.path, 'secondary');
                setContextMenu(null);
              }}
              className="w-full px-4 py-2 text-left text-sm text-slate-200 hover:bg-slate-700 flex items-center gap-2"
            >
              <Columns size={14} />
              Abrir en Split
            </button>
          )}
          <button
            onClick={() => {
              setSplitEditorEnabled(true);
              void selectFile(contextMenu.path, 'secondary');
              setContextMenu(null);
            }}
            className="w-full px-4 py-2 text-left text-sm text-slate-200 hover:bg-slate-700 flex items-center gap-2"
          >
            <Columns size={14} />
            Activar Split y Abrir
          </button>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsPanel
          preferences={editorPreferences}
          onChange={updateEditorPreferences}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
