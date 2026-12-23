/**
 * Env Signals — señales externas → env_beliefs (Mind Model Fase 1.6).
 *
 * Spec: docs/MIND_MODEL.md §4.3 · catálogo: docs/EXTERNAL_SIGNALS_SOURCES.md
 *
 * Público (sin auth — datos públicos por definición, pero solo lectura):
 *  - GET /sources            registro de fuentes (.harness/external-sources.json)
 *  - GET /beliefs[?domain=]  creencias sobre el entorno verificadas
 *
 * Admin (requireAdmin):
 *  - POST /run               dispara el pipeline {limit?, extract?, sourceIds?}
 *  - GET  /snapshots/:sourceId  últimos snapshots de una fuente (evidencia)
 */

import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { loadRegistry, dueSources, runPipeline, listBeliefs } from '../services/envSignals.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();

router.get('/sources', async (_req: Request, res: Response) => {
  try {
    const reg = loadRegistry();
    const due = await dueSources().catch(() => [] as { id: string }[]);
    const dueIds = new Set(due.map((s) => s.id));
    res.json({
      generated_from: reg.generated_from,
      generated_at: reg.generated_at,
      count: reg.count,
      due_count: due.length,
      sources: reg.sources.map((s) => ({ ...s, due: dueIds.has(s.id) })),
    });
  } catch (err) {
    logger.error('[envSignals] sources falló', { error: (err as Error).message });
    res.status(500).json({ error: 'registry_unavailable' });
  }
});

router.get('/beliefs', async (req: Request, res: Response) => {
  try {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    const limit = Math.min(Number(req.query.limit ?? 100) || 100, 500);
    res.json({ beliefs: await listBeliefs(domain, limit) });
  } catch (err) {
    logger.error('[envSignals] beliefs falló', { error: (err as Error).message });
    res.status(500).json({ error: 'query_failed' });
  }
});

router.post('/run', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { limit, extract, sourceIds } = req.body ?? {};
    const result = await runPipeline({
      limit: typeof limit === 'number' ? Math.min(Math.max(limit, 1), 50) : undefined,
      extract: extract === true,
      sourceIds: Array.isArray(sourceIds)
        ? sourceIds.filter((s) => typeof s === 'string')
        : undefined,
    });
    res.json(result);
  } catch (err) {
    logger.error('[envSignals] run falló', { error: (err as Error).message });
    res.status(500).json({ error: 'pipeline_failed' });
  }
});

router.get('/snapshots/:sourceId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const limit = Math.min(Number(req.query.limit ?? 10) || 10, 50);
    const { data, error } = await supabaseAdmin
      .from('external_signal_snapshots')
      .select('id, source_id, url, http_status, body_sha256, fetched_at, fetch_ms, error')
      .eq('source_id', req.params.sourceId)
      .order('fetched_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    res.json({ snapshots: data ?? [] });
  } catch (err) {
    logger.error('[envSignals] snapshots falló', { error: (err as Error).message });
    res.status(500).json({ error: 'query_failed' });
  }
});

export default router;
