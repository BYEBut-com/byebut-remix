/**
 * Wiring Audit Routes — detector de wiriado real.
 *
 * Ejecuta scripts/wiring-audit/audit-wiring.mjs (análisis estático sin
 * dependencias) y expone el reporte JSON. Cubre las 4 áreas:
 *   A) Express ↔ frontend (landing-next)
 *   B) Rutas Rust de sidecars ↔ proxies Express
 *   C) Ítems públicos Rust huérfanos (compilan, no se wirean)
 *   D) Variables de entorno referenciadas ↔ definidas
 *
 * GET /api/v1/wiring-audit          → último reporte cacheado (o corre si no hay)
 * GET /api/v1/wiring-audit/run      → fuerza corrida fresca (?section=env|proxy|frontend|orphans)
 * GET /api/v1/wiring-audit/summary  → solo el bloque summary
 */

import { Router, Request, Response, NextFunction } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { requireAdmin } from '../middleware/adminAuth.js';
import { authenticateUser, extractJWT } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { runWiringAuditCached, type AuditReport } from '../services/wiringAuditShared.js';
import logger from '../services/logger.js';

const router = Router();

// Auth dual (mismo patrón que compass.ts):
//  1. Service key `x-sidecar-key` == SIDECAR_API_KEY — para WiringAuditAgent
//     y otros agentes del swarm que delegan en este endpoint server-side.
//     Scope: solo GET (los 3 endpoints son lectura; /run fuerza un sweep
//     cacheado, no una mutation de estado).
//  2. JWT admin humano — path completo.
// El router se monta SIN requireAdmin en loader.ts — si el middleware viviera
// a nivel mount, el service key nunca llegaría al router (mismo bug que
// compassAuth documenta: CompassAgent recibía 401).
const extractJWTmw = extractJWT();
const authenticateUserMw = authenticateUser();

function isServiceKey(req: Request): boolean {
  const expected = process.env.SIDECAR_API_KEY?.trim();
  const key = req.headers['x-sidecar-key'];
  if (!expected || typeof key !== 'string' || key.length === 0) return false;
  const a = createHash('sha256').update(key).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function wiringAuditAuth(req: Request, res: Response, next: NextFunction): void {
  if (isServiceKey(req)) {
    if (req.method !== 'GET') {
      res.status(403).json({ error: 'service key scope: GET only' });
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

router.use(wiringAuditAuth);

function sectionOf(req: Request): string | null {
  const s = req.query.section;
  return typeof s === 'string' ? s : null;
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const report = await runWiringAuditCached(false);
    const section = sectionOf(req);
    if (section && section in report) {
      return res.json({ generated_at: report.generated_at, section, data: report[section] });
    }
    res.json(report);
  } catch (error) {
    logger.error('wiring-audit failed', { error });
    res.status(503).json({ error: 'Wiring audit unavailable', detail: String(error) });
  }

  return;
});

router.get('/summary', async (_req: Request, res: Response) => {
  try {
    const report = await runWiringAuditCached(false);
    res.json({ generated_at: report.generated_at, summary: report.summary });
  } catch (error) {
    logger.error('wiring-audit summary failed', { error });
    res.status(503).json({ error: 'Wiring audit unavailable', detail: String(error) });
  }
});

router.get('/run', async (req: Request, res: Response) => {
  try {
    const report = await runWiringAuditCached(true);
    const section = sectionOf(req);
    if (section && section in report) {
      return res.json({ generated_at: report.generated_at, section, data: report[section] });
    }
    res.json(report);
  } catch (error) {
    logger.error('wiring-audit run failed', { error });
    res.status(503).json({ error: 'Wiring audit failed', detail: String(error) });
  }

  return;
});

export default router;
