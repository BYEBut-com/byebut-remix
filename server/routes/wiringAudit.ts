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

import { Router, Request, Response } from 'express';
import { runWiringAuditCached, type AuditReport } from '../services/wiringAuditShared.js';
import logger from '../services/logger.js';

const router = Router();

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
