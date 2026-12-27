import type { SidebarMode } from '../SemanticSidebar';

export type PanelTier = 'essential' | 'on-demand' | 'lab';

export interface IDEPanelMeta {
  id: SidebarMode;
  title: string;
  tier: PanelTier;
  /** Slash command alias for chat-first invocation (e.g. "/quantum") */
  command: string;
  description: string;
}

/**
 * Simplified IDE panel registry.
 * Only `essential` panels appear in the default sidebar.
 * `on-demand` and `lab` panels stay hidden until invoked via Chat or Command Palette.
 */
export const IDE_PANEL_REGISTRY: Record<SidebarMode, IDEPanelMeta> = {
  // --- Essential (visible by default) ---
  explorer: {
    id: 'explorer',
    title: 'Explorador',
    tier: 'essential',
    command: '/files',
    description: 'Árbol de archivos del proyecto',
  },
  search: {
    id: 'search',
    title: 'Búsqueda',
    tier: 'essential',
    command: '/search',
    description: 'Búsqueda rápida en el proyecto',
  },
  git: {
    id: 'git',
    title: 'Git',
    tier: 'essential',
    command: '/git',
    description: 'Control de código fuente',
  },
  activity: {
    id: 'activity',
    title: 'Actividad',
    tier: 'essential',
    command: '/activity',
    description: 'Actividad reciente del sistema',
  },

  // --- On-demand (invoked via chat or shortcut) ---
  'chat-build': {
    id: 'chat-build',
    title: 'Chat & Agente',
    tier: 'on-demand',
    command: '/chat',
    description: 'Agente autónomo chat-first',
  },
  problems: {
    id: 'problems',
    title: 'Problemas',
    tier: 'on-demand',
    command: '/problems',
    description: 'Diagnósticos y errores',
  },
  testing: {
    id: 'testing',
    title: 'Testing',
    tier: 'on-demand',
    command: '/test',
    description: 'Testing y cobertura',
  },
  metrics: {
    id: 'metrics',
    title: 'Métricas',
    tier: 'on-demand',
    command: '/metrics',
    description: 'Métricas de rendimiento',
  },
  workflows: {
    id: 'workflows',
    title: 'Workflows',
    tier: 'on-demand',
    command: '/workflows',
    description: 'Workflows autónomos',
  },
  'nervio-monitor': {
    id: 'nervio-monitor',
    title: 'Monitor Nervio',
    tier: 'on-demand',
    command: '/nervio',
    description: 'Estado del bus multi-agente Nervio',
  },
  'duo-playground': {
    id: 'duo-playground',
    title: 'Duo Playground',
    tier: 'on-demand',
    command: '/duo',
    description: 'Debate proposer↔verifier',
  },
  'panel-order': {
    id: 'panel-order',
    title: 'Orden de Paneles',
    tier: 'on-demand',
    command: '/panels',
    description: 'Reordenar paneles visibles',
  },

  // --- Lab (hidden by default, invoked via chat command) ---
  predictions: {
    id: 'predictions',
    title: 'Predicciones',
    tier: 'lab',
    command: '/predict',
    description: 'Inteligencia predictiva',
  },
  'app-generator': {
    id: 'app-generator',
    title: 'App Generator',
    tier: 'lab',
    command: '/gen-app',
    description: 'Generador de aplicaciones',
  },
  'topology-3d': {
    id: 'topology-3d',
    title: 'Topología 3D',
    tier: 'lab',
    command: '/topology',
    description: 'Visualización 3D experimental',
  },
  'auto-discovery': {
    id: 'auto-discovery',
    title: 'Auto Discovery',
    tier: 'lab',
    command: '/discover',
    description: 'Descubrimiento automático',
  },
  'evolution-ledger': {
    id: 'evolution-ledger',
    title: 'Evolution Ledger',
    tier: 'lab',
    command: '/evolution',
    description: 'Registro de evolución',
  },
  'technical-debt': {
    id: 'technical-debt',
    title: 'Deuda Técnica',
    tier: 'lab',
    command: '/debt',
    description: 'Análisis de deuda técnica',
  },
  'local-rust': {
    id: 'local-rust',
    title: 'Local Rust',
    tier: 'lab',
    command: '/rust',
    description: 'Sidecars Rust locales',
  },
  'full-stack': {
    id: 'full-stack',
    title: 'Full Stack Generator',
    tier: 'lab',
    command: '/fullstack',
    description: 'Generador full-stack',
  },
  'continuous-learning': {
    id: 'continuous-learning',
    title: 'Continuous Learning',
    tier: 'lab',
    command: '/learning',
    description: 'Aprendizaje continuo',
  },
  'tech-radar': {
    id: 'tech-radar',
    title: 'Tech Radar',
    tier: 'lab',
    command: '/radar',
    description: 'Radar tecnológico',
  },
  'biological-systems': {
    id: 'biological-systems',
    title: 'Sistemas Biomiméticos',
    tier: 'lab',
    command: '/bio',
    description: 'Self-healing biomimético',
  },
  multiverse: {
    id: 'multiverse',
    title: 'Multiverso',
    tier: 'lab',
    command: '/multiverse',
    description: 'Simulación de multiverso',
  },
  'quantum-swarm': {
    id: 'quantum-swarm',
    title: 'Quantum Swarm',
    tier: 'lab',
    command: '/quantum',
    description: 'Copilot de enjambre cuántico',
  },
  'quantum-speculative': {
    id: 'quantum-speculative',
    title: 'Quantum Speculative',
    tier: 'lab',
    command: '/speculative',
    description: 'Motor especulativo cuántico',
  },
  'knowledge-synthesizer': {
    id: 'knowledge-synthesizer',
    title: 'Síntesis de Conocimiento',
    tier: 'lab',
    command: '/synthesize',
    description: 'Síntesis automática de docs',
  },
  'energy-lab': {
    id: 'energy-lab',
    title: 'Laboratorio Energético',
    tier: 'lab',
    command: '/energy',
    description: 'BEDS-2026 / laboratorio energético',
  },
  'self-play': {
    id: 'self-play',
    title: 'Self-Play',
    tier: 'lab',
    command: '/selfplay',
    description: 'Self-play autónomo',
  },
  'voice-commands': {
    id: 'voice-commands',
    title: 'Comandos de Voz',
    tier: 'lab',
    command: '/voice',
    description: 'Registro de comandos de voz',
  },
  'audio-recorder': {
    id: 'audio-recorder',
    title: 'Grabador de Audio',
    tier: 'lab',
    command: '/audio',
    description: 'Grabación de audio en IDE',
  },
};

export const ESSENTIAL_SIDEBAR_MODES: SidebarMode[] = ['explorer', 'search', 'git', 'activity'];

export const IDE_SHORTCUTS = [
  { keys: 'Ctrl+P', action: 'Quick Open (archivos)' },
  { keys: 'Ctrl+Shift+P', action: 'Command Palette (comandos y paneles lab)' },
  { keys: 'Ctrl+`', action: 'Mostrar / ocultar terminal' },
  { keys: 'Ctrl+B', action: 'Mostrar / ocultar sidebar' },
  { keys: 'Escape', action: 'Cerrar modal o panel activo' },
] as const;

export function resolvePanelByCommand(input: string): IDEPanelMeta | null {
  const normalized = input.trim().toLowerCase();
  if (!normalized.startsWith('/')) return null;
  const cmd = normalized.split(/\s+/)[0];
  return (
    Object.values(IDE_PANEL_REGISTRY).find(
      (panel) => panel.command.toLowerCase() === cmd || `/${panel.id}` === cmd
    ) ?? null
  );
}
