/**
 * Media Studio Library — biblioteca persistente de proyectos y assets.
 * Montado bajo /api/v1/media/library (auth: extractJWT + authenticateUser).
 *
 * Endpoints:
 *   GET    /projects                     - listar proyectos del usuario
 *   POST   /projects                     - crear proyecto {name, description?, organization_id?}
 *   GET    /projects/:id                 - detalle de proyecto
 *   DELETE /projects/:id                 - borrar proyecto (assets quedan con project_id null)
 *   GET    /assets?project_id&kind&limit - listar assets (sin binarios)
 *   POST   /assets                       - guardar asset {kind, mime_type, data_base64, ...}
 *   GET    /assets/:id/url               - signed URL de lectura (TTL 1h)
 *   GET    /assets/:id/file              - proxy del binario (para <video>/<img> sin CORS issues)
 *   DELETE /assets/:id                   - borrar asset + objeto storage
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/errorHandler.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  createProject,
  listProjects,
  getProject,
  updateProject,
  saveAsset,
  listAssets,
  getAssetUrl,
  getAssetBinary,
  deleteAsset,
} from '../services/mediaStudio.js';
import { renderTimeline } from '../services/mediaRender.js';
import { listTtsVoices, synthesizeSpeech } from '../services/mediaTts.js';
import { generateImage, generateVideo } from '../services/mediaGenerate.js';

const router = Router();

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  organization_id: z.string().uuid().optional(),
});

const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  timeline_state: z.unknown().optional(),
});

const RenderSchema = z.object({
  project_id: z.string().uuid().optional(),
  organization_id: z.string().uuid().optional(),
  timeline: z.object({
    durationSec: z.number().positive().max(600),
    tracks: z.array(
      z.object({
        kind: z.enum(['video', 'audio', 'image', 'text', 'effect']),
        visible: z.boolean().optional(),
        clips: z.array(
          z.object({
            id: z.string().optional(),
            label: z.string().optional(),
            assetId: z.string().uuid().optional(),
            text: z.string().max(500).optional(),
            startSec: z.number().min(0),
            durationSec: z.number().positive(),
            muted: z.boolean().optional(),
            volume: z.number().min(0).max(1).optional(),
            opacity: z.number().min(0).max(1).optional(),
            fadeInSec: z.number().min(0).max(10).optional(),
            fadeOutSec: z.number().min(0).max(10).optional(),
            transitionIn: z
              .enum(['none', 'fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down'])
              .optional(),
            transitionSec: z.number().min(0.1).max(10).optional(),
            fontSize: z.number().int().min(8).max(400).optional(),
            textPosition: z.enum(['top', 'center', 'bottom']).optional(),
          })
        ),
      })
    ),
  }),
});

const GenerateImageSchema = z.object({
  project_id: z.string().uuid().optional(),
  organization_id: z.string().uuid().optional(),
  prompt: z.string().min(1).max(2000),
  width: z.number().int().min(256).max(2048).optional(),
  height: z.number().int().min(256).max(2048).optional(),
  provider: z.enum(['auto', 'openai', 'pollinations', 'sovereign']).optional(),
});

const GenerateVideoSchema = z.object({
  project_id: z.string().uuid().optional(),
  organization_id: z.string().uuid().optional(),
  prompt: z.string().min(1).max(500),
  duration_seconds: z.number().int().min(1).max(15).optional(),
  fps: z.number().int().min(1).max(30).optional(),
  resolution: z.enum(['720p', '1080p', '4k', 'draft']).optional(),
});

const TtsSchema = z.object({
  project_id: z.string().uuid().optional(),
  organization_id: z.string().uuid().optional(),
  text: z.string().min(1).max(5000),
  voice: z.string().max(200).optional(),
  rate: z.number().int().min(-10).max(10).optional(),
});

const SaveAssetSchema = z.object({
  project_id: z.string().uuid().optional(),
  organization_id: z.string().uuid().optional(),
  kind: z.enum(['image', 'video', 'audio', 'thumbnail', 'other']),
  prompt: z.string().max(2000).optional(),
  provider: z.string().max(100).optional(),
  mime_type: z.string().min(3).max(100),
  data_base64: z.string().min(1),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  duration_seconds: z.number().positive().optional(),
  prompt_params: z.record(z.string(), z.unknown()).optional(),
  generation_meta: z.record(z.string(), z.unknown()).optional(),
});

function userId(req: Request): string {
  return (req as any).user?.id as string;
}

// ─── Projects ────────────────────────────────────────────────────────────────

router.get(
  '/projects',
  asyncHandler(async (req: Request, res: Response) => {
    const projects = await listProjects(userId(req));
    res.json({ projects });
  })
);

router.post(
  '/projects',
  asyncHandler(async (req: Request, res: Response) => {
    const body = CreateProjectSchema.parse(req.body);
    const project = await createProject(userId(req), body);
    res.status(201).json({ project });
  })
);

router.get(
  '/projects/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const project = await getProject(userId(req), String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Project not found' });
      return;
    }
    const assets = await listAssets(userId(req), { project_id: String(req.params.id), limit: 200 });
    res.json({ project, assets });
  })
);

router.patch(
  '/projects/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const body = UpdateProjectSchema.parse(req.body);
    const project = await updateProject(userId(req), String(req.params.id), body);
    if (!project) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Project not found' });
      return;
    }
    res.json({ project });
  })
);

router.delete(
  '/projects/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const project = await getProject(userId(req), String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Project not found' });
      return;
    }
    // Los assets quedan con project_id NULL (set null) — no se borran.
    const { error } = await supabaseAdmin
      .from('media_projects')
      .delete()
      .eq('id', String(req.params.id))
      .eq('owner_user_id', userId(req));
    if (error) throw error;
    res.json({ deleted: true });
  })
);

// ─── Assets ──────────────────────────────────────────────────────────────────

router.get(
  '/assets',
  asyncHandler(async (req: Request, res: Response) => {
    const { project_id, kind, limit } = req.query;
    const assets = await listAssets(userId(req), {
      project_id: typeof project_id === 'string' ? project_id : undefined,
      kind: typeof kind === 'string' ? kind : undefined,
      limit: typeof limit === 'string' ? parseInt(limit, 10) : undefined,
    });
    res.json({ assets });
  })
);

router.post(
  '/assets',
  asyncHandler(async (req: Request, res: Response) => {
    const body = SaveAssetSchema.parse(req.body);
    const asset = await saveAsset(userId(req), body);
    res.status(201).json({ asset });
  })
);

router.get(
  '/assets/:id/url',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await getAssetUrl(userId(req), String(req.params.id));
    if (!result) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Asset not found' });
      return;
    }
    res.json({ url: result.url, asset: result.asset });
  })
);

/**
 * GET /assets/:id/file — proxy del binario.
 * Útil para <video>/<img>: el browser no puede mandar Authorization a una
 * signed URL de Supabase sin CORS config; este endpoint streamea el archivo.
 */
