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

import { Router, Request, Response, NextFunction } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { requireAdmin } from '../middleware/adminAuth.js';
import { authenticateUser, extractJWT } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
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

// Auth dual del compás:
//  1. Usuario admin (JWT Supabase + rol admin/owner/super_admin) — path
//     completo, incluidas mutations (mode, approve).
//  2. Service key `x-sidecar-key` == SIDECAR_API_KEY — para agentes del
//     swarm (CompassAgent y futuros) que necesitan leer estado y forzar
//     sweeps. Scope reducido: solo GET + POST /sweep; mutations quedan
//     reservadas al admin humano.
// extractJWT + authenticateUser se aplican SOLO en el path JWT —
// extractJWT montado a nivel router rechazaría el service key con 401
// antes de llegar acá (bug encontrado: CompassAgent recibía 401).
const extractJWTmw = extractJWT();
const authenticateUserMw = authenticateUser();

function isServiceKey(req: Request): boolean {
  const expected = process.env.SIDECAR_API_KEY?.trim();
  const key = req.headers['x-sidecar-key'];
  if (!expected || typeof key !== 'string' || key.length === 0) return false;
  // Hash primero → timingSafeEqual siempre compara 32 bytes (sin leak
  // de longitud del secreto).
  const a = createHash('sha256').update(key).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function serviceScopeOk(req: Request): boolean {
  if (req.method === 'GET') return true;
  return req.method === 'POST' && req.path === '/sweep';
}

function compassAuth(req: Request, res: Response, next: NextFunction): void {
  if (isServiceKey(req)) {
    if (!serviceScopeOk(req)) {
      res.status(403).json({ error: 'service key scope: GET + POST /sweep only' });
      return;
    }
    (req as AuthenticatedRequest).user = {
      id: 'byebut-sidecar',
      email: '',
      aud: 'service',
      role: 'service',
      app_metadata: { role: 'service' },
    };
    next();
    return;
  }
  extractJWTmw(req as AuthenticatedRequest, res, () => {
    authenticateUserMw(req as AuthenticatedRequest, res, (err?: unknown) => {
      if (err) return next(err as Error);
      requireAdmin(req, res, next);
    });
  });
}

// El router se monta sin middleware en loader.ts — compassAuth decide:
// service key (scope reducido) o extractJWT→authenticateUser→requireAdmin.
router.use(compassAuth);

router.get('/state', async (req: Request, res: Response) => {
  try {
    // ?force=1 → sweep fresco ignorando el cache de 60s del state.
    const state = await getStateOrSweep(req.query.force === '1');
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
