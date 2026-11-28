/**
 * Speculative Execution Routes — la pistola de portales, versión real.
 *
 * POST /api/v1/speculative/execute — fan-out de N candidatos al swarm
 * (:8084 /api/v1/subagents/execute), medición wall-clock real y collapse
 * al ganador. Los perdedores se podan (efímeros) salvo keep_loser_outputs.
 *
 * Es la diferencia con /api/v1/quantum/speculative/*: aquellos endpoints
 * manipulan estados JSON con métricas estimadas; este ejecuta agentes
 * reales y mide resultados reales.
 *
 * Auth: GETs autenticados (vía loader); POST exige admin — cada run gasta
 * N ejecuciones de agentes del swarm.
 */

import { Router, type Request, type Response } from 'express';
import axios from 'axios';
import { z } from 'zod';
import crypto from 'crypto';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { logger } from '../services/logger.js';
import {
  executeSpeculative,
  getRun,
  listRuns,
  type SpeculativeRequest,
} from '../services/speculativeExecutor.js';

const router = Router();

const CandidateSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  agent_name: z.string().min(1).max(120).optional(),
  task_type: z.string().min(1).max(120).optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
});

const ExecuteSchema = z.object({
  task_type: z.string().min(1).max(120).optional(),
  agent_name: z.string().min(1).max(120).optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
  candidates: z.array(CandidateSchema).min(2).max(8),
  collapse: z.enum(['fastest', 'best']).optional(),
  judge: z.enum(['heuristic', 'llm']).optional(),
  timeout_ms: z.number().int().min(1000).max(600_000).optional(),
  keep_loser_outputs: z.boolean().optional(),
});

function requestId(req: Request): string {
  return (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
}

// POST /execute — fan-out especulativo real. Admin only (gasta cómputo swarm).
router.post(
  '/execute',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const rid = requestId(req);
    const parsed = ExecuteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    }
    try {
      const run = await executeSpeculative(parsed.data as SpeculativeRequest);
      logger.info('SPECULATIVE_RUN_COLLAPSED', {
        request_id: rid,
        run_id: run.run_id,
        status: run.status,
        candidates: run.candidates_count,
        speedup: run.metrics.measured_speedup,
      });
      return res.status(run.status === 'collapsed' ? 200 : 502).json({
        request_id: rid,
        ...run,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.startsWith('SPECULATIVE_')) {
        return res.status(400).json({ error: message, request_id: rid });
      }
      logger.error('SPECULATIVE_EXECUTE_ERROR', { request_id: rid, error: message });
      return res.status(500).json({ error: 'SPECULATIVE_EXECUTE_FAILED', request_id: rid });
    }
  })
);

// GET /runs — histórico de runs: memoria (ring 25) + .agents/data/
// speculative_runs.jsonl (hasta 500 runs persistidos, sobrevive reinicios).
router.get(
  '/runs',
  asyncHandler(async (_req: Request, res: Response) => {
    return res.json({ runs: listRuns() });
  })
);

// GET /runs/:id — un run completo con todas sus ramas (memoria o disco).
router.get(
  '/runs/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const run = getRun(String(req.params.id));
    if (!run) {
      return res.status(404).json({ error: 'RUN_NOT_FOUND', run_id: req.params.id });
    }
    return res.json(run);
  })
);

// GET /agents — catálogo de agentes del swarm para armar candidatos.
router.get(
  '/agents',
  asyncHandler(async (_req: Request, res: Response) => {
    const rid = requestId(_req);
    const base = (
      process.env.RUST_AUTONOMOUS_SIDECAR_URL?.trim() || 'http://127.0.0.1:8084'
    ).replace(/\/+$/, '');
    const key = process.env.SIDECAR_API_KEY?.trim();
    try {
      const response = await axios.get(`${base}/api/v1/autonomous/agents`, {
        timeout: 10000,
        headers: key ? { 'x-sidecar-key': key } : {},
      });
      return res.status(response.status).json(response.data);
    } catch (err) {
      logger.warn('SPECULATIVE_AGENTS_UNAVAILABLE', { request_id: rid });
      return res.status(502).json({
        error: 'SUBAGENT_SIDECAR_UNAVAILABLE',
        request_id: rid,
      });
    }
  })
);

// GET /health
router.get('/health', (_req: Request, res: Response) => {
  res.json({
    service: 'speculative-execution',
    status: 'operational',
    engine: 'real_fanout_parallel_collapse',
    runs_held: listRuns().length,
  });
});

export default router;