router.get(
  '/assets/:id/file',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await getAssetBinary(userId(req), String(req.params.id));
    if (!result) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Asset not found' });
      return;
    }
    const { asset, blob } = result;
    const buffer = Buffer.from(await blob.arrayBuffer());
    res.setHeader('Content-Type', asset.mime_type);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  })
);

/**
 * POST /render — compone el timeline con ffmpeg y devuelve el MP4 como asset.
 * Body: { project_id?, organization_id?, timeline: {durationSec, tracks[]} }
 * Los clips referencian assets por `assetId` (deben ser del mismo owner).
 */
router.post(
  '/render',
  asyncHandler(async (req: Request, res: Response) => {
    const body = RenderSchema.parse(req.body);
    const result = await renderTimeline(userId(req), {
      timeline: body.timeline,
      project_id: body.project_id,
      organization_id: body.organization_id,
    });
    res.status(201).json(result);
  })
);

/**
 * POST /generate-image — imagen real → media_asset kind='image'.
 * Provider auto: OpenAI si hay OPENAI_API_KEY, si no Pollinations (flux, gratis).
 * Provider 'sovereign': render soberano del media sidecar :8083 (BSRE); si el
 * sidecar falla, fallback honesto a openai/pollinations con warning.
 */
router.post(
  '/generate-image',
  asyncHandler(async (req: Request, res: Response) => {
    const body = GenerateImageSchema.parse(req.body);
    const result = await generateImage(userId(req), body);
    res.status(201).json(result);
  })
);

/**
 * POST /generate-video — video procedural BSRE (media sidecar :8083) →
 * media_asset kind='video'. Requiere el sidecar levantado; si está caído
 * devuelve 503 MEDIA_ENGINE_UNAVAILABLE.
 */
router.post(
  '/generate-video',
  asyncHandler(async (req: Request, res: Response) => {
    const body = GenerateVideoSchema.parse(req.body);
    try {
      const result = await generateVideo(userId(req), body);
      res.status(201).json(result);
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('MEDIA_')) {
        res.status(503).json({ error: 'MEDIA_ENGINE_UNAVAILABLE', message: e.message });
        return;
      }
      throw e;
    }
  })
);

/**
 * GET /tts/voices — voces SAPI instaladas (Windows only).
 */
router.get(
  '/tts/voices',
  asyncHandler(async (_req: Request, res: Response) => {
    try {
      const voices = await listTtsVoices();
      res.json({ voices });
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('TTS_UNSUPPORTED')) {
        res.status(501).json({ error: 'TTS_UNSUPPORTED', message: e.message });
        return;
      }
      throw e;
    }
  })
);

/**
 * POST /tts — texto a voz on-device (Windows SAPI) → media_asset audio/wav.
 * Body: { text, voice?, rate?, project_id?, organization_id? }
 */
router.post(
  '/tts',
  asyncHandler(async (req: Request, res: Response) => {
    const body = TtsSchema.parse(req.body);
    try {
      const result = await synthesizeSpeech(userId(req), body);
      res.status(201).json(result);
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('TTS_UNSUPPORTED')) {
        res.status(501).json({ error: 'TTS_UNSUPPORTED', message: e.message });
        return;
      }
      throw e;
    }
  })
);

router.delete(
  '/assets/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const deleted = await deleteAsset(userId(req), String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Asset not found' });
      return;
    }
    res.json({ deleted: true });
  })
);

export default router;
