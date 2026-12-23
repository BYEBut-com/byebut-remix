/**
 * ByeBut Motion & Design Tokens Engine
 * Unifica espaciado (spacing scale), colores semánticos, radios y física de movimiento
 * alineados con `byebut-motion-craft` (GPU-only + prefers-reduced-motion).
 */

export type CraftPresetId =
  'sovereign-dark' | 'eco-precision' | 'bento-telemetry' | 'editorial-kinetic';

export interface CraftColorTokens {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  borderSubtle: string;
  borderActive: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentGlow: string;
}

export interface CraftSpacingTokens {
  unitPx: 4 | 8;
  sectionY: string;
  containerMax: string;
  cardPadding: string;
  gridGap: string;
  radiusCard: string;
  radiusPill: string;
}

export interface CraftMotionTokens {
  easing: string;
  springStiffness: number;
  springDamping: number;
  durationFastMs: number;
  durationBaseMs: number;
  staggerMs: number;
  gpuOnlyProps: readonly ['transform', 'opacity'];
}

export interface CraftPreset {
  id: CraftPresetId;
  name: string;
  description: string;
  colors: CraftColorTokens;
  spacing: CraftSpacingTokens;
  motion: CraftMotionTokens;
}

export const CRAFT_PRESETS: Record<CraftPresetId, CraftPreset> = {
  'sovereign-dark': {
    id: 'sovereign-dark',
    name: 'Sovereign Dark',
    description: 'Default Enterprise / Fintech / Legal — alto contraste y spotlight sutil.',
    colors: {
      bgCanvas: '#090D16',
      bgSurface: '#111827',
      bgElevated: '#161F33',
      borderSubtle: '#1F2937',
      borderActive: 'rgba(16, 185, 129, 0.45)',
      textPrimary: '#F9FAFB',
      textMuted: '#9CA3AF',
      accent: '#10B981',
      accentGlow: 'rgba(16, 185, 129, 0.18)',
    },
    spacing: {
      unitPx: 4,
      sectionY: '5rem',
      containerMax: '1280px',
      cardPadding: '1.5rem',
      gridGap: '1.25rem',
      radiusCard: '1rem',
      radiusPill: '9999px',
    },
    motion: {
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      springStiffness: 260,
      springDamping: 26,
      durationFastMs: 180,
      durationBaseMs: 360,
      staggerMs: 60,
      gpuOnlyProps: ['transform', 'opacity'],
    },
  },
  'eco-precision': {
    id: 'eco-precision',
    name: 'Eco-Precision',
    description: 'ESG / Carbon / Agro — telemetría viva y reveal progresivo por scroll.',
    colors: {
      bgCanvas: '#071310',
      bgSurface: '#0D211B',
      bgElevated: '#132E26',
      borderSubtle: '#1C3D33',
      borderActive: 'rgba(52, 211, 153, 0.5)',
      textPrimary: '#ECFDF5',
      textMuted: '#A7F3D0',
      accent: '#34D399',
      accentGlow: 'rgba(52, 211, 153, 0.2)',
    },
    spacing: {
      unitPx: 4,
      sectionY: '4.5rem',
      containerMax: '1240px',
      cardPadding: '1.5rem',
      gridGap: '1.25rem',
      radiusCard: '1.25rem',
      radiusPill: '9999px',
    },
    motion: {
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      springStiffness: 220,
      springDamping: 24,
      durationFastMs: 200,
      durationBaseMs: 420,
      staggerMs: 70,
      gpuOnlyProps: ['transform', 'opacity'],
    },
  },
  'bento-telemetry': {
    id: 'bento-telemetry',
    name: 'Bento Telemetry',
    description: 'Dashboards / API / Developers — grillas modulares y respuesta instantánea.',
    colors: {
      bgCanvas: '#0B0F19',
      bgSurface: '#111827',
      bgElevated: '#1A2338',
      borderSubtle: '#26324B',
      borderActive: 'rgba(56, 189, 248, 0.5)',
      textPrimary: '#F8FAFC',
      textMuted: '#94A3B8',
      accent: '#38BDF8',
      accentGlow: 'rgba(56, 189, 248, 0.18)',
    },
    spacing: {
      unitPx: 4,
      sectionY: '3.5rem',
      containerMax: '1360px',
      cardPadding: '1.25rem',
      gridGap: '1rem',
      radiusCard: '0.875rem',
      radiusPill: '9999px',
    },
    motion: {
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      springStiffness: 340,
      springDamping: 28,
      durationFastMs: 140,
      durationBaseMs: 260,
      staggerMs: 50,
      gpuOnlyProps: ['transform', 'opacity'],
    },
  },
  'editorial-kinetic': {
    id: 'editorial-kinetic',
    name: 'Editorial Kinetic',
    description: 'Storytelling / Campañas — tipografía cinética, pinning y focus pull.',
    colors: {
      bgCanvas: '#0A0A0C',
      bgSurface: '#141418',
      bgElevated: '#1E1E24',
      borderSubtle: '#2A2A32',
      borderActive: 'rgba(244, 114, 182, 0.45)',
      textPrimary: '#FAFAFA',
      textMuted: '#A1A1AA',
      accent: '#F472B6',
      accentGlow: 'rgba(244, 114, 182, 0.18)',
    },
    spacing: {
      unitPx: 8,
      sectionY: '6rem',
      containerMax: '1180px',
      cardPadding: '2rem',
      gridGap: '1.5rem',
      radiusCard: '1.5rem',
      radiusPill: '9999px',
    },
    motion: {
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      springStiffness: 190,
      springDamping: 22,
      durationFastMs: 220,
      durationBaseMs: 480,
      staggerMs: 80,
      gpuOnlyProps: ['transform', 'opacity'],
    },
  },
};

