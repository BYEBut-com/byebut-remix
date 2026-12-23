import { Router, type Request, type Response } from 'express';
import { z } from 'zod';

const router = Router();

export const SmartBriefSchema = z.object({
  projectName: z.string().min(1).max(120),
  vertical: z.enum(['fintech', 'esg', 'devtools', 'editorial', 'video-studio', 'enterprise']),
  goal: z.string().min(1).max(500),
  pace: z.enum(['snappy', 'balanced', 'cinematic']).optional().default('balanced'),
});

export type SmartBriefPayload = z.infer<typeof SmartBriefSchema>;

const PRESETS = {
  'sovereign-dark': {
    id: 'sovereign-dark',
    name: 'Sovereign Dark',
    accent: '#10B981',
    bgCanvas: '#090D16',
    staggerMs: 60,
    durationBaseMs: 360,
  },
  'eco-precision': {
    id: 'eco-precision',
    name: 'Eco-Precision',
    accent: '#34D399',
    bgCanvas: '#071310',
    staggerMs: 70,
    durationBaseMs: 420,
  },
  'bento-telemetry': {
    id: 'bento-telemetry',
    name: 'Bento Telemetry',
    accent: '#38BDF8',
    bgCanvas: '#0B0F19',
    staggerMs: 50,
    durationBaseMs: 260,
  },
  'editorial-kinetic': {
    id: 'editorial-kinetic',
    name: 'Editorial Kinetic',
    accent: '#F472B6',
    bgCanvas: '#0A0A0C',
    staggerMs: 80,
    durationBaseMs: 480,
  },
} as const;

const VERTICAL_TO_PRESET: Record<
  z.infer<typeof SmartBriefSchema>['vertical'],
  keyof typeof PRESETS
> = {
  fintech: 'sovereign-dark',
  enterprise: 'sovereign-dark',
  esg: 'eco-precision',
  devtools: 'bento-telemetry',
  editorial: 'editorial-kinetic',
  'video-studio': 'editorial-kinetic',
};

const PACE_MULT = { snappy: 0.75, balanced: 1, cinematic: 1.35 } as const;

router.get('/presets', (_req: Request, res: Response) => {
  res.json({ ok: true, presets: Object.values(PRESETS) });
});

export function compileSmartBriefData(input: SmartBriefPayload) {
  const { projectName, vertical, goal, pace } = input;
  const preset = PRESETS[VERTICAL_TO_PRESET[vertical]];
  const mult = PACE_MULT[pace];
  const staggerMs = Math.round(preset.staggerMs * mult);
  const durationBaseMs = Math.round(preset.durationBaseMs * mult);

  return {
    projectName,
    vertical,
    pace,
    goal,
    preset: { ...preset, staggerMs, durationBaseMs },
    effectivePromptContext: `${projectName} (${vertical}, ritmo ${pace}, estilo ${preset.name}, acento ${preset.accent}). Objetivo: ${goal}`,
    sections: [
      { id: 'hero', kind: 'hero-kinetic', primitive: 'RevealOnScroll', staggerMs },
      { id: 'capabilities', kind: 'bento-grid', primitive: 'SpotlightBentoCard', staggerMs },
      { id: 'telemetry', kind: 'live-telemetry', primitive: 'RevealOnScroll', staggerMs },
      { id: 'cta', kind: 'cta-focus', primitive: 'SpotlightBentoCard', staggerMs },
    ],
  };
}

router.post('/compile', (req: Request, res: Response) => {
  const parsed = SmartBriefSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: 'Brief inválido', details: parsed.error.flatten() });
    return;
  }

  res.json({
    ok: true,
    compiled: compileSmartBriefData(parsed.data),
  });
});

export default router;
