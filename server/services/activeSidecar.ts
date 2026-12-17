/**
 * Resolución del slot ACTIVO del rust-autonomous-sidecar (blue-green).
 *
 * rebuild-sidecar.mjs promueve slots escribiendo
 * `.local-runtime/subagent-active.json`:
 *   { "active": { "rust-autonomous-sidecar": "http://127.0.0.1:9084" } }
 *
 * Los consumidores que hardcodeaban `RUST_AUTONOMOUS_SIDECAR_URL` (:8084)
 * seguían pegándole al slot STANDBY (silent: events consumer off, stats
 * sin autosave/restore) después de cada flip — las métricas del panel y
 * las ejecuciones quedaban invisibles para el predictor.
 *
 * Esta función lee el archivo por mtime (cache barato) en cada llamada:
 * el flip de tráfico no requiere reiniciar Express. Fallback: env → :8084.
 */

import fs from 'fs';
import path from 'path';

const ACTIVE_ROUTES_PATH = path.resolve(
  process.cwd().endsWith('server') ? path.join(process.cwd(), '..') : process.cwd(),
  '.local-runtime',
  'subagent-active.json'
);

const AUTONOMOUS_KEY = 'rust-autonomous-sidecar';
const FALLBACK_URL = 'http://127.0.0.1:8084';

let cache: { mtimeMs: number; url?: string } | null = null;

function normalize(url: string): string {
  return url.trim().replace(/\/$/, '');
}

/** URL del slot activo, o undefined si no hay switch registrado. */
export function getActiveAutonomousSidecarUrl(): string | undefined {
  try {
    const stat = fs.statSync(ACTIVE_ROUTES_PATH);
    if (cache && cache.mtimeMs === stat.mtimeMs) {
      return cache.url;
    }
    const parsed = JSON.parse(fs.readFileSync(ACTIVE_ROUTES_PATH, 'utf8'));
    const raw = parsed?.active?.[AUTONOMOUS_KEY];
    const url = typeof raw === 'string' ? normalize(raw) : undefined;
    cache = { mtimeMs: stat.mtimeMs, url };
    return url;
  } catch {
    return undefined;
  }
}

/**
 * URL a usar para hablar con el autonomous sidecar AHORA:
 * slot activo (blue-green) → env RUST_AUTONOMOUS_SIDECAR_URL → :8084.
 * Llamar por request — nunca cachear el resultado en module scope.
 */
export function resolveAutonomousSidecarUrl(): string {
  const active = getActiveAutonomousSidecarUrl();
  if (active) return active;
  const env = process.env.RUST_AUTONOMOUS_SIDECAR_URL?.trim();
  return env ? normalize(env) : FALLBACK_URL;
}
