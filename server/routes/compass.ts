/**
 * Compass Routes — API del motor de navegación estratégica.
 *
 * Montado en /api/v1/compass (admin-only, mismo gate que /api/v1/system).
 *
 *   GET  /state            → último CompassState (o sweep si >60s)
 *   POST /sweep            → fuerza un sweep fresco
 *   GET  /network          → NetworkSnapshot crudo (data plane)
 *   GET  /history?limit=N  → serie temporal de sweeps
 *   GET  /actions          → ledger de acciones
 *   POST /actions/:id/approve → ejecuta una acción pending_approval
 *   POST /mode             → cambia el modo (observe|recommend|propose|act)
 *   GET  /mode             → modo actual
 */

import { Router, Request, Response } from 'express';
import { requireAdmin } from '../middleware/adminAuth.js';
import {
  approveAction,
  getActions,
  getHistory,
  getLatestState,
  getModeOverride,
  getStateOrSweep,
  runSweep,
  setMode,
} from '../services/compass/engine.js';
import { getNetworkSnapshot } from '../services/compass/network.js';
import { compassMode } from '../services/compass/actions.js';
import logger from '../services/logger.js';

const router = Router();

// Todo el surface del compás es interno — auth la hizo el mount
// (extractJWT + authenticateUser); acá exigimos rol admin.
router.use(requireAdmin);

router.get('/state', async (_req: Request, res: Response) => {
  try {
    const state = await getStateOrSweep();
    res.json(state);
  } catch (error) {
    logger.error('compass state failed', { error });
    res.status(503).json({ error: 'Compass state unavailable', detail: String(error) });
  }
});

router.post('/sweep', async (req: Request, res: Response) => {
  try {
    const state = await runSweep(true);
    res.json(state);
  } catch (error) {
    logger.error('compass sweep failed', { error });
    res.status(503).json({ error: 'Compass sweep failed', detail: String(error) });
  }
});

router.get('/network', async (req: Request, res: Response) => {
  try {
    const snap = await getNetworkSnapshot(req.query.force === '1');
    res.json(snap);
  } catch (error) {
    logger.error('compass network failed', { error });
    res.status(503).json({ error: 'Network snapshot failed', detail: String(error) });
  }
});

router.get('/history', (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? '100'), 10) || 100, 1000);
    res.json({ points: getHistory(limit) });
  } catch (error) {
    logger.error('compass history failed', { error });
    res.status(500).json({ error: 'History unavailable' });
  }
  return;
});

router.get('/actions', (_req: Request, res: Response) => {
  res.json({ actions: getActions() });
  return;
});

router.post('/actions/:id/approve', async (req: Request, res: Response) => {
  try {
    const updated = await approveAction(String(req.params.id));
    if (!updated) return res.status(404).json({ error: 'action not found' });
    res.json(updated);
  } catch (error) {
    logger.error('compass approve failed', { error });
    res.status(500).json({ error: 'Approve failed', detail: String(error) });
  }
  return;
});

router.get('/mode', (_req: Request, res: Response) => {
  res.json({ mode: compassMode(), override: getModeOverride() });
  return;
});

router.post('/mode', (req: Request, res: Response) => {
  const mode = String(req.body?.mode ?? '').toLowerCase();
  if (!['observe', 'recommend', 'propose', 'act'].includes(mode)) {
    return res.status(400).json({ error: 'mode must be observe|recommend|propose|act' });
  }
  setMode(mode as 'observe' | 'recommend' | 'propose' | 'act');
  res.json({ mode, note: 'efectivo en el próximo sweep' });
  return;
});

export default router;
