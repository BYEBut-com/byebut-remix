/**
 * User Profile Routes
 *
 * Purpose:
 * - Update user profile information
 * - Handle onboarding data (company name, industry, etc.)
 * - Manage user preferences and settings
 *
 * Requirements: FASE 2 - Simplified registration with post-registration onboarding
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin, verifySupabaseToken } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import type { AuditLogEntry } from '../services/auditLogger.js';

const router = express.Router();

/**
 * PUT /api/user/profile
 * Update user profile information
 */
router.put(
  '/profile',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    const {
      company_name,
      industry,
      company_size,
      user_type,
      onboarding_completed,
      onboarding_data,
      display_name,
    } = req.body;

    try {
      // Update user metadata in Supabase Auth.
      // OJO: updateUserById REEMPLAZA user_metadata entero (no mergea) — hay
      // que traer el actual y mergear o un PUT parcial borra user_type,
      // account_type, displayName, country, etc.
      const { data: existing, error: getError } =
        await supabaseAdmin.auth.admin.getUserById(userId);
      if (getError || !existing?.user) {
        return res.status(404).json({
          success: false,
          error: 'User not found',
        });
      }
      const existingMetadata = (existing.user.user_metadata ?? {}) as Record<string, unknown>;

      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        user_metadata: {
          ...existingMetadata,
          ...(company_name && { company_name }),
          ...(industry && { industry }),
          ...(company_size && { company_size }),
          ...(user_type && { user_type, account_type: user_type }),
          ...(onboarding_completed !== undefined && { onboarding_completed }),
          ...(onboarding_data !== undefined && { onboarding_data }),
          ...(display_name && { display_name, displayName: display_name }),
        },
      });

      if (authError) {
        console.error('[UserProfile] Error updating auth metadata:', authError);
        return res.status(500).json({
          success: false,
          error: 'Failed to update profile',
        });
      }

      // Also update in users table if it exists
      const { error: dbError } = await supabaseAdmin
        .from('profiles')
        .update({
          ...(company_name && { company_name }),
          ...(industry && { industry }),
          ...(company_size && { company_size }),
          ...(user_type && { user_type }),
          ...(onboarding_completed !== undefined && { onboarding_completed }),
          ...(display_name && { display_name }),
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (dbError) {
        console.warn('[UserProfile] Users table update failed (may not exist):', dbError.message);
      }

      // Audit log
      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'profile_updated',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: {
          fields_updated: Object.keys(req.body),
        },
      });

      res.json({
        success: true,
        message: 'Profile updated successfully',
      });
    } catch (error: any) {
      console.error('[UserProfile] Error updating profile:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to update profile',
      });
    }

    return;
  })
);

/**
 * GET /api/user/profile
 * Get user profile information
 */
router.get(
  '/profile',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    try {
      // Get user from Supabase Auth
      const {
        data: { user },
        error: authError,
      } = await supabaseAdmin.auth.admin.getUserById(userId);

      if (authError || !user) {
        return res.status(404).json({
          success: false,
          error: 'User not found',
        });
      }

      // Also try to get from users table
      const { data: dbUser, error: dbError } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      const metadata = user.user_metadata || {};
      const dbData = dbError ? {} : dbUser;

      res.json({
        success: true,
        data: {
          id: user.id,
          email: user.email,
          display_name: metadata.display_name || dbData.display_name,
          company_name: metadata.company_name || dbData.company_name,
          industry: metadata.industry || dbData.industry,
          company_size: metadata.company_size || dbData.company_size,
          user_type: metadata.user_type || dbData.user_type,
          onboarding_completed:
            metadata.onboarding_completed || dbData.onboarding_completed || false,
          onboarding_data: metadata.onboarding_data ?? null,
          created_at: user.created_at,
          updated_at: user.updated_at,
        },
      });
    } catch (error: any) {
      console.error('[UserProfile] Error getting profile:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get profile',
      });
    }

    return;
  })
);

/**
 * GET /api/user/onboarding-status
 * Check if user needs onboarding
 */
router.get(
  '/onboarding-status',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
      });
    }

    try {
      const {
        data: { user },
        error,
      } = await supabaseAdmin.auth.admin.getUserById(userId);

      if (error || !user) {
        return res.status(404).json({
          success: false,
          error: 'User not found',
        });
      }

      const metadata = user.user_metadata || {};
      const user_type = metadata.user_type;
      const onboarding_completed = metadata.onboarding_completed || false;

      // Determine if onboarding is needed
      const needsOnboarding = user_type && user_type !== 'family' && !onboarding_completed;

      res.json({
        success: true,
        data: {
          needs_onboarding: needsOnboarding,
          user_type: user_type,
          onboarding_completed: onboarding_completed,
        },
      });
    } catch (error: any) {
      console.error('[UserProfile] Error checking onboarding status:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to check onboarding status',
      });
    }

    return;
  })
);

export default router;
