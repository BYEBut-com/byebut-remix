/**
 * 3D Model Generation Route
 *
 * POST /api/v1/assets/generate — Generar modelos 3D mediante byebut-sculpt
 * GET  /api/v1/assets/models/:modelId — Obtener modelo GLB/STL/STEP
 * POST /api/v1/assets/render — Renderizar preview PNG
 */

import * as express from 'express';
import axios from 'axios';
import { exec } from 'child_process';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { promisify } from 'util';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { compileSculptSpec } from '../services/sculptPromptCompiler.js';

export const SUPPORTED_EXPORT_FORMATS = ['glb', 'stl', 'step', 'obj'] as const;
export const UNSUPPORTED_EXPORT_FORMATS = ['dxf'] as const;

export const FormatOptionsSchema = z
  .object({
    resolution: z.enum(['low', 'medium', 'high']).optional(),
    applyTransforms: z.boolean().optional(),
    includeMaterials: z.boolean().optional(),
    bakeAnimation: z.boolean().optional(),
    tolerance: z.number().min(0.001).max(1.0).optional(),
    angleTolerances: z.number().min(0.1).max(15).optional(),
    optimizeGeometry: z.boolean().optional(),
    embedTextures: z.boolean().optional(),
    fileName: z.string().min(1).max(128).optional(),
  })
  .strict();

export type ExportFormatOptions = z.infer<typeof FormatOptionsSchema>;

export function resolveExportFileName(template: string, name: string, format: string): string {
  const date = new Date().toISOString().slice(0, 10);
  const safeName = name.replace(/[^\w.-]+/g, '_') || 'model';
  const base = template
    .replace(/\{name\}/g, safeName)
    .replace(/\{date\}/g, date)
    .replace(/\{format\}/g, format)
    .replace(/[^\w.-]+/g, '_');
  return base.toLowerCase().endsWith(`.${format.toLowerCase()}`) ? base : `${base}.${format}`;
}

const router = express.Router();
const execAsync = promisify(exec);
const rustBridge = new RustSidecarBridge();

// Directorio temporal para modelos generados
const MODELS_DIR = path.join(process.cwd(), '.local-runtime', 'generated-models');

// Garantizar que el directorio existe
(async () => {
  try {
    await fs.mkdir(MODELS_DIR, { recursive: true });
  } catch (err) {
    console.error('Error creating models directory:', err);
  }
})();

const SCULPT_LOCAL_BIN = path.join(
  process.cwd(),
  'rust-media-sidecar',
  'bin',
  process.platform === 'win32' ? 'byebut-sculpt.exe' : 'byebut-sculpt'
);

/**
 * Resolver binario byebut-sculpt (primero local del sidecar, luego PATH)
 */
async function resolveByeButSculptBin(): Promise<string> {
  try {
    await fs.access(SCULPT_LOCAL_BIN);
    return `"${SCULPT_LOCAL_BIN}"`;
  } catch {
    return 'byebut-sculpt';
  }
}

/**
 * Validar que byebut-sculpt esté disponible
 */
