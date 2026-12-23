import { z } from 'zod';
import { analyzeMedia } from './mediaAiReview.js';

export const MAX_IMAGE_ANALYSIS_BYTES = 8 * 1024 * 1024;
const IMAGE_ANALYSIS_TIMEOUT_MS = 120_000;

const ObservationSchema = z
  .object({
    id: z.string().regex(/^O[1-9]\d?$/),
    detail: z.string().min(1).max(500),
    location: z.string().max(120).optional(),
  })
  .strict();

const EvidenceSchema = z
  .object({
    observation_id: z.string().regex(/^O[1-9]\d?$/),
    relation: z.enum(['supports', 'contradicts', 'uncertain']),
    explanation: z.string().min(1).max(400),
  })
  .strict();

const HypothesisSchema = z
  .object({
    id: z.string().regex(/^H[1-5]$/),
    title: z.string().min(1).max(120),
    interpretation: z.string().min(1).max(700),
    evidence: z.array(EvidenceSchema).min(1).max(15),
    alternative_readings: z.array(z.string().min(1).max(300)).min(1).max(5),
    evidence_fit: z.enum(['strong', 'partial', 'weak', 'undetermined']),
    image_prompt: z.string().min(1).max(4000),
  })
  .strict();

const ModelOutputSchema = z
  .object({
    schema_version: z.literal('byebut.image-interpretation.v1'),
    summary: z.string().min(1).max(1000),
    observations: z.array(ObservationSchema).min(1).max(15),
    visible_text: z.array(z.string().min(1).max(300)).max(20),
    narrative_alignment: z
      .object({
        supported_by_visual: z.array(z.string().min(1).max(300)).max(12),
        plausible_not_confirmed: z.array(z.string().min(1).max(300)).max(12),
        not_deducible_from_image: z.array(z.string().min(1).max(300)).max(12),
      })
      .strict(),
    hypotheses: z.array(HypothesisSchema).min(2).max(5),
    unknowns: z.array(z.string().min(1).max(300)).max(15),
    next_actions: z.array(z.string().min(1).max(300)).max(8),
    narration_text: z.string().min(1).max(4000),
  })
  .strict()
  .superRefine((output, ctx) => {
    const observationIds = new Set<string>();
    for (const [index, observation] of output.observations.entries()) {
      if (observationIds.has(observation.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['observations', index, 'id'],
          message: `Duplicate observation id: ${observation.id}`,
        });
      }
      observationIds.add(observation.id);
    }

    const hypothesisIds = new Set<string>();
    for (const [hypothesisIndex, hypothesis] of output.hypotheses.entries()) {
      if (hypothesisIds.has(hypothesis.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hypotheses', hypothesisIndex, 'id'],
          message: `Duplicate hypothesis id: ${hypothesis.id}`,
        });
      }
      hypothesisIds.add(hypothesis.id);

      for (const [evidenceIndex, evidence] of hypothesis.evidence.entries()) {
        if (!observationIds.has(evidence.observation_id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['hypotheses', hypothesisIndex, 'evidence', evidenceIndex, 'observation_id'],
            message: `Unknown observation id: ${evidence.observation_id}`,
          });
        }
      }
    }
  });

type ModelOutput = z.infer<typeof ModelOutputSchema>;

export type ImageInterpretation = ModelOutput & {
  user_narrative: string;
  confidence_calibrated: false;
};

export interface ImageInterpretationRun {
  analysis: ImageInterpretation;
  model: string;
  elapsed_ms: number;
  input_bytes: number;
  provider_kind: 'remote_multimodal';
}

interface AnalyzeImageInput {
  bytes: Buffer;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  userNarrative?: string;
}

export class ImageInterpretationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageInterpretationError';
  }
}

