/**
 * Surgeon Routes — loop autónomo de cirugía de código (local, $0).
 *
 * POST /api/v1/surgeon/run       — { goal } → 202 { task_id } (async)
 * GET  /api/v1/surgeon/tasks/:id — estado/reporte de una task
 *
 * El loop corre en background: navegar → SEARCH/REPLACE → apply →
 * typecheck → repair → battery. Ver services/surgeonAgent.ts.
 */

import { Router, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { getSurgeonTask, runSurgeonTask } from '../services/surgeonAgent.js';
import { logger } from '../services/logger.js';

export const surgeonRouter = Router();

surgeonRouter.post('/run', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : '';
  if (goal.length < 10) {
    return res.status(400).json({
      error: 'VALIDATION',
      message: 'goal requerido (mínimo 10 caracteres). Describí el cambio en lenguaje natural.',
    });
  }

  const taskId = `sg-${randomUUID().slice(0, 8)}`;
  void runSurgeonTask(goal, taskId).catch((err) => {
    logger.error('[Surgeon] unhandled task error:', err);
  });

  return res.status(202).json({
    task_id: taskId,
    status_url: `/api/v1/surgeon/tasks/${taskId}`,
    message: 'Cirugía en curso. El loop puede tardar minutos (LLM local + typecheck).',
  });
});

surgeonRouter.get('/tasks/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const task = getSurgeonTask(id ?? '');
  if (!task) {
    return res.status(404).json({ error: 'NOT_FOUND', message: 'task no encontrada' });
  }
  return res.json({ task });
});

export default surgeonRouter;