async function checkByeButSculptAvailable(): Promise<boolean> {
  try {
    const bin = await resolveByeButSculptBin();
    await execAsync(`${bin} --version`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ejecutar byebut-sculpt para generar modelo
 */
async function generateModel(
  spec: string,
  unit: string = 'mm',
  format: 'glb' | 'stl' | 'step' | 'obj' = 'glb'
): Promise<{ filePath: string; renderTime: number }> {
  const startTime = Date.now();
  const modelId = uuidv4();
  const tempScriptPath = path.join(MODELS_DIR, `${modelId}.vzs`);
  const outputPath = path.join(MODELS_DIR, `${modelId}.${format}`);

  try {
    // Escribir script byebut-sculpt
    await fs.writeFile(tempScriptPath, spec, 'utf8');

    // Ejecutar byebut-sculpt
    const bin = await resolveByeButSculptBin();
    const cmd = `${bin} eval --unit ${unit} --out "${outputPath}" --scene --strict --critique < "${tempScriptPath}"`;
    const { stdout, stderr } = await execAsync(cmd, { timeout: 30000 });

    if (stderr && stderr.includes('error')) {
      throw new Error(`byebut-sculpt error: ${stderr}`);
    }

    const renderTime = Date.now() - startTime;

    // Limpiar script temporal
    await fs.unlink(tempScriptPath).catch(() => {});

    return { filePath: outputPath, renderTime };
  } catch (error) {
    // Limpiar en caso de error
    await fs.unlink(tempScriptPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});

    throw error;
  }
}

/**
 * Generar preview PNG
 */
async function generatePreview(
  spec: string,
  unit: string = 'mm',
  view: 'iso' | 'front' | 'top' | 'quad' = 'iso'
): Promise<{ filePath: string }> {
  const modelId = uuidv4();
  const tempScriptPath = path.join(MODELS_DIR, `${modelId}.vzs`);
  const previewPath = path.join(MODELS_DIR, `${modelId}-preview.png`);

  try {
    await fs.writeFile(tempScriptPath, spec, 'utf8');

    const bin = await resolveByeButSculptBin();
    const cmd = `${bin} eval --unit ${unit} --render "${previewPath}" --view ${view} --scene --strict < "${tempScriptPath}"`;
    await execAsync(cmd, { timeout: 30000 });

    await fs.unlink(tempScriptPath).catch(() => {});

    return { filePath: previewPath };
  } catch (error) {
    await fs.unlink(tempScriptPath).catch(() => {});
    await fs.unlink(previewPath).catch(() => {});
    throw error;
  }
}

// ─── Fallback LLM: prompt → spec byebut-sculpt ────────────────────────────────
// Cuando el compilador determinista no reconoce la forma, se le pide al LLM
// sidecar (:8092, API compatible Ollama) que escriba el script .vzs y se
// valida con `byebut-sculpt lint --strict` antes de usarlo.
// Desactivable con SCULPT_LLM_FALLBACK=off.

const LLM_FALLBACK_TIMEOUT_MS = 90_000;

const SCULPT_GRAMMAR = `Sos un compilador de prompts a byebut-sculpt (DSL "Pipe", Z-up, unidades mm).
Generá UN script .vzs válido. Reglas duras:
- Primera línea: units("mm")
- Primitivas: box(sx,sy,sz), sphere(r,segs=48), cylinder(r,h,segs=48), cone(r0,r1,h,segs=32), torus(major=,minor=,segs=64), gear(teeth=,module=,height=), text3d("T",height=,depth=), pipe(ro,ri,h), column(r,h), arch(w,h,depth,thick), wall(w,h,t), roof(w,d,h,style="gable"), human(height=1.7), creature("cat"|"dog"|"kitten"|"puppy",size=1), limb([(x,y,z,r),...],k=0.1), extrude2d([(x,y),...],z0,z1), revolve([(r,z),...],segs=32), loft, sweep
- Operadores con | : move(x,y,z), rot(rx,ry,rz), scale(sx,sy,sz), add(parte, at=(x,y,z)), cut(parte, at=(x,y,z)), union([a,b,c]), bevel(all,ancho), shell(espesor), subsurf(n), mat("nombre",color=(r,g,b),metallic=0..1,roughness=0..1)
- Geometría centrada en el origen; uniones con add(parte,at=(x,y,z)) o union([...])
- Colores RGB en 0..1. Materiales por nombre: steel, gold, wood, plastic, glass, etc.
- Para escenas compuestas describí las partes y unilas; para texto usá text3d.
- Devolvé SOLO el script .vzs, sin markdown, sin fences, sin explicaciones.
- Si definís partes con nombre (p1 = box(...)), la ÚLTIMA línea debe ser la escena unida completa (ej: union([p1, p2 | move(...)])) — las asignaciones solas no generan geometría.`;

function extractChatContent(payload: unknown): string {
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>;
    const msg = p.message as Record<string, unknown> | undefined;
    if (msg && typeof msg.content === 'string') return msg.content;
    const choices = p.choices as Array<Record<string, unknown>> | undefined;
    const delta = choices?.[0]?.message as Record<string, unknown> | undefined;
    if (delta && typeof delta.content === 'string') return delta.content;
  }
  return '';
}

const SPEC_PRIM =
  /\b(box|plane|cyl|cylinder|prism|cone|frustum|sphere|torus|revolve|rings|column|arch|wall|roof|scatter|human|smooth_profile|arc_tube|tube|extrude2d|pipe|hollow_cyl|loft|sheet|thread|helix|sweep|text3d|text|gear|creature|bezier|nurbs|bspline)\s*\(/;

/** Extrae el script .vzs de la respuesta del LLM (fences o desde units(). */
function extractSculptSpec(content: string): string | null {
  const fenced = content.match(/```(?:vzs|sculpt|byebut[- ]?sculpt)?\s*\n?([\s\S]*?)```/i);
  let candidate = (fenced?.[1] ?? content).trim();
  const unitsIdx = candidate.indexOf('units(');
  if (unitsIdx < 0) return null;
  if (unitsIdx > 0) candidate = candidate.slice(unitsIdx);

  // Quedarse con líneas que parezcan spec; cortar prosa posterior.
  const SPEC_LINE = /^(units?\s*\(|[A-Za-z_][\w]*\s*\(|[\s|}\])]|\||[A-Za-z_]\w*\s*=)/;
  const kept: string[] = [];
  let depth = 0;
  for (const line of candidate.split('\n')) {
    const t = line.trim();
    if (!kept.length && !t) continue;
    if (t && !SPEC_LINE.test(t) && depth <= 0) break;
    kept.push(line);
    for (const ch of t) {
      if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') depth--;
    }
  }
  const spec = kept.join('\n').trim();
  return spec.includes('units(') && SPEC_PRIM.test(spec) && spec.length <= 50000 ? spec : null;
}

async function evalSculptSpec(spec: string): Promise<boolean> {
  const tmpId = uuidv4();
  const tmpSpec = path.join(MODELS_DIR, `llm-eval-${tmpId}.vzs`);
  const tmpOut = path.join(MODELS_DIR, `llm-eval-${tmpId}.glb`);
  try {
    await fs.writeFile(tmpSpec, spec, 'utf8');
    const bin = await resolveByeButSculptBin();
    // eval (no solo lint): verifica que el spec produzca geometría real —
    // un spec de solo asignaciones pasa lint pero exporta escena vacía.
    await execAsync(`${bin} eval --unit mm --out "${tmpOut}" --scene --strict < "${tmpSpec}"`, {
      timeout: 25000,
    });
    return true;
  } catch {
    return false;
  } finally {
    await fs.unlink(tmpSpec).catch(() => {});
    await fs.unlink(tmpOut).catch(() => {});
  }
}

async function llmSpecFromPrompt(prompt: string): Promise<string | null> {
  if (process.env.SCULPT_LLM_FALLBACK === 'off') return null;
  const base = (
    process.env.BYEBUT_LLM_URL?.trim() ||
    process.env.BYEBUT_OLLAMA_URL?.trim() ||
    `http://127.0.0.1:${process.env.BYEBUT_LLM_SIDECAR_PORT?.trim() || '8092'}`
  ).replace(/\/+$/, '');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env.BYEBUT_LLM_API_KEY?.trim();
  if (apiKey) headers['x-api-key'] = apiKey;

  const userPrompt = `Prompt del usuario: "${prompt.slice(0, 1000)}"`;
  const callLlm = async (extra?: string) => {
    const res = await axios.post(
      `${base}/api/chat`,
      {
        model: process.env.SCULPT_LLM_MODEL?.trim() || 'gemini-flash-lite-latest',
        messages: [
          { role: 'system', content: SCULPT_GRAMMAR },
          { role: 'user', content: extra ? `${userPrompt}\n\n${extra}` : userPrompt },
        ],
        stream: false,
        temperature: 0.2,
        max_tokens: 2048,
      },
      { timeout: LLM_FALLBACK_TIMEOUT_MS, headers }
    );
    return extractChatContent(res.data);
  };

  try {
    let content = await callLlm();
    if (!content.trim()) {
      await new Promise((r) => setTimeout(r, 2000));
      content = await callLlm();
    }
    let spec = extractSculptSpec(content);
    if (spec && (await evalSculptSpec(spec))) return spec;

    // Un retry pidiendo corrección
    const lintErr = spec
      ? 'el script anterior no produjo un modelo válido'
      : 'no devolviste un script .vzs válido';
    content = await callLlm(
      `IMPORTANTE: ${lintErr}. Devolvé SOLO el script .vzs corregido, recordando que la última línea debe ser la escena unida completa.`
    );
    spec = extractSculptSpec(content);
    if (spec && (await evalSculptSpec(spec))) return spec;
    return null;
  } catch (err) {
    console.warn(
      '[assets/generate] LLM fallback failed:',
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

/**
 * POST /api/v1/assets/generate
 * Generate a 3D model from byebut-sculpt specification
 */
router.post('/generate', async (req, res) => {
  try {
    // Verificar que byebut-sculpt esté disponible
    const available = await checkByeButSculptAvailable();
    if (!available) {
      return res.status(503).json({
        success: false,
        error: 'byebut-sculpt is not installed or not in PATH',
        installation_guide: '/api/v1/assets/setup',
      });
    }

    const {
      spec: rawSpec,
      prompt,
      unit = 'mm',
      format = 'glb',
      render = false,
      renderView = 'iso',
      format_options: rawFormatOptions,
    } = req.body;

    // Validar format (antes de chequear byebut-sculpt si es 501 conocido)
    if (
      typeof format === 'string' &&
      (UNSUPPORTED_EXPORT_FORMATS as readonly string[]).includes(format)
    ) {
      return res.status(501).json({
        success: false,
        error: `Formato '${format}' aún no está soportado por byebut-sculpt.`,
        error_code: 'FORMAT_NOT_SUPPORTED',
        supportedFormats: SUPPORTED_EXPORT_FORMATS,
        unsupportedFormats: UNSUPPORTED_EXPORT_FORMATS,
      });
    }

    // Validar format_options si viene en el request
    let validatedFormatOptions: ExportFormatOptions | undefined;
    if (rawFormatOptions !== undefined) {
      const parsedOpts = FormatOptionsSchema.safeParse(rawFormatOptions);
      if (!parsedOpts.success) {
        return res.status(422).json({
          success: false,
          error: 'format_options inválidas',
          error_code: 'INVALID_FORMAT_OPTIONS',
          details: parsedOpts.error.issues,
        });
      }
      validatedFormatOptions = parsedOpts.data;
    }

    // Resolver spec: explícita > prompt en lenguaje natural (compilador determinista).
    let spec = typeof rawSpec === 'string' ? rawSpec : '';
    let resolvedShape: string | undefined;
    if (!spec && typeof prompt === 'string' && prompt.trim()) {
      if (prompt.length > 2000) {
        return res.status(413).json({ error: 'prompt too large (max 2000 chars)' });
      }
      const compiled = compileSculptSpec(prompt);
      // Escenas compuestas ("una mesa con una manzana encima") van al LLM
      // aunque el diccionario reconozca una forma — el dict sólo cubre
      // objetos simples.
      const articles = (prompt.match(/\b(un|una|unos|unas)\b/gi) || []).length;
      const spatial = /\b(encima|arriba|debajo|al lado|alrededor|dentro|sobre|entre|junto)\b/i.test(
        prompt
      );
      const looksCompound = articles >= 2 || spatial;

      let llmTried = false;
      const tryLlm = async (): Promise<boolean> => {
        if (llmTried) return false;
        llmTried = true;
        const llmSpec = await llmSpecFromPrompt(prompt);
        if (llmSpec) {
          spec = llmSpec;
          resolvedShape = 'custom';
          return true;
        }
        return false;
      };

      if (looksCompound) {
        if (!(await tryLlm()) && compiled) {
          spec = compiled.spec;
          resolvedShape = compiled.shape;
        } else if (!compiled && !spec) {
          return res.status(422).json({
            success: false,
            error: 'no pude interpretar el prompt',
            error_code: 'PROMPT_NOT_UNDERSTOOD',
            hint: 'Describí un objeto concreto (ej: "una mesa de madera", "un gato", "un anillo de oro") o usá el modo avanzado con un spec byebut-sculpt.',
          });
        }
      } else if (compiled) {
        spec = compiled.spec;
        resolvedShape = compiled.shape;
      } else if (!(await tryLlm())) {
        return res.status(422).json({
          success: false,
          error: 'no pude interpretar el prompt',
          error_code: 'PROMPT_NOT_UNDERSTOOD',
          hint: 'Describí un objeto concreto (ej: "una mesa de madera", "un gato", "un anillo de oro") o usá el modo avanzado con un spec byebut-sculpt.',
        });
      }
    }

    // Validar spec
    if (!spec || typeof spec !== 'string') {
      return res.status(400).json({ error: 'spec or prompt parameter required' });
    }

    if (spec.length > 50000) {
      return res.status(413).json({ error: 'spec too large (max 50KB)' });
    }

    // Validar unit
    if (!['mm', 'cm', 'm', 'in', 'ft'].includes(unit)) {
      return res.status(400).json({ error: 'invalid unit' });
    }

    // Validar format
    if (!(SUPPORTED_EXPORT_FORMATS as readonly string[]).includes(format)) {
      return res
        .status(400)
        .json({ error: 'invalid format', supportedFormats: SUPPORTED_EXPORT_FORMATS });
    }

    // Generar modelo
    const { filePath, renderTime } = await generateModel(spec, unit, format as any);

    // Leer archivo para hash y responder con URL estable por contenido:
    // el archivo en disco usa uuid, pero el GET /models/:id busca por hash —
    // renombrar para que ambos coincidan.
    const modelBuffer = await fs.readFile(filePath);
    const fullAssetHash = crypto.createHash('sha256').update(modelBuffer).digest('hex');
    const specHash = crypto.createHash('sha256').update(spec, 'utf8').digest('hex');
    const modelHash = fullAssetHash.slice(0, 12);
    const hashedPath = path.join(MODELS_DIR, `${modelHash}.${format}`);
    await fs.rename(filePath, hashedPath).catch(async () => {
      // Si el hash ya existe (mismo modelo), borrar el duplicado uuid.
      await fs.unlink(filePath).catch(() => {});
    });

    // Anclaje opcional en Blockchain L1 (no bloqueante, estado honesto)
    let l1Anchored = false;
    let l1Status: 'anchored' | 'unavailable' = 'unavailable';
    try {
      await rustBridge.proxyRequest('POST', '/api/v1/blockchain-l1/anchor', {
        kind: 'asset_3d',
        ref_id: modelHash,
        hash: fullAssetHash,
        metadata: {
          spec_hash: specHash,
          format,
          unit,
          bytes: modelBuffer.length,
          render_time_ms: renderTime,
        },
      });
      l1Anchored = true;
      l1Status = 'anchored';
    } catch {
      // La L1 puede estar apagada en dev local — reportar con honestidad sin fallar el export.
    }

    // Generar preview si se solicita
    let previewPath: string | undefined;
    if (render) {
      try {
        const preview = await generatePreview(spec, unit, renderView as any);
        // Mismo criterio que el modelo: nombre estable por hash para que el
        // GET /models/:id lo encuentre.
        const hashedPreview = path.join(MODELS_DIR, `${modelHash}-preview.png`);
        await fs.rename(preview.filePath, hashedPreview).catch(async () => {
          await fs.unlink(preview.filePath).catch(() => {});
        });
        previewPath = hashedPreview;
      } catch (err) {
        console.warn('Preview generation failed:', err);
        // No fallar si falla el preview
      }
    }

    const resolvedFileName = resolveExportFileName(
      validatedFormatOptions?.fileName || '{name}_{date}',
      resolvedShape || 'model',
      format
    );

    const exportWarnings: string[] = [];
    if (validatedFormatOptions?.bakeAnimation) {
      exportWarnings.push('bakeAnimation aún no es procesado por byebut-sculpt CLI');
    }
    if (validatedFormatOptions?.optimizeGeometry) {
      exportWarnings.push(
        'optimizeGeometry registrado en contrato; simplificación de malla pendiente en CLI'
      );
    }

    res.json({
      success: true,
      modelId: modelHash,
      format,
      unit,
      fileName: resolvedFileName,
      exportOptions: validatedFormatOptions ?? null,
      exportWarnings,
      renderTime,
      glbUrl: `/api/v1/assets/models/${modelHash}.${format}`,
      pngPreviewUrl: previewPath ? `/api/v1/assets/models/${path.basename(previewPath)}` : null,
      spec: spec.slice(0, 500), // Echo back truncated spec for confirmation
      resolvedShape,
      bytes: modelBuffer.length,
      verification: {
        algorithm: 'sha256',
        assetHash: fullAssetHash,
        specHash,
        verifyUrl: `/verify/asset_3d/${modelHash}`,
        l1Anchored,
        l1Status,
      },
    });

    // Mantener el archivo por 24h, luego auto-limpiar
    setTimeout(
      () => {
        fs.unlink(hashedPath).catch(() => {});
        if (previewPath) fs.unlink(previewPath).catch(() => {});
      },
      24 * 60 * 60 * 1000
    );
  } catch (error) {
    console.error('Model generation error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Model generation failed',
      error_code: 'MODEL_GENERATION_FAILED',
    });
  }
});

/**
 * GET /api/v1/assets/models/:modelId
 * Retrieve a generated model file
 */
router.get('/models/:modelId', async (req, res) => {
  try {
    const { modelId } = req.params;

    // Validar ID (SHA256 short form o UUID de image-to-3d, extensión opcional,
    // -preview.png permitido). Solo hex + guiones: sin traversal posible.
    if (
      !/^([a-f0-9]{12}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})(-preview)?(\.(glb|stl|step|obj|png))?$/.test(
        modelId
      )
    ) {
      return res.status(400).json({ error: 'invalid model id' });
    }

    // Normalizar: quitar extensión del param y derivar el nombre base en disco.
    // El param puede venir como "abc123", "abc123.glb" o "abc123-preview.png".
    const isPreview = modelId.includes('-preview');
    const base = modelId.replace(/(-preview)?(\.(glb|stl|step|obj|png))?$/, '');
    const candidates = isPreview
      ? [`${base}-preview.png`]
      : ['.glb', '.stl', '.step', '.obj'].map((e) => `${base}${e}`);

    let filePath: string | null = null;
    for (const name of candidates) {
      const candidate = path.join(MODELS_DIR, name);
      try {
        await fs.access(candidate);
        filePath = candidate;
        break;
      } catch {
        // Try next
      }
    }

    if (!filePath) {
      return res.status(404).json({ error: 'model not found' });
    }

    // Validar que el path está dentro de MODELS_DIR (evitar traversal)
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(path.resolve(MODELS_DIR))) {
      return res.status(403).json({ error: 'forbidden' });
    }

    // Determinar content-type
    const contentTypes: Record<string, string> = {
      '.glb': 'model/gltf-binary',
      '.stl': 'model/stl',
      '.step': 'application/step',
      '.obj': 'model/obj',
      '.png': 'image/png',
    };

    const ext = path.extname(filePath);
    res.type(contentTypes[ext] || 'application/octet-stream');

    // Stream el archivo
    const fileStream = require('fs').createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on('error', (err: any) => {
      console.error('Stream error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'file stream error' });
      }
    });
  } catch (error) {
    console.error('Model retrieval error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'retrieval failed' });
    }
  }
});

/**
 * POST /api/v1/assets/render
 * Generate a preview PNG from an existing spec
 */
router.post('/render', async (req, res) => {
  try {
    const available = await checkByeButSculptAvailable();
    if (!available) {
      return res.status(503).json({ error: 'byebut-sculpt not available' });
    }

    const { spec, unit = 'mm', view = 'iso' } = req.body;

    if (!spec || typeof spec !== 'string' || spec.length > 50000) {
      return res.status(400).json({ error: 'invalid spec' });
    }

    const { filePath } = await generatePreview(spec, unit, view);
    const buffer = await fs.readFile(filePath);

    res.type('image/png').send(buffer);

    // Auto-cleanup
    fs.unlink(filePath).catch(() => {});
  } catch (error) {
    console.error('Render error:', error);
    res.status(500).json({ error: 'render failed' });
  }
});

/**
 * GET /api/v1/assets/status
 * Live availability check for byebut-sculpt engine (honest runtime status)
 */
router.get('/status', async (_req, res) => {
  const available = await checkByeButSculptAvailable();
  res.json({
    available,
    engine: 'byebut-sculpt',
    setupGuide: '/api/v1/assets/setup',
    supportedFormats: [...SUPPORTED_EXPORT_FORMATS],
    unsupportedFormats: [...UNSUPPORTED_EXPORT_FORMATS],
    supportedUnits: ['mm', 'cm', 'm', 'in', 'ft'],
  });
});

/**
 * GET /api/v1/assets/setup
 * Setup guide for byebut-sculpt
 */
router.get('/setup', (req, res) => {
  res.json({
    message: 'byebut-sculpt installation guide',
    options: [
      {
        name: 'Option A: Download binary (Windows)',
        url: 'https://github.com/BYEBut-com/byebut-sculpt/releases',
        steps: [
          'Download latest release',
          'Extract to PATH or ~/.cargo/bin/',
          'Verify: byebut-sculpt --version',
        ],
      },
      {
        name: 'Option B: Compile from source',
        command:
          'git clone https://github.com/BYEBut-com/byebut-sculpt.git && cd byebut-sculpt && cargo build --release',
        binary: 'target/release/byebut-sculpt',
      },
      {
        name: 'Option C: NPM package (MCP server)',
        command: 'npm install -g @byebut/sculpt-mcp',
      },
    ],
    documentation: 'byebut-sculpt/SETUP.md',
  });
});

/**
 * POST /api/v1/assets/image-to-3d
 * Local CPU image-to-3D relief generator (PNG/JPG -> solid watertight STL/OBJ)
 */
router.post('/image-to-3d', async (req, res) => {
  const startTime = Date.now();
  const {
    imageBase64,
    format = 'stl',
    widthMm = 80,
    maxHeightMm = 8,
    baseMm = 2,
    res: gridRes = 96,
    invert = false,
  } = req.body || {};

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.status(400).json({ error: 'imageBase64 is required' });
  }

  const outFormat = format === 'obj' ? 'obj' : 'stl';
  const modelId = uuidv4();
  const inputPath = path.join(MODELS_DIR, `${modelId}-in.png`);
  const outputPath = path.join(MODELS_DIR, `${modelId}.${outFormat}`);
  const previewPath = path.join(MODELS_DIR, `${modelId}-preview.png`);
  const scriptPath = path.join(process.cwd(), 'scripts', 'image_to_3d_relief.py');

  try {
    const cleanB64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    await fs.writeFile(inputPath, buffer);

    const safeWidth = Math.max(10, Math.min(300, Number(widthMm) || 80));
    const safeHeight = Math.max(1, Math.min(50, Number(maxHeightMm) || 8));
    const safeBase = Math.max(0.5, Math.min(20, Number(baseMm) || 2));
    const safeRes = Math.max(16, Math.min(256, Math.round(Number(gridRes) || 96)));
    const invertFlag = invert ? ' --invert' : '';

    const cmd = `python "${scriptPath}" "${inputPath}" "${outputPath}" --width ${safeWidth} --max-height ${safeHeight} --base ${safeBase} --res ${safeRes}${invertFlag} --preview "${previewPath}"`;
    await execAsync(cmd, { timeout: 60000 });

    await fs.unlink(inputPath).catch(() => {});

    const renderTimeMs = Date.now() - startTime;
    res.json({
      success: true,
      modelId,
      format: outFormat,
      engine: 'local-relief-cpu',
      glbUrl: `/api/v1/assets/models/${modelId}.${outFormat}`,
      downloadUrl: `/api/v1/assets/models/${modelId}.${outFormat}`,
      pngPreviewUrl: `/api/v1/assets/models/${modelId}-preview.png`,
      renderTimeMs,
    });

    // Mismo TTL que /generate: auto-limpiar a las 24h.
    setTimeout(
      () => {
        fs.unlink(outputPath).catch(() => {});
        fs.unlink(previewPath).catch(() => {});
      },
      24 * 60 * 60 * 1000
    );
  } catch (error) {
    await fs.unlink(inputPath).catch(() => {});
    await fs.unlink(outputPath).catch(() => {});
    await fs.unlink(previewPath).catch(() => {});
    return res.status(500).json({
      error: 'image-to-3d conversion failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
