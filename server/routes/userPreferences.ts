import { Router, type Response } from 'express';
import { z } from 'zod';
import { authenticateUser, type AuthenticatedRequest } from '../middleware/auth';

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

const prefsStore = new Map<string, UserPreferences>();

router.get('/', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const prefs = prefsStore.get(userId) ?? DEFAULT_PREFS;
  return res.json(prefs);
});

router.put('/', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const parsed = preferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'INVALID_PREFERENCES', details: parsed.error.flatten() });
  }

  prefsStore.set(userId, parsed.data);
  return res.json(parsed.data);
});

export default router;
