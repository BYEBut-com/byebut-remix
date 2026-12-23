/**
 * Mind Model — actor_beliefs (Fase 1/1.5 del Mind Model).
 *
 * Spec: docs/MIND_MODEL.md · Agente: PsiqueAgent (/api/v1/subagents/*).
 *
 * Público (datos internos del operador — lectura libre en dev, prod
 * conviene admin; por ahora abierto como env-signals/beliefs):
 *  - GET /beliefs[?actor_type=&actor_key=&limit=]
 *
 * Admin (requireAdmin):
 *  - POST /run   {days?, maxSessions?, actors?, agentKey?} — destila
 *                event stream → actor_beliefs (cap diario LLM).
 *  - GET  /status — cobertura: sesiones leídas, beliefs por actor.
 */

import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { runMindModelScan, listActorBeliefs, readSessionDigests } from '../services/mindModel.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();

router.get('/beliefs', async (req: Request, res: Response) => {
  try {
    const beliefs = await listActorBeliefs({
      actorType: typeof req.query.actor_type === 'string' ? req.query.actor_type : undefined,
      actorKey: typeof req.query.actor_key === 'string' ? req.query.actor_key : undefined,
      limit: Number(req.query.limit ?? 100) || 100,
    });
    res.json({ beliefs });
  } catch (err) {
    logger.error('[mindModel] beliefs falló', { error: (err as Error).message });
    res.status(500).json({ error: 'query_failed' });
  }
});

router.post('/run', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { days, maxSessions, actors, agentKey } = req.body ?? {};
    const result = await runMindModelScan({
      days: typeof days === 'number' ? days : undefined,
      maxSessions: typeof maxSessions === 'number' ? maxSessions : undefined,
      actors: Array.isArray(actors)
        ? actors.filter((a) => a === 'operator' || a === 'agent')
        : undefined,
      agentKey: typeof agentKey === 'string' ? agentKey : undefined,
    });
    res.json(result);
  } catch (err) {
    logger.error('[mindModel] run falló', { error: (err as Error).message });
    res.status(500).json({ error: 'scan_failed' });
  }
});

router.get('/status', async (_req: Request, res: Response) => {
  try {
    const sessions = readSessionDigests({ days: 1, maxSessions: 40 });
    const { data: beliefs } = await supabaseAdmin
      .from('actor_beliefs')
      .select('actor_type, actor_key')
      .limit(1000);
    const byActor = new Map<string, number>();
    for (const b of beliefs ?? []) {
      const k = `${b.actor_type}:${b.actor_key}`;
      byActor.set(k, (byActor.get(k) ?? 0) + 1);
    }
    res.json({
      sessions_recent: sessions.length,
      beliefs_total: beliefs?.length ?? 0,
      by_actor: Object.fromEntries(byActor),
    });
  } catch (err) {
    logger.error('[mindModel] status falló', { error: (err as Error).message });
    res.status(500).json({ error: 'status_failed' });
  }
});

export default router;
