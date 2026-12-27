import type { SidebarMode } from './SemanticSidebar';

export const SIDEBAR_TITLES: Record<SidebarMode, string> = {
  explorer: 'Explorador',
  search: 'Búsqueda en Proyecto',
  git: 'Control de Código Fuente',
  problems: 'Problemas y Diagnósticos',
  activity: 'Actividad del Sistema',
  testing: 'Testing y Cobertura',
  predictions: 'Inteligencia Predictiva',
  'app-generator': 'Generador de Aplicaciones',
  'topology-3d': 'Topología 3D',
  'auto-discovery': 'Auto Discovery',
  'evolution-ledger': 'Evolution Ledger',
  'technical-debt': 'Deuda Técnica',
  'local-rust': 'Local Rust',
  'full-stack': 'Full Stack Generator',
  'continuous-learning': 'Continuous Learning',
  'tech-radar': 'Tech Radar',
  'biological-systems': 'Sistemas Biomiméticos',
  multiverse: 'Multiverso Cuántico',
  'quantum-swarm': 'Quantum Swarm Copilot',
  'quantum-speculative': 'Quantum Speculative',
  'knowledge-synthesizer': 'Síntesis de Conocimiento',
  'energy-lab': 'Laboratorio Energético',
  'chat-build': 'Chat & Agente Autónomo',
  'self-play': 'Self-Play AlphaGo',
  workflows: 'Workflows Autónomos',
  'duo-playground': 'Duo Playground',
  'nervio-monitor': 'Monitor Nervio',
  metrics: 'Métricas de Rendimiento',
  'voice-commands': 'Comandos de Voz',
  'audio-recorder': 'Grabador de Audio',
  'panel-order': 'Orden de Paneles',
};

// Learning Loop Components
import { useMetaLearningEngine } from './useMetaLearningEngine';
import { useUserStyleLearning } from './useUserStyleLearning';
import { usePatternDetection } from './usePatternDetection';
import { useFeedbackLoop } from './useFeedbackLoop';

export const RUST_SIDECAR_LABEL = (() => {
  const configuredUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL;
  if (!configuredUrl) return 'Rust Sidecar';

  try {
    const { hostname, port } = new URL(configuredUrl);
    return port ? `Rust :${port}` : `Rust (${hostname})`;
  } catch {
    return 'Rust Sidecar';
  }
})();

export const customScrollbarStyles = `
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
export const monacoPremiumTheme = {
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
