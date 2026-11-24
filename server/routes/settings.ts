/**
 * Settings Routes
 *
 * User settings and preferences management.
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();

// Schemas
const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  language: z.enum(['es', 'en', 'pt']).optional(),
  notifications: z
    .object({
      email: z.boolean().optional(),
      connectivity: z.boolean().optional(),
      screenTime: z.boolean().optional(),
    })
    .optional(),
});

const updatePasswordSchema = z
  .object({
    currentPassword: z.string().min(8),
    newPassword: z.string().min(8).max(100),
    confirmPassword: z.string().min(8),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

// GET /api/settings - Get user settings
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Get user profile from Supabase
    const { data: user, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get user preferences
    const { data: preferences } = await supabaseAdmin
      .from('user_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();

    return res.json({
      profile: {
        displayName: user.display_name,
        email: user.email,
        avatarUrl: user.avatar_url,
      },
      preferences: preferences || {
        language: 'es',
        notifications: {
          email: true,
          connectivity: true,
          screenTime: true,
        },
      },
    });
  } catch (error) {
    console.error('Error getting settings:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings/profile - Update user profile
router.put('/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const validatedData = updateProfileSchema.parse(req.body);

    // Update user profile
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({
        display_name: validatedData.displayName,
        email: validatedData.email,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (updateError) {
      return res.status(400).json({ error: updateError.message });
    }

    // Update preferences if provided
    if (validatedData.language || validatedData.notifications) {
      const { error: prefError } = await supabaseAdmin.from('user_preferences').upsert({
        user_id: userId,
        language: validatedData.language,
        notifications: validatedData.notifications,
        updated_at: new Date().toISOString(),
      });

      if (prefError) {
        console.error('Error updating preferences:', prefError);
      }
    }

    return res.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues });
    }
    console.error('Error updating profile:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings/password - Update user password
router.put('/password', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const validatedData = updatePasswordSchema.parse(req.body);

    // Update password via Supabase Auth (admin API — no requiere sesión de
    // usuario en el cliente; updateUser() sobre supabaseAdmin usaría la sesión
    // del último login y podría tocar al usuario equivocado).
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: validatedData.newPassword,
    });

    if (updateError) {
      return res.status(400).json({ error: updateError.message });
    }

    return res.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.issues });
    }
    console.error('Error updating password:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