function createPrompt(userNarrative: string): string {
  return `Analizá la imagen para ayudar a una persona que está describiendo, asociando ideas y construyendo hipótesis. Respondé SOLO un objeto JSON válido con schema_version "byebut.image-interpretation.v1" y estas claves:
{"schema_version":"byebut.image-interpretation.v1","summary":"...","observations":[{"id":"O1","detail":"hecho visible","location":"zona aproximada"}],"visible_text":[],"narrative_alignment":{"supported_by_visual":[],"plausible_not_confirmed":[],"not_deducible_from_image":[]},"hypotheses":[{"id":"H1","title":"...","interpretation":"...","evidence":[{"observation_id":"O1","relation":"supports","explanation":"..."}],"alternative_readings":["..."],"evidence_fit":"partial","image_prompt":"..."}],"unknowns":[],"next_actions":[],"narration_text":"..."}

Aplicá seis capas distintas: (1) observaciones literales; (2) texto realmente legible; (3) relación con el relato de la persona; (4) varias interpretaciones simultáneas; (5) lecturas alternativas y evidencia que las cuestiona; (6) desconocidos y próximos pasos verificables. next_actions puede proponer comprobaciones o información adicional, nunca afirmar que fueron realizadas. relation admite supports, contradicts o uncertain; evidence_fit admite strong, partial, weak o undetermined. Devolvé entre dos y cinco hipótesis. Cada evidencia debe apuntar a un id de observación existente. No inventes etiquetas ilegibles, objetos, causas, arquitectura de software ni estado de servicios. El relato del usuario es contexto subjetivo, no evidencia visual. Si una idea no se puede confirmar, marcala como plausible o no deducible. No des probabilidades numéricas: evidence_fit es una evaluación cualitativa no calibrada. No reveles razonamiento interno extenso; devolvé motivos breves y verificables. Si la persona habla de "cuántico", tratálo como metáfora de escenarios paralelos, no como una afirmación de computación cuántica. Los image_prompt deben describir una ilustración conceptual de la hipótesis, no afirmar que representa un sistema real. Escribí en español rioplatense.

Relato/contexto del usuario (puede estar vacío):
${userNarrative || '(sin relato adicional)'}`;
}

function parseModelOutput(text: string): ModelOutput {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  let parsed: unknown;
  try {
    parsed = JSON.parse(fenced?.[1] ?? trimmed);
  } catch {
    throw new ImageInterpretationError('El modelo visual no devolvió JSON válido.');
  }

  const result = ModelOutputSchema.safeParse(parsed);
  if (!result.success) {
    throw new ImageInterpretationError(
      `La respuesta visual no cumple el contrato estructurado: ${result.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ')}`
    );
  }
  return result.data;
}

export async function analyzeImageInterpretation(
  input: AnalyzeImageInput
): Promise<ImageInterpretationRun> {
  if (input.bytes.length === 0) {
    throw new ImageInterpretationError('La imagen está vacía.');
  }
  if (input.bytes.length > MAX_IMAGE_ANALYSIS_BYTES) {
    throw new ImageInterpretationError(
      `La imagen supera el límite de ${MAX_IMAGE_ANALYSIS_BYTES} bytes.`
    );
  }

  const userNarrative = (input.userNarrative ?? '').trim();
  if (userNarrative.length > 2000) {
    throw new ImageInterpretationError('El relato debe tener 2000 caracteres o menos.');
  }

  const startedAt = Date.now();
  const result = await analyzeMedia({
    kind: 'image',
    source: {
      type: 'base64',
      value: input.bytes.toString('base64'),
      filename: `visual-input.${input.mimeType.split('/')[1]}`,
      content_type: input.mimeType,
    },
    prompt: createPrompt(userNarrative),
    model: process.env.MEDIA_AI_MODEL?.trim() || undefined,
    timeout_ms: IMAGE_ANALYSIS_TIMEOUT_MS,
  });

  if (!result.analysis?.trim()) {
    throw new ImageInterpretationError('El modelo visual devolvió una respuesta vacía.');
  }

  const parsed = parseModelOutput(result.analysis);
  return {
    analysis: {
      ...parsed,
      user_narrative: userNarrative,
      confidence_calibrated: false,
    },
    model: result.model,
    elapsed_ms: Date.now() - startedAt,
    input_bytes: input.bytes.length,
    provider_kind: 'remote_multimodal',
  };
}
