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
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import logger from '../services/logger.js';

const router = Router();

const HERE = path.dirname(fileURLToPath(import.meta.url));

async function findScript(): Promise<string | null> {
  const candidates = [
    path.resolve(process.cwd(), 'scripts/wiring-audit/audit-wiring.mjs'),
    path.resolve(process.cwd(), '..', 'scripts/wiring-audit/audit-wiring.mjs'),
    path.resolve(HERE, '..', '..', 'scripts', 'wiring-audit', 'audit-wiring.mjs'),
  ];
  for (const p of candidates) {
    try {
      await fs.promises.access(p);
      return p;
    } catch {
      // try next candidate
    }
  }
  return null;
}

interface AuditReport {
  generated_at: string;
  summary: Record<string, number>;
  [key: string]: unknown;
}

let cache: { at: number; report: AuditReport } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000;
let running: Promise<AuditReport> | null = null;

async function runAudit(force = false): Promise<AuditReport> {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.report;
  }
  if (running) return running;

  const script = await findScript();
  if (!script) {
    return Promise.reject(new Error('audit-wiring.mjs no encontrado'));
  }

  running = new Promise<AuditReport>((resolve, reject) => {
    const child = spawn(process.execPath, [script, '--json'], {
      cwd: path.resolve(script, '..', '..', '..'),
      timeout: 120_000,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => {
      running = null;
      if (code !== 0) return reject(new Error(`audit exit ${code}: ${err.slice(0, 500)}`));
      try {
        const report = JSON.parse(out) as AuditReport;
        cache = { at: Date.now(), report };
        resolve(report);
      } catch (e) {
        reject(new Error(`audit JSON parse failed: ${(e as Error).message}`));
      }
    });
  });

  return running;
}

function sectionOf(req: Request): string | null {
  const s = req.query.section;
  return typeof s === 'string' ? s : null;
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const report = await runAudit(false);
    const section = sectionOf(req);
    if (section && section in report) {
      return res.json({ generated_at: report.generated_at, section, data: report[section] });
    }
    res.json(report);
  } catch (error) {
    logger.error('wiring-audit failed', { error });
    res.status(503).json({ error: 'Wiring audit unavailable', detail: String(error) });
  }
});

router.get('/summary', async (_req: Request, res: Response) => {
  try {
    const report = await runAudit(false);
    res.json({ generated_at: report.generated_at, summary: report.summary });
  } catch (error) {
    logger.error('wiring-audit summary failed', { error });
    res.status(503).json({ error: 'Wiring audit unavailable', detail: String(error) });
  }
});

router.get('/run', async (req: Request, res: Response) => {
  try {
    const report = await runAudit(true);
    const section = sectionOf(req);
    if (section && section in report) {
      return res.json({ generated_at: report.generated_at, section, data: report[section] });
    }
    res.json(report);
  } catch (error) {
    logger.error('wiring-audit run failed', { error });
    res.status(503).json({ error: 'Wiring audit failed', detail: String(error) });
  }
});

export default router;