/**
 * Convierte un preset en CSS Custom Properties listas para aplicar en `:root` o un contenedor.
 */
export function presetToCssVars(preset: CraftPreset): Record<string, string> {
  return {
    '--bb-bg-canvas': preset.colors.bgCanvas,
    '--bb-bg-surface': preset.colors.bgSurface,
    '--bb-bg-elevated': preset.colors.bgElevated,
    '--bb-border-subtle': preset.colors.borderSubtle,
    '--bb-border-active': preset.colors.borderActive,
    '--bb-text-primary': preset.colors.textPrimary,
    '--bb-text-muted': preset.colors.textMuted,
    '--bb-accent': preset.colors.accent,
    '--bb-accent-glow': preset.colors.accentGlow,
    '--bb-section-y': preset.spacing.sectionY,
    '--bb-container-max': preset.spacing.containerMax,
    '--bb-card-padding': preset.spacing.cardPadding,
    '--bb-grid-gap': preset.spacing.gridGap,
    '--bb-radius-card': preset.spacing.radiusCard,
    '--bb-radius-pill': preset.spacing.radiusPill,
    '--bb-ease': preset.motion.easing,
    '--bb-duration-fast': `${preset.motion.durationFastMs}ms`,
    '--bb-duration-base': `${preset.motion.durationBaseMs}ms`,
    '--bb-stagger': `${preset.motion.staggerMs}ms`,
  };
}

/**
 * Aplica los tokens de un preset al elemento objetivo (por defecto `document.documentElement`).
 */
export function applyCraftTheme(presetId: CraftPresetId, target?: HTMLElement | null): CraftPreset {
  const preset = CRAFT_PRESETS[presetId];
  if (typeof document !== 'undefined') {
    const el = target ?? document.documentElement;
    el.setAttribute('data-byebut-theme', preset.id);
    const vars = presetToCssVars(preset);
    for (const [key, value] of Object.entries(vars)) {
      el.style.setProperty(key, value);
    }
    try {
      if (!target) {
        window.localStorage.setItem('byebut-craft-preset', preset.id);
      }
    } catch {
      // localStorage no disponible
    }
  }
  return preset;
}
