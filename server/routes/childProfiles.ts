/**
 * Child Profiles Routes
 *
 * Endpoints for managing child profiles (FASE 5 - Advanced Family Management)
 *
 * Endpoints:
 *   GET    /api/child-profiles              - List child profiles for authenticated user
 *   POST   /api/child-profiles              - Create new child profile
 *   GET    /api/child-profiles/:id          - Get child profile details
 *   PUT    /api/child-profiles/:id          - Update child profile
 *   DELETE /api/child-profiles/:id          - Delete child profile
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * GET /api/child-profiles
 * Get all child profiles for the current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const { data: profiles, error } = await supabaseAdmin
        .from('child_profiles')
        .select('*')
        .eq('parent_user_id', userId)
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      res.status(200).json({
        profiles: profiles || [],
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch child profiles' });
    }

    return;
  })
);

/**
 * POST /api/child-profiles
 * Create a new child profile
 */
router.post(
  '/',
  validateBody([
    rules.string('child_id', true, 1, 255),
    rules.string('display_name', true, 1, 100),
    rules.string('avatar_emoji', false, 1, 10),
    rules.string('theme_color', false, 7, 7),
    rules.string('birth_date', false, 10, 10),
    rules.string('grade_level', false, 1, 50),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const {
      child_id,
      display_name,
      avatar_emoji,
      theme_color,
      birth_date,
      grade_level,
      permissions,
      notification_preferences,
    } = req.body;

    try {
      // child_id es un identificador libre (text) — no existe tabla `children`.
      // La unicidad real es (parent_user_id, child_id) dentro de child_profiles.
      const { data: existing } = await supabaseAdmin
        .from('child_profiles')
        .select('id')
        .eq('parent_user_id', userId)
        .eq('child_id', child_id)
        .eq('is_active', true)
        .maybeSingle();

      if (existing) {
        return res.status(409).json({
          error: 'PROFILE_EXISTS',
          message: 'A child profile with this child_id already exists',
        });
      }

      const { data: profile, error } = await supabaseAdmin
        .from('child_profiles')
        .insert({
          child_id,
          parent_user_id: userId,
          display_name,
          avatar_emoji: avatar_emoji || '👦',
          theme_color: theme_color || '#6366f1',
          birth_date,
          grade_level,
          permissions: permissions || {
            can_request_extra_time: true,
            can_negotiate_curfew: false,
            can_see_family_stats: false,
            max_daily_screen_time_override: 30,
          },
          notification_preferences: notification_preferences || {
            curfew_reminders: true,
            screen_time_warnings: true,
            achievement_alerts: true,
            parent_check_ins: true,
          },
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'child_profile_created',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { child_id, display_name },
      });

      res.status(201).json({
        message: 'Child profile created successfully',
        profile,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create child profile' });
    }

    return;
  })
);

/**
 * GET /api/child-profiles/:id
 * Get child profile details
 */
router.get(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      const { data: profile, error } = await supabaseAdmin
        .from('child_profiles')
        .select('*')
        .eq('id', id)
        .eq('parent_user_id', userId)
        .single();

      if (error || !profile) {
        return res
          .status(404)
          .json({ error: 'PROFILE_NOT_FOUND', message: 'Child profile not found' });
      }

      res.status(200).json({ profile });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch child profile' });
    }

    return;
  })
);

/**
 * PUT /api/child-profiles/:id
 * Update child profile
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.string('display_name', false, 1, 100),
    rules.string('avatar_emoji', false, 1, 10),
    rules.string('theme_color', false, 7, 7),
    rules.string('birth_date', false, 10, 10),
    rules.string('grade_level', false, 1, 50),
    rules.boolean('is_active', false),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    const {
      display_name,
      avatar_emoji,
      theme_color,
      birth_date,
      grade_level,
      permissions,
      notification_preferences,
      is_active,
    } = req.body;

    try {
      // Verify profile ownership
      const { data: existingProfile } = await supabaseAdmin
        .from('child_profiles')
        .select('*')
        .eq('id', id)
        .eq('parent_user_id', userId)
        .single();

      if (!existingProfile) {
        return res
          .status(404)
          .json({ error: 'PROFILE_NOT_FOUND', message: 'Child profile not found' });
      }

      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (display_name !== undefined) updateData.display_name = display_name;
      if (avatar_emoji !== undefined) updateData.avatar_emoji = avatar_emoji;
      if (theme_color !== undefined) updateData.theme_color = theme_color;
      if (birth_date !== undefined) updateData.birth_date = birth_date;
      if (grade_level !== undefined) updateData.grade_level = grade_level;
      if (permissions !== undefined) updateData.permissions = permissions;
      if (notification_preferences !== undefined)
        updateData.notification_preferences = notification_preferences;
      if (is_active !== undefined) updateData.is_active = is_active;

      const { data: profile, error } = await supabaseAdmin
        .from('child_profiles')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'child_profile_updated',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { profileId: id },
      });

      res.status(200).json({
        message: 'Child profile updated successfully',
        profile,
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update child profile' });
    }

    return;
  })
);

/**
 * DELETE /api/child-profiles/:id
 * Delete child profile
 */
router.delete(
  '/:id',
  validateParams([rules.uuid('id')]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;

    try {
      // Verify profile ownership
      const { data: existingProfile } = await supabaseAdmin
        .from('child_profiles')
        .select('*')
        .eq('id', id)
        .eq('parent_user_id', userId)
        .single();

      if (!existingProfile) {
        return res
          .status(404)
          .json({ error: 'PROFILE_NOT_FOUND', message: 'Child profile not found' });
      }

      const { error } = await supabaseAdmin.from('child_profiles').delete().eq('id', id);

      if (error) {
        return res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'child_profile_deleted',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { profileId: id },
      });

      res.status(200).json({
        message: 'Child profile deleted successfully',
      });
    } catch (error) {
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete child profile' });
    }

    return;
  })
);

export default router;
