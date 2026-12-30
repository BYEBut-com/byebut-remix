/**
 * Studio 3D API Routes
 *
 * Endpoints para persistencia de proyectos/escenas del editor 3D:
 * - POST   /api/v1/studio3d/projects          → Crear proyecto
 * - GET    /api/v1/studio3d/projects          → Listar proyectos del usuario
 * - GET    /api/v1/studio3d/projects/:id      → Obtener proyecto específico
 * - PUT    /api/v1/studio3d/projects/:id      → Actualizar proyecto (scene data)
 * - DELETE /api/v1/studio3d/projects/:id      → Eliminar proyecto
 * - POST   /api/v1/studio3d/projects/:id/fork → Duplicar proyecto
 *
 * Schema: tabla `studio3d_projects` con columnas:
 * - id (UUID PK)
 * - user_id (UUID FK → auth.users)
 * - name (TEXT)
 * - description (TEXT nullable)
 * - scene_data (JSONB) → serialización completa del EditorState
 * - thumbnail_url (TEXT nullable)
 * - created_at, updated_at (TIMESTAMPTZ)
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMAS DE VALIDACIÓN
// ═══════════════════════════════════════════════════════════════════════════════

const TransformSchema = z.object({
  position: z.tuple([z.number(), z.number(), z.number()]),
  rotation: z.tuple([z.number(), z.number(), z.number()]),
  scale: z.tuple([z.number(), z.number(), z.number()]),
});

const MaterialSchema = z.object({
  color: z.string(),
  metallic: z.number().min(0).max(1),
  roughness: z.number().min(0).max(1),
  opacity: z.number().min(0).max(1),
});

const SceneObjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['mesh', 'light', 'camera', 'empty']),
  visible: z.boolean(),
  locked: z.boolean(),
  transform: TransformSchema,
  material: MaterialSchema.optional(),
  geometry: z
    .object({
      vertexCount: z.number(),
      faceCount: z.number(),
    })
    .optional(),
  parent: z.string().optional(),
  children: z.array(z.string()),
});

const TimelineKeyframeSchema = z.object({
  frame: z.number(),
  property: z.enum(['position', 'rotation', 'scale']),
  value: z.tuple([z.number(), z.number(), z.number()]),
  easing: z.enum(['linear', 'ease', 'ease-in', 'ease-out']),
});

const AnimationSchema = z.object({
  id: z.string(),
  name: z.string(),
  fps: z.number().positive(),
  duration: z.number().positive(),
  keyframes: z.array(TimelineKeyframeSchema),
  playing: z.boolean(),
  currentFrame: z.number(),
});

const SceneDataSchema = z.object({
  sceneObjects: z.array(SceneObjectSchema),
  selectedObjectId: z.string().nullable(),
  multiSelect: z.array(z.string()),
  animations: z.array(AnimationSchema),
  currentAnimation: AnimationSchema.nullable(),
  gridSize: z.number().positive(),
  snapEnabled: z.boolean(),
  vertexSnapEnabled: z.boolean(),
  showGrid: z.boolean(),
  showBounds: z.boolean(),
});

const CreateProjectSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  scene_data: SceneDataSchema.optional(),
  thumbnail_url: z.string().url().optional(),
});

const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).optional(),
  scene_data: SceneDataSchema.optional(),
  thumbnail_url: z.string().url().optional(),
});

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/studio3d/projects
// Crear nuevo proyecto
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects',
  requireAuth,
  userRateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const body = CreateProjectSchema.parse(req.body);

    // Scene data por defecto si no viene ninguna
    const defaultSceneData = {
      sceneObjects: [],
      selectedObjectId: null,
      multiSelect: [],
      animations: [],
      currentAnimation: null,
      gridSize: 1,
      snapEnabled: true,
      vertexSnapEnabled: false,
      showGrid: true,
      showBounds: false,
    };

    const { data: project, error } = await supabaseAdmin
      .from('studio3d_projects')
      .insert({
        user_id: userId,
        name: body.name,
        description: body.description || null,
        scene_data: body.scene_data || defaultSceneData,
        thumbnail_url: body.thumbnail_url || null,
      })
      .select()
      .single();

    if (error) {
      console.error('[studio3d] Error creating project:', error);
      return res.status(500).json({ error: 'Failed to create project' });
    }

    res.status(201).json(project);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/studio3d/projects
// Listar proyectos del usuario (con paginación)
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/projects',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = (page - 1) * limit;

    // Count total
    const { count, error: countError } = await supabaseAdmin
      .from('studio3d_projects')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (countError) {
      console.error('[studio3d] Error counting projects:', countError);
      return res.status(500).json({ error: 'Failed to count projects' });
    }

    // Fetch page
    const { data: projects, error } = await supabaseAdmin
      .from('studio3d_projects')
      .select('id, name, description, thumbnail_url, created_at, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('[studio3d] Error fetching projects:', error);
      return res.status(500).json({ error: 'Failed to fetch projects' });
    }

    res.status(200).json({
      projects,
      pagination: {
        page,
        limit,
        total: count || 0,
        pages: Math.ceil((count || 0) / limit),
      },
    });
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: GET /api/v1/studio3d/projects/:id
// Obtener proyecto específico (con scene_data completo)
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/projects/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const projectId = req.params.id;

    const { data: project, error } = await supabaseAdmin
      .from('studio3d_projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', userId)
      .single();

    if (error || !project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    res.status(200).json(project);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 4: PUT /api/v1/studio3d/projects/:id
// Actualizar proyecto (principalmente scene_data para guardar)
// ═══════════════════════════════════════════════════════════════════════════════

router.put(
  '/projects/:id',
  requireAuth,
  userRateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const projectId = req.params.id;
    const body = UpdateProjectSchema.parse(req.body);

    // Verificar ownership
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('studio3d_projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Update
    const updatePayload: any = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updatePayload.name = body.name;
    if (body.description !== undefined) updatePayload.description = body.description;
    if (body.scene_data !== undefined) updatePayload.scene_data = body.scene_data;
    if (body.thumbnail_url !== undefined) updatePayload.thumbnail_url = body.thumbnail_url;

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('studio3d_projects')
      .update(updatePayload)
      .eq('id', projectId)
      .select()
      .single();

    if (updateError) {
      console.error('[studio3d] Error updating project:', updateError);
      return res.status(500).json({ error: 'Failed to update project' });
    }

    res.status(200).json(updated);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: DELETE /api/v1/studio3d/projects/:id
// Eliminar proyecto
// ═══════════════════════════════════════════════════════════════════════════════

router.delete(
  '/projects/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const projectId = req.params.id;

    const { error } = await supabaseAdmin
      .from('studio3d_projects')
      .delete()
      .eq('id', projectId)
      .eq('user_id', userId);

    if (error) {
      console.error('[studio3d] Error deleting project:', error);
      return res.status(500).json({ error: 'Failed to delete project' });
    }

    res.status(204).send();
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 6: POST /api/v1/studio3d/projects/:id/fork
// Duplicar proyecto (fork)
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects/:id/fork',
  requireAuth,
  userRateLimiter,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const projectId = req.params.id;
    const { name } = req.body;

    // Fetch original
    const { data: original, error: fetchError } = await supabaseAdmin
      .from('studio3d_projects')
      .select('*')
      .eq('id', projectId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !original) {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Create fork
    const { data: forked, error: forkError } = await supabaseAdmin
      .from('studio3d_projects')
      .insert({
        user_id: userId,
        name: name || `${original.name} (copia)`,
        description: original.description,
        scene_data: original.scene_data,
        thumbnail_url: original.thumbnail_url,
      })
      .select()
      .single();

    if (forkError) {
      console.error('[studio3d] Error forking project:', forkError);
      return res.status(500).json({ error: 'Failed to fork project' });
    }

    res.status(201).json(forked);
  })
);

export default router;
