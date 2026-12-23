import {
  CRAFT_PRESETS,
  type CraftPreset,
  type CraftPresetId,
  presetToCssVars,
} from './tokens-engine';

export type BriefVertical =
  'fintech' | 'esg' | 'devtools' | 'editorial' | 'video-studio' | 'enterprise';

export type BriefPace = 'snappy' | 'balanced' | 'cinematic';

export interface SmartBriefInput {
  projectName: string;
  vertical: BriefVertical;
  goal: string;
  pace?: BriefPace;
  /** Texto libre opcional para refinar el matching de estilo */
  keywords?: string[];
}

export interface BriefSectionSpec {
  id: string;
  kind: 'hero-kinetic' | 'bento-grid' | 'scrollytelling' | 'live-telemetry' | 'cta-focus';
  primitive: 'RevealOnScroll' | 'SpotlightBentoCard';
  staggerMs: number;
  notes: string;
}

export interface BriefGuardrails {
  wcagContrastMin: 'AA' | 'AAA';
  requireVerifiedClaims: boolean;
  strictReducedMotion: boolean;
  gpuOnly: true;
  notes: string;
}

export interface CompiledSmartBrief {
  projectName: string;
  preset: CraftPreset;
  cssVars: Record<string, string>;
  sections: BriefSectionSpec[];
  guardrails: BriefGuardrails;
  calibratedFromMetrics: boolean;
  summary: string;
}

const VERTICAL_TO_PRESET: Record<BriefVertical, CraftPresetId> = {
  fintech: 'sovereign-dark',
  enterprise: 'sovereign-dark',
  esg: 'eco-precision',
  devtools: 'bento-telemetry',
  editorial: 'editorial-kinetic',
  'video-studio': 'editorial-kinetic',
};

const PACE_MULTIPLIER: Record<BriefPace, number> = {
  snappy: 0.75,
  balanced: 1,
  cinematic: 1.35,
};

const VERTICAL_GUARDRAILS: Record<BriefVertical, BriefGuardrails> = {
  fintech: {
    wcagContrastMin: 'AAA',
    requireVerifiedClaims: true,
    strictReducedMotion: true,
    gpuOnly: true,
    notes: 'Contraste AAA, cero claims sin fuente y movimiento contenido.',
  },
  enterprise: {
    wcagContrastMin: 'AA',
    requireVerifiedClaims: true,
    strictReducedMotion: true,
    gpuOnly: true,
    notes: 'Contraste AA+, copy verificable y transiciones sobrias.',
  },
  esg: {
    wcagContrastMin: 'AA',
    requireVerifiedClaims: true,
    strictReducedMotion: true,
    gpuOnly: true,
    notes: 'Telemetría trazable y badges verificables sin layout shift.',
  },
  devtools: {
    wcagContrastMin: 'AA',
    requireVerifiedClaims: false,
    strictReducedMotion: true,
    gpuOnly: true,
    notes: 'Respuesta instantánea y grillas Bento de alta densidad.',
  },
  editorial: {
    wcagContrastMin: 'AA',
    requireVerifiedClaims: false,
    strictReducedMotion: true,
    gpuOnly: true,
    notes: 'Tipografía cinética con fallback estático obligatorio.',
  },
  'video-studio': {
    wcagContrastMin: 'AA',
    requireVerifiedClaims: false,
    strictReducedMotion: true,
    gpuOnly: true,
    notes: 'Prioridad a fluidez 60fps y render soberano BSRE.',
  },
};

/**
 * Auto-calibra el ritmo si las métricas reales de observabilidad superan umbrales Web Vitals.
 */
export function calibratePaceFromMetrics(
  requestedPace: BriefPace,
  metrics?: { lcpMs?: number | null; inpMs?: number | null }
): { pace: BriefPace; calibrated: boolean } {
  if (!metrics) return { pace: requestedPace, calibrated: false };
  const slowLcp = typeof metrics.lcpMs === 'number' && metrics.lcpMs > 2500;
  const slowInp = typeof metrics.inpMs === 'number' && metrics.inpMs > 200;
  if (!slowLcp && !slowInp) return { pace: requestedPace, calibrated: false };

  if (requestedPace === 'cinematic') return { pace: 'balanced', calibrated: true };
  if (requestedPace === 'balanced') return { pace: 'snappy', calibrated: true };
  return { pace: 'snappy', calibrated: false };
}

/**
 * Compila un Smart Brief en tokens de diseño, CSS variables, guardrails y estructura de secciones
 * lista para renderizar o inyectar en Studio / landing-next.
 */
export function compileSmartBrief(
  input: SmartBriefInput,
  liveMetrics?: { lcpMs?: number | null; inpMs?: number | null }
): CompiledSmartBrief {
  const requestedPace: BriefPace = input.pace ?? 'balanced';
  const { pace, calibrated } = calibratePaceFromMetrics(requestedPace, liveMetrics);
  const basePresetId = VERTICAL_TO_PRESET[input.vertical];
  const basePreset = CRAFT_PRESETS[basePresetId];
  const mult = PACE_MULTIPLIER[pace];

  const tunedPreset: CraftPreset = {
    ...basePreset,
    motion: {
      ...basePreset.motion,
      durationFastMs: Math.round(basePreset.motion.durationFastMs * mult),
      durationBaseMs: Math.round(basePreset.motion.durationBaseMs * mult),
      staggerMs: Math.round(basePreset.motion.staggerMs * mult),
    },
  };

  const stagger = tunedPreset.motion.staggerMs;

  const sections: BriefSectionSpec[] = [
    {
      id: 'hero',
      kind: 'hero-kinetic',
      primitive: 'RevealOnScroll',
      staggerMs: stagger,
      notes: `Entrada GPU-only (${tunedPreset.motion.durationBaseMs}ms) con curva ${tunedPreset.motion.easing}.`,
    },
    {
      id: 'capabilities',
      kind: 'bento-grid',
      primitive: 'SpotlightBentoCard',
      staggerMs: stagger,
      notes: `Grilla modular con gap ${tunedPreset.spacing.gridGap} y borde reactivo al puntero.`,
    },
    {
      id: 'telemetry',
      kind: 'live-telemetry',
      primitive: 'RevealOnScroll',
      staggerMs: stagger,
      notes: 'Contadores e indicadores verificables sin layout shift (CLS = 0).',
    },
    {
      id: 'cta',
      kind: 'cta-focus',
      primitive: 'SpotlightBentoCard',
      staggerMs: stagger,
      notes: `Cierre con acento ${tunedPreset.colors.accent} y foco accesible.`,
    },
  ];

  return {
    projectName: input.projectName,
    preset: tunedPreset,
    cssVars: presetToCssVars(tunedPreset),
    sections,
    guardrails: VERTICAL_GUARDRAILS[input.vertical],
    calibratedFromMetrics: calibrated,
    summary: `${input.projectName} → ${tunedPreset.name} (${pace}${calibrated ? ', auto-calibrado' : ''}) · ${sections.length} secciones GPU-only`,
  };
}
