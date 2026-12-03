/**
 * Wiring Audit compartido — runner del audit estático con caché.
 *
 * Extraído de routes/wiringAudit.ts para que el Compass pueda consumir
 * el MISMO reporte (y el mismo caché de 10min) sin duplicar el spawn.
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import logger from './logger.js';

export interface AuditReport {
  generated_at: string;
  summary: Record<string, number>;
  [key: string]: unknown;
}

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

let cache: { at: number; report: AuditReport } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000;
let running: Promise<AuditReport> | null = null;

/**
 * Corre el audit (o devuelve el caché si tiene <10min).
 * `force` ignora el caché. Lanza si el script no existe o falla.
 */
export async function runWiringAuditCached(force = false): Promise<AuditReport> {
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
      windowsHide: true,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      running = null;
      reject(e);
    });
    child.on('close', (code) => {
      running = null;
      if (code !== 0) {
        // Stale-while-revalidate: si la corrida fresca falla pero hay un
        // reporte cacheado (aunque vencido), servirlo en vez de propagar
        // el error — un audit de hace >10min sigue siendo útil y evita
        // que WiringAuditAgent registre failures por timeouts del spawn.
        if (cache) {
          logger.warn('wiring-audit rerun failed, serving stale cache', {
            error: `audit exit ${code}: ${err.slice(0, 200)}`,
            cache_age_ms: Date.now() - cache.at,
          });
          return resolve(cache.report);
        }
        return reject(new Error(`audit exit ${code}: ${err.slice(0, 500)}`));
      }
      try {
        const report = JSON.parse(out) as AuditReport;
        cache = { at: Date.now(), report };
        resolve(report);
      } catch (e) {
        if (cache) {
          logger.warn('wiring-audit JSON parse failed, serving stale cache', {
            error: (e as Error).message,
            cache_age_ms: Date.now() - cache.at,
          });
          return resolve(cache.report);
        }
        reject(new Error(`audit JSON parse failed: ${(e as Error).message}`));
      }
    });
  });

  return running;
}
