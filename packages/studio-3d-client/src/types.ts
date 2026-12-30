/**
 * Types + schemas Zod del SDK @byebut/studio-3d-client.
 *
 * Los schemas validan las respuestas del servidor en runtime — si la API
 * cambia un contrato, el cliente falla explícito en vez de devolver basura.
 */

import { z } from 'zod';

// ─── Errores ────────────────────────────────────────────────────────────────

/** Error de API con status HTTP y código de error del servidor. */
export class Studio3DError extends Error {
  /** Status HTTP de la respuesta (0 si fue error de red/timeout) */
  readonly status: number;
  /** Código de error del servidor (ej: PROMPT_NOT_UNDERSTOOD) */
  readonly code?: string;
  /** Detalles adicionales del servidor */
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'Studio3DError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// ─── Schemas compartidos ────────────────────────────────────────────────────

export const ErrorSchema = z
  .object({
    error: z.string().optional(),
    error_code: z.string().optional(),
    message: z.string().optional(),
    code: z.string().optional(),
    hint: z.string().optional(),
    details: z.unknown().optional(),
  })
  .passthrough();

export type ApiErrorBody = z.infer<typeof ErrorSchema>;

// ─── parse-prompt ───────────────────────────────────────────────────────────

export const ParsePromptResponseSchema = z.object({
  success: z.boolean(),
  spec: z.string(),
  shape: z.string(),
  sizeMm: z.number().nullable(),
  unit: z.literal('mm'),
});
export type ParsePromptResult = z.infer<typeof ParsePromptResponseSchema>;

// ─── templates ──────────────────────────────────────────────────────────────

export const TemplateParamSchema = z.object({
  name: z.string(),
  type: z.enum(['number', 'string']),
  default: z.union([z.number(), z.string()]),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().optional(),
});
export type TemplateParam = z.infer<typeof TemplateParamSchema>;

export const Studio3DTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['primitive', 'arquitectura', 'mecanico', 'texto']),
  description: z.string(),
  params: z.array(TemplateParamSchema),
  spec: z.string(),
});
export type Studio3DTemplate = z.infer<typeof Studio3DTemplateSchema>;

export const TemplatesResponseSchema = z.object({
  success: z.boolean(),
  count: z.number(),
  templates: z.array(Studio3DTemplateSchema),
  usage: z.string().optional(),
});
export type TemplatesResult = z.infer<typeof TemplatesResponseSchema>;

// ─── textures ───────────────────────────────────────────────────────────────

export const TextureMaterialSchema = z.object({
  color: z.string(),
  metallic: z.number().min(0).max(1),
  roughness: z.number().min(0).max(1),
  opacity: z.number().min(0).max(1).optional(),
});
export type TextureMaterial = z.infer<typeof TextureMaterialSchema>;

export const TexturePresetSchema = z.object({
  id: z.string(),
  category: z.string(),
  name: z.string(),
  preview: z.string(),
  material: TextureMaterialSchema,
});
export type TexturePreset = z.infer<typeof TexturePresetSchema>;

export const TexturesResponseSchema = z.object({
  success: z.boolean(),
  count: z.number(),
  categories: z.array(z.string()),
  presets: z.array(TexturePresetSchema),
});
export type TexturesResult = z.infer<typeof TexturesResponseSchema>;

// ─── generate / render / image-to-3d ────────────────────────────────────────

export const ModelUnitSchema = z.enum(['mm', 'cm', 'm', 'in', 'ft']);
export const ModelFormatSchema = z.enum(['glb', 'stl', 'step', 'obj']);
export const RenderViewSchema = z.enum(['iso', 'front', 'top', 'quad']);

export type ModelUnit = z.infer<typeof ModelUnitSchema>;
export type ModelFormat = z.infer<typeof ModelFormatSchema>;
export type RenderView = z.infer<typeof RenderViewSchema>;

export const GenerateRequestSchema = z
  .object({
    spec: z.string().min(1).max(50000).optional(),
    prompt: z.string().min(1).max(2000).optional(),
    unit: ModelUnitSchema.default('mm'),
    format: ModelFormatSchema.default('glb'),
    render: z.boolean().default(false),
    renderView: RenderViewSchema.default('iso'),
  })
  .refine((v) => Boolean(v.spec || v.prompt), {
    message: 'spec o prompt es requerido',
  });
export type GenerateRequest = z.input<typeof GenerateRequestSchema>;
export type GenerateRequestParsed = z.output<typeof GenerateRequestSchema>;

export const GenerateResponseSchema = z.object({
  success: z.boolean(),
  modelId: z.string(),
  format: ModelFormatSchema,
  unit: ModelUnitSchema,
  renderTime: z.number(),
  glbUrl: z.string(),
  pngPreviewUrl: z.string().nullable(),
  spec: z.string().optional(),
  resolvedShape: z.string().optional(),
  bytes: z.number().optional(),
  verification: z
    .object({
      algorithm: z.string().optional(),
      assetHash: z.string().optional(),
      specHash: z.string().optional(),
      verifyUrl: z.string().optional(),
      l1Anchored: z.boolean().optional(),
      l1Status: z.string().optional(),
    })
    .passthrough()
    .optional(),
});
export type GenerateResult = z.infer<typeof GenerateResponseSchema>;

export const RenderRequestSchema = z.object({
  spec: z.string().min(1).max(50000),
  unit: ModelUnitSchema.default('mm'),
  view: RenderViewSchema.default('iso'),
});
export type RenderRequest = z.input<typeof RenderRequestSchema>;

export const EngineStatusSchema = z.object({
  available: z.boolean(),
  engine: z.string().optional(),
  setupGuide: z.string().optional(),
  supportedFormats: z.array(z.string()).optional(),
  supportedUnits: z.array(z.string()).optional(),
});
export type EngineStatus = z.infer<typeof EngineStatusSchema>;

export const ImageTo3dRequestSchema = z.object({
  imageBase64: z.string().min(1),
  format: z.enum(['stl', 'obj']).default('stl'),
  widthMm: z.number().min(10).max(300).default(80),
  maxHeightMm: z.number().min(1).max(50).default(8),
  baseMm: z.number().min(0.5).max(20).default(2),
  res: z.number().int().min(16).max(256).default(96),
  invert: z.boolean().default(false),
});
export type ImageTo3dRequest = z.input<typeof ImageTo3dRequestSchema>;

export const ImageTo3dResponseSchema = z.object({
  success: z.boolean(),
  modelId: z.string(),
  format: z.enum(['stl', 'obj']),
  engine: z.string().optional(),
  glbUrl: z.string().optional(),
  downloadUrl: z.string().optional(),
  pngPreviewUrl: z.string().optional(),
  renderTimeMs: z.number().optional(),
});
export type ImageTo3dResult = z.infer<typeof ImageTo3dResponseSchema>;
