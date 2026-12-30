import { Router, type Response } from 'express';
import { z } from 'zod';
import { authenticateUser, type AuthenticatedRequest } from '../middleware/auth';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();

const preferencesSchema = z.object({
  storageMode: z.enum(['local', 'cloud', 'hybrid']).default('cloud'),
  ecoAlerts: z.boolean().default(true),
  weeklyDigest: z.boolean().default(false),
});

type UserPreferences = z.infer<typeof preferencesSchema>;

const DEFAULT_PREFS: UserPreferences = {
  storageMode: 'cloud',
  ecoAlerts: true,
  weeklyDigest: false,
};

function extractPreferences(notifications: unknown): UserPreferences {
  if (!notifications || typeof notifications !== 'object' || Array.isArray(notifications)) {
    return DEFAULT_PREFS;
  }
  const raw = notifications as Record<string, unknown>;
  const parsed = preferencesSchema.safeParse({
    storageMode: raw.storageMode,
    ecoAlerts: raw.ecoAlerts,
    weeklyDigest: raw.weeklyDigest,
  });
  return parsed.success ? parsed.data : DEFAULT_PREFS;
}

router.get('/', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const { data, error } = await supabaseAdmin
      .from('user_preferences')
      .select('notifications')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[userPreferences] Error reading preferences:', error);
      return res.status(500).json({ error: 'PREFERENCES_READ_FAILED' });
    }

    const prefs = extractPreferences(data?.notifications);
    return res.json(prefs);
  } catch (err) {
    console.error('[userPreferences] Unexpected error reading preferences:', err);
    return res.status(500).json({ error: 'PREFERENCES_READ_FAILED' });
  }
});

router.put('/', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'INVALID_PREFERENCES', details: parsed.error.flatten() });
  }

  try {
    const now = new Date().toISOString();
    const { data: existing, error: selectError } = await supabaseAdmin
      .from('user_preferences')
      .select('id, notifications')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (selectError) {
      console.error('[userPreferences] Error loading existing preferences:', selectError);
      return res.status(500).json({ error: 'PREFERENCES_WRITE_FAILED' });
    }

    const existingNotifications =
      existing?.notifications &&
      typeof existing.notifications === 'object' &&
      !Array.isArray(existing.notifications)
        ? (existing.notifications as Record<string, unknown>)
        : {};

    const mergedNotifications = {
      ...existingNotifications,
      storageMode: parsed.data.storageMode,
      ecoAlerts: parsed.data.ecoAlerts,
      weeklyDigest: parsed.data.weeklyDigest,
    };

    if (existing?.id) {
      const { error: updateError } = await supabaseAdmin
        .from('user_preferences')
        .update({ notifications: mergedNotifications, updated_at: now })
        .eq('id', existing.id)
        .eq('user_id', userId);

      if (updateError) {
        console.error('[userPreferences] Error updating preferences:', updateError);
        return res.status(500).json({ error: 'PREFERENCES_WRITE_FAILED' });
      }
    } else {
      const { error: insertError } = await supabaseAdmin.from('user_preferences').insert({
        user_id: userId,
        notifications: mergedNotifications,
        updated_at: now,
      });

      if (insertError) {
        console.error('[userPreferences] Error inserting preferences:', insertError);
        return res.status(500).json({ error: 'PREFERENCES_WRITE_FAILED' });
      }
    }

    return res.json(parsed.data);
  } catch (err) {
    console.error('[userPreferences] Unexpected error writing preferences:', err);
    return res.status(500).json({ error: 'PREFERENCES_WRITE_FAILED' });
  }
});

export default router;
