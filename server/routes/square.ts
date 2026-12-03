/**
 * Square Routes — API del motor de conformidad (Escuadra).
 *
 * Montado en /api/v1/square. Misma auth dual que /api/v1/compass:
 *  1. Usuario admin (JWT Supabase + rol admin/owner/super_admin).
 *  2. Service key `x-sidecar-key` == SIDECAR_API_KEY — para agentes del
 *     swarm. Scope reducido: solo GET + POST /sweep.
 *
 * La escuadra es READ-ONLY: no hay mutations (no modes, no actions).
 *
 *   GET  /state            → último SquareState (o sweep si >60s)
 *   POST /sweep            → fuerza un sweep fresco
 *   GET  /checks/:id       → corre UN check puntual (sin persistir)
 *   GET  /history?limit=N  → serie temporal de sweeps
 *   GET  /alerts?limit=N&severity=&kind= → eventos de alertas (diff de
 *                            findings entre sweeps → alerts.jsonl)
 *   POST /refresh          → regenera los reportes stale vía producers
 *                            (admin-only — el service key no tiene scope)
 */

import { Router, Request, Response, NextFunction } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { requireAdmin } from '../middleware/adminAuth.js';
import { authenticateUser, extractJWT } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import {
  getHistory,
  getStateOrSweep,
  runSingleCheck,
  runSweep,
} from '../services/square/engine.js';
import { refreshReports } from '../services/square/producers.js';
import { getAlerts, recentCriticalCount } from '../services/square/alerts.js';
import { findCheck } from '../services/square/checks.js';
import logger from '../services/logger.js';

const router = Router();

// Mismo patrón que compassAuth: instancias creadas una vez.
const extractJWTmw = extractJWT();
const authenticateUserMw = authenticateUser();

function isServiceKey(req: Request): boolean {
  const expected = process.env.SIDECAR_API_KEY?.trim();
  const key = req.headers['x-sidecar-key'];
  if (!expected || typeof key !== 'string' || key.length === 0) return false;
  // Hash primero → timingSafeEqual siempre compara 32 bytes.
  const a = createHash('sha256').update(key).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function serviceScopeOk(req: Request): boolean {
  if (req.method === 'GET') return true;
  return req.method === 'POST' && req.path === '/sweep';
}

function squareAuth(req: Request, res: Response, next: NextFunction): void {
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

// Mismo patrón que compass: el router se monta sin middleware en loader.ts
// y squareAuth decide JWT admin vs service key.
router.use(squareAuth);

router.get('/state', async (_req: Request, res: Response) => {
  try {
    const state = await getStateOrSweep();
    res.json(state);
  } catch (error) {
    logger.error('square state failed', { error });
    res.status(503).json({ error: 'Square state unavailable', detail: String(error) });
  }
});

router.post('/sweep', async (_req: Request, res: Response) => {
  try {
    const state = await runSweep();
    res.json(state);
  } catch (error) {
    logger.error('square sweep failed', { error });
    res.status(503).json({ error: 'Square sweep failed', detail: String(error) });
  }
});

router.get('/checks/:id', async (req: Request, res: Response) => {
  try {
    const check = await runSingleCheck(String(req.params.id));
    if (!check) return res.status(404).json({ error: 'check not found' });
    res.json(check);
  } catch (error) {
    logger.error('square check failed', { error });
    res.status(503).json({ error: 'Check failed', detail: String(error) });
  }
  return;
});

router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as { checks?: unknown; include_heavy?: unknown };
    const checks = Array.isArray(body.checks)
      ? body.checks.map(String).filter((id) => findCheck(id))
      : undefined;
    if (Array.isArray(body.checks) && checks?.length === 0) {
      return res.status(400).json({ error: 'no valid check ids with producers' });
    }
    const results = await refreshReports({
      checks,
      includeHeavy: body.include_heavy === true,
    });
    // Re-sweep para que el state refleje los reportes recién escritos
    // (los producers de tipo agent son async — su efecto llega en el
    // próximo sweep; se reporta honestamente como 'dispatched').
    const state = await runSweep().catch(() => null);
    res.json({ results, state });
  } catch (error) {
    logger.error('square refresh failed', { error });
    res.status(503).json({ error: 'Square refresh failed', detail: String(error) });
  }
  return;
});

router.get('/alerts', (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? '50'), 10) || 50, 500);
    const severity = typeof req.query.severity === 'string' ? req.query.severity : undefined;
    const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
    const alerts = getAlerts({
      limit,
      severity: severity === 'warning' || severity === 'critical' ? severity : undefined,
      kind:
        kind === 'critical_finding' || kind === 'squareness_drop' || kind === 'status_worsened'
          ? kind
          : undefined,
    });
    res.json({
      alerts,
      count: alerts.length,
      critical_last_24h: recentCriticalCount(24),
    });
  } catch (error) {
    logger.error('square alerts failed', { error });
    res.status(500).json({ error: 'Alerts unavailable' });
  }
  return;
});

router.get('/history', (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? '100'), 10) || 100, 500);
    res.json({ points: getHistory(limit) });
  } catch (error) {
    logger.error('square history failed', { error });
    res.status(500).json({ error: 'History unavailable' });
  }
  return;
});

export default router;
