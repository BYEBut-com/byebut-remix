/**
 * Studio 3D Public API — /api/v1/studio-3d/*
 *
 * API autenticada (JWT) para generación programática de modelos 3D.
 * Reutiliza el pipeline byebut-sculpt de model3d-generation (montado en
 * loader.ts bajo el mismo path) y agrega endpoints específicos del editor:
 *
 * - POST /api/v1/studio-3d/parse-prompt  → NL → spec byebut-sculpt (dry-run)
 * - GET  /api/v1/studio-3d/templates     → catálogo de templates paramétricos
 * - GET  /api/v1/studio-3d/textures      → catálogo de presets de material PBR
 *
 * Del router reutilizado (model3d-generation):
 * - POST /generate, GET /models/:modelId, POST /render, GET /status,
 *   GET /setup, POST /image-to-3d
 *
 * Auth: extractJWT + authenticateUser en el mount (loader.ts).
 * Rate limit: generalRateLimiter global de /api (100 req/min por IP).
 */

import { Router, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { compileSculptSpec } from '../services/sculptPromptCompiler.js';
import {
  FormatOptionsSchema,
  SUPPORTED_EXPORT_FORMATS,
  UNSUPPORTED_EXPORT_FORMATS,
  resolveExportFileName,
} from './model3d-generation.js';
import { promises as fs } from 'fs';
import * as path from 'path';

const router = Router();

// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/v1/studio-3d/parse-prompt
// Compila un prompt en lenguaje natural a spec byebut-sculpt SIN generar
// el modelo — útil para preview/edición antes de POST /generate.
// ═══════════════════════════════════════════════════════════════════════════════

const ParsePromptSchema = z.object({
  prompt: z.string().min(1).max(2000),
});

router.post(
  '/parse-prompt',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const parsed = ParsePromptSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'prompt es requerido (string, 1-2000 chars)',
        details: parsed.error.issues,
      });
    }
    const { prompt } = parsed.data;

    const compiled = compileSculptSpec(prompt);
    if (!compiled) {
      return res.status(422).json({
        success: false,
        error: 'no pude interpretar el prompt',
        error_code: 'PROMPT_NOT_UNDERSTOOD',
        hint: 'Describí un objeto concreto (ej: "una mesa de madera", "un gato", "un anillo de oro").',
      });
    }

    res.json({
      success: true,
      spec: compiled.spec,
      shape: compiled.shape,
      sizeMm: compiled.sizeMm,
      unit: 'mm',
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/v1/studio-3d/templates
// Catálogo de templates paramétricos. Cada template tiene un spec con
// placeholders {{param}} que se sustituyen y se envían a POST /generate.
// Sintaxis Pipe verificada contra byebut-sculpt eval --strict.
// ═══════════════════════════════════════════════════════════════════════════════

interface TemplateParam {
  name: string;
  type: 'number' | 'string';
  default: number | string;
  min?: number;
  max?: number;
  unit?: string;
}

interface Studio3DTemplate {
  id: string;
  name: string;
  category: 'primitive' | 'arquitectura' | 'mecanico' | 'texto';
  description: string;
  params: TemplateParam[];
  spec: string; // template con {{param}}
}

const TEMPLATES: Studio3DTemplate[] = [
  {
    id: 'box',
    name: 'Caja',
    category: 'primitive',
    description: 'Caja rectangular paramétrica',
    params: [
      { name: 'sx', type: 'number', default: 50, min: 1, max: 10000, unit: 'mm' },
      { name: 'sy', type: 'number', default: 50, min: 1, max: 10000, unit: 'mm' },
      { name: 'sz', type: 'number', default: 50, min: 1, max: 10000, unit: 'mm' },
    ],
    spec: 'units("mm")\nbox({{sx}},{{sy}},{{sz}})',
  },
  {
    id: 'cylinder',
    name: 'Cilindro',
    category: 'primitive',
    description: 'Cilindro macizo',
    params: [
      { name: 'r', type: 'number', default: 20, min: 0.1, max: 5000, unit: 'mm' },
      { name: 'h', type: 'number', default: 40, min: 0.1, max: 10000, unit: 'mm' },
    ],
    spec: 'units("mm")\ncylinder({{r}},{{h}})',
  },
  {
    id: 'sphere',
    name: 'Esfera',
    category: 'primitive',
    description: 'Esfera segmentada',
    params: [{ name: 'r', type: 'number', default: 25, min: 0.1, max: 5000, unit: 'mm' }],
    spec: 'units("mm")\nsphere({{r}})',
  },
  {
    id: 'cone',
    name: 'Cono / Pirámide',
    category: 'primitive',
    description: 'Cono con radio inferior y superior',
    params: [
      { name: 'r0', type: 'number', default: 20, min: 0.1, max: 5000, unit: 'mm' },
      { name: 'r1', type: 'number', default: 0, min: 0, max: 5000, unit: 'mm' },
      { name: 'h', type: 'number', default: 40, min: 0.1, max: 10000, unit: 'mm' },
    ],
    spec: 'units("mm")\ncone({{r0}},{{r1}},{{h}})',
  },
  {
    id: 'torus',
    name: 'Torus',
    category: 'primitive',
    description: 'Anillo toroidal (arandelas, argollas)',
    params: [
      { name: 'major', type: 'number', default: 30, min: 0.1, max: 5000, unit: 'mm' },
      { name: 'minor', type: 'number', default: 8, min: 0.1, max: 5000, unit: 'mm' },
    ],
    spec: 'units("mm")\ntorus(major={{major}},minor={{minor}})',
  },
  {
    id: 'gear',
    name: 'Engranaje',
    category: 'mecanico',
    description: 'Engranaje recto paramétrico',
    params: [
      { name: 'teeth', type: 'number', default: 20, min: 3, max: 200 },
      { name: 'module', type: 'number', default: 1, min: 0.1, max: 100, unit: 'mm' },
      { name: 'height', type: 'number', default: 10, min: 0.1, max: 1000, unit: 'mm' },
    ],
    spec: 'units("mm")\ngear(teeth={{teeth}},module={{module}},height={{height}})',
  },
  {
    id: 'arch',
    name: 'Arco / Puerta',
    category: 'arquitectura',
    description: 'Arco arquitectónico',
    params: [
      { name: 'w', type: 'number', default: 100, min: 1, max: 100000, unit: 'mm' },
      { name: 'h', type: 'number', default: 200, min: 1, max: 100000, unit: 'mm' },
      { name: 'depth', type: 'number', default: 20, min: 0.1, max: 10000, unit: 'mm' },
      { name: 'thick', type: 'number', default: 10, min: 0.1, max: 1000, unit: 'mm' },
    ],
    spec: 'units("mm")\narch({{w}},{{h}},{{depth}},{{thick}})',
  },
  {
    id: 'wall',
    name: 'Muro',
    category: 'arquitectura',
    description: 'Muro panel paramétrico',
    params: [
      { name: 'w', type: 'number', default: 200, min: 1, max: 100000, unit: 'mm' },
      { name: 'h', type: 'number', default: 250, min: 1, max: 100000, unit: 'mm' },
      { name: 't', type: 'number', default: 15, min: 0.1, max: 10000, unit: 'mm' },
    ],
    spec: 'units("mm")\nwall({{w}},{{h}},{{t}})',
  },
  {
    id: 'column',
    name: 'Columna',
    category: 'arquitectura',
    description: 'Columna clásica',
    params: [
      { name: 'r', type: 'number', default: 15, min: 0.1, max: 5000, unit: 'mm' },
      { name: 'h', type: 'number', default: 250, min: 0.1, max: 100000, unit: 'mm' },
    ],
    spec: 'units("mm")\ncolumn({{r}},{{h}})',
  },
  {
    id: 'text3d',
    name: 'Texto 3D',
    category: 'texto',
    description: 'Texto extruido para carteles y grabados',
    params: [
      { name: 'text', type: 'string', default: 'BYEBUT' },
      { name: 'height', type: 'number', default: 30, min: 1, max: 1000, unit: 'mm' },
      { name: 'depth', type: 'number', default: 5, min: 0.1, max: 500, unit: 'mm' },
    ],
    spec: 'units("mm")\ntext3d("{{text}}",height={{height}},depth={{depth}})',
  },
];

router.get(
  '/templates',
  requireAuth,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      count: TEMPLATES.length,
      templates: TEMPLATES,
      usage:
        'Sustituí los placeholders {{param}} por valores numéricos y enviá el spec resultante a POST /api/v1/studio-3d/generate.',
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/v1/studio-3d/textures
// Catálogo de presets de material PBR. Espejo del catálogo del editor
// (landing-next/src/components/studio3d/SidebarTextures.tsx) — si se
// actualiza uno, actualizar el otro.
// ═══════════════════════════════════════════════════════════════════════════════

interface TexturePreset {
  id: string;
  category: string;
  name: string;
  preview: string;
  material: {
    color: string;
    metallic: number;
    roughness: number;
    opacity?: number;
  };
}

const TEXTURE_PRESETS: TexturePreset[] = [
  // Madera
  {
    id: 'wood-oak',
    category: 'Madera',
    name: 'Roble',
    preview: '#8B6914',
    material: { color: '#8B6914', metallic: 0, roughness: 0.5 },
  },
  {
    id: 'wood-pine',
    category: 'Madera',
    name: 'Pino',
    preview: '#D2B48C',
    material: { color: '#D2B48C', metallic: 0, roughness: 0.6 },
  },
  {
    id: 'wood-walnut',
    category: 'Madera',
    name: 'Nogal',
    preview: '#3E2723',
    material: { color: '#3E2723', metallic: 0, roughness: 0.5 },
  },
  // Metal
  {
    id: 'metal-steel',
    category: 'Metal',
    name: 'Acero',
    preview: '#B0B0B0',
    material: { color: '#B0B0B0', metallic: 0.9, roughness: 0.3 },
  },
  {
    id: 'metal-aluminum',
    category: 'Metal',
    name: 'Aluminio',
    preview: '#D3D3D3',
    material: { color: '#D3D3D3', metallic: 0.85, roughness: 0.4 },
  },
  {
    id: 'metal-chrome',
    category: 'Metal',
    name: 'Cromo',
    preview: '#E8E8E8',
    material: { color: '#E8E8E8', metallic: 0.95, roughness: 0.1 },
  },
  {
    id: 'metal-gold',
    category: 'Metal',
    name: 'Oro',
    preview: '#D4AF37',
    material: { color: '#D4AF37', metallic: 0.9, roughness: 0.25 },
  },
  // Piedra
  {
    id: 'stone-marble',
    category: 'Piedra',
    name: 'Mármol',
    preview: '#F5F5DC',
    material: { color: '#F5F5DC', metallic: 0, roughness: 0.3 },
  },
  {
    id: 'stone-granite',
    category: 'Piedra',
    name: 'Granito',
    preview: '#6B6B6B',
    material: { color: '#6B6B6B', metallic: 0, roughness: 0.7 },
  },
  {
    id: 'stone-slate',
    category: 'Piedra',
    name: 'Pizarra',
    preview: '#3B4A47',
    material: { color: '#3B4A47', metallic: 0, roughness: 0.8 },
  },
  // Sintético
  {
    id: 'synth-plastic',
    category: 'Sintético',
    name: 'Plástico',
    preview: '#FF6B9D',
    material: { color: '#FF6B9D', metallic: 0.1, roughness: 0.5 },
  },
  {
    id: 'synth-rubber',
    category: 'Sintético',
    name: 'Goma',
    preview: '#1A1A1A',
    material: { color: '#1A1A1A', metallic: 0, roughness: 0.9 },
  },
  {
    id: 'synth-carbon',
    category: 'Sintético',
    name: 'Carbono',
    preview: '#1C1C1C',
    material: { color: '#1C1C1C', metallic: 0.3, roughness: 0.6 },
  },
];

router.get(
  '/textures',
  requireAuth,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const categories = Array.from(new Set(TEXTURE_PRESETS.map((p) => p.category)));
    res.json({
      success: true,
      count: TEXTURE_PRESETS.length,
      categories,
      presets: TEXTURE_PRESETS,
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/v1/studio-3d/export
// Contrato de exportación desde ExportModal (#S3D-004).
// Valida format + format_options, devuelve 501 honesto para DXF (aún no
// soportado), 422 para opciones inválidas, y sirve el archivo con
// Content-Disposition cuando el modelId existe en disco.
// ═══════════════════════════════════════════════════════════════════════════════

const MODELS_DIR = path.join(process.cwd(), '.local-runtime', 'generated-models');

const ExportRequestSchema = z.object({
  format: z.enum(['glb', 'stl', 'obj', 'step', 'dxf']),
  modelId: z
    .string()
    .regex(/^([a-f0-9]{12}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/)
    .optional(),
  spec: z.string().min(1).max(50000).optional(),
  fileName: z.string().min(1).max(128).optional(),
  format_options: FormatOptionsSchema.optional(),
});

router.post(
  '/export',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const parsed = ExportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const hasFormatOptionsError = parsed.error.issues.some((i) => i.path[0] === 'format_options');
      return res.status(422).json({
        success: false,
        error: hasFormatOptionsError
          ? 'format_options inválidas'
          : 'Parámetros de exportación inválidos',
        error_code: hasFormatOptionsError ? 'INVALID_FORMAT_OPTIONS' : 'VALIDATION_ERROR',
        details: parsed.error.issues,
      });
    }

    const { format, modelId, spec, fileName, format_options } = parsed.data;

    if ((UNSUPPORTED_EXPORT_FORMATS as readonly string[]).includes(format)) {
      return res.status(501).json({
        success: false,
        error: `Formato '${format}' aún no está soportado por el motor byebut-sculpt.`,
        error_code: 'FORMAT_NOT_SUPPORTED',
        supportedFormats: SUPPORTED_EXPORT_FORMATS,
        unsupportedFormats: UNSUPPORTED_EXPORT_FORMATS,
      });
    }

    const resolvedName = resolveExportFileName(
      fileName || format_options?.fileName || '{name}_{date}',
      modelId || 'model',
      format
    );

    if (!modelId && !spec) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere modelId o spec para exportar',
        error_code: 'MISSING_SOURCE',
      });
    }

    if (!modelId && spec) {
      return res.status(422).json({
        success: false,
        error:
          'Para exportar desde un spec nuevo usá POST /api/v1/studio-3d/generate con format_options.',
        error_code: 'SPEC_EXPORT_NOT_AVAILABLE',
      });
    }

    const filePath = path.join(MODELS_DIR, `${modelId}.${format}`);
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(MODELS_DIR))) {
      return res.status(403).json({ success: false, error: 'forbidden' });
    }

    try {
      await fs.access(filePath);
    } catch {
      return res.status(404).json({
        success: false,
        error: `Modelo '${modelId}.${format}' no encontrado`,
        error_code: 'MODEL_NOT_FOUND',
        supportedFormats: SUPPORTED_EXPORT_FORMATS,
      });
    }

    const contentTypes: Record<string, string> = {
      glb: 'model/gltf-binary',
      stl: 'model/stl',
      step: 'application/step',
      obj: 'model/obj',
    };

    const buffer = await fs.readFile(filePath);
    res.setHeader('Content-Type', contentTypes[format] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${resolvedName}"`);
    res.setHeader('X-Export-Format-Options', JSON.stringify(format_options ?? {}));
    return res.send(buffer);
  })
);

export default router;
