/**
 * Helper único de lectura con Gate de Frescura (consumer-side).
 *
 * Spec: freshness_loop_spec.md (2026-12-27)
 * Uso:
 *   import { readFreshJson, checkFreshness } from './read-fresh.mjs';
 *   const res = readFreshJson('.agents/data/compass/mode.json', { ttlHours: 24 });
 *   if (res.status !== 'fresh') { ... }
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';

/**
 * Evalúa la frescura de un objeto JSON parseado + mtime del archivo.
 * @param {object} data
 * @param {number} fallbackMtimeMs
 * @param {object} [opts]
 * @param {number} [opts.ttlHours=24]
 * @param {number} [opts.nowMs=Date.now()]
 * @returns {{ status: 'fresh'|'stale'|'degraded', updatedAt: string, ageHours: number, reason: string|null }}
 */
export function evaluateFreshness(data, fallbackMtimeMs, opts = {}) {
  const ttlHours = opts.ttlHours ?? data?.ttl_hours ?? 24;
  const nowMs = opts.nowMs ?? Date.now();

  const rawDate = data?.updated_at ?? data?.timestamp ?? data?.at ?? null;
  const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
  const effectiveMs = Number.isFinite(parsedMs) ? parsedMs : fallbackMtimeMs;
  const updatedAt = new Date(effectiveMs).toISOString();
  const ageHours = Math.max(0, (nowMs - effectiveMs) / 3_600_000);

  // Detectar estados degradados explícitos o errores acumulados (ej. curriculum/state.json)
  if (data && typeof data === 'object') {
    if (data.status === 'degraded' || data.status === 'error') {
      return {
        status: 'degraded',
        updatedAt,
        ageHours: Number(ageHours.toFixed(2)),
        reason: data.error_summary ?? `status=${data.status}`,
      };
    }
    if (Array.isArray(data.errors) && data.errors.length > 0 && data.answers_recorded === 0) {
      return {
        status: 'degraded',
        updatedAt,
        ageHours: Number(ageHours.toFixed(2)),
        reason: `${data.errors.length} errores con 0 respuestas (${String(data.errors[0]).slice(0, 80)})`,
      };
    }
  }

  if (ageHours > ttlHours) {
    return {
      status: 'stale',
      updatedAt,
      ageHours: Number(ageHours.toFixed(2)),
      reason: `age ${ageHours.toFixed(1)}h > ttl ${ttlHours}h`,
    };
  }

  return {
    status: 'fresh',
    updatedAt,
    ageHours: Number(ageHours.toFixed(2)),
    reason: null,
  };
}

/**
 * Lee un JSON con gate de frescura y acción opcional ante stale.
 * @param {string} filePath
 * @param {object} [opts]
 * @param {number} [opts.ttlHours=24]
 * @param {'warn'|'refresh'|'fail'} [opts.onStale='warn']
 * @param {string} [opts.refreshCmd]
 * @returns {{ status: 'fresh'|'stale'|'degraded'|'missing', data: any, updatedAt: string|null, ageHours: number|null, reason: string|null, refreshed: boolean }}
 */
export function readFreshJson(filePath, opts = {}) {
  const onStale = opts.onStale ?? 'warn';

  if (!existsSync(filePath)) {
    if (onStale === 'fail') {
      throw new Error(`[read-fresh] MISSING: ${filePath}`);
    }
    return { status: 'missing', data: null, updatedAt: null, ageHours: null, reason: 'file not found', refreshed: false };
  }

  const readOnce = () => {
    const stat = statSync(filePath);
    const raw = readFileSync(filePath, 'utf8');
    const data = JSON.parse(raw);
    const evalRes = evaluateFreshness(data, stat.mtimeMs, opts);
    return { ...evalRes, data, refreshed: false };
  };

  let result;
  try {
    result = readOnce();
  } catch (err) {
    if (onStale === 'fail') {
      throw new Error(`[read-fresh] PARSE_ERROR: ${filePath} (${err.message})`);
    }
    return { status: 'degraded', data: null, updatedAt: null, ageHours: null, reason: `parse error: ${err.message}`, refreshed: false };
  }

  if (result.status === 'stale' && onStale === 'refresh' && opts.refreshCmd) {
    try {
      execSync(opts.refreshCmd, { stdio: 'inherit', timeout: opts.refreshTimeoutMs ?? 60_000 });
      const after = readOnce();
      return { ...after, refreshed: true };
    } catch (err) {
      return { ...result, reason: `${result.reason}; refresh failed: ${err.message}` };
    }
  }

  if ((result.status === 'stale' || result.status === 'degraded') && onStale === 'fail') {
    throw new Error(`[read-fresh] ${result.status.toUpperCase()}: ${filePath} (${result.reason})`);
  }

  return result;
}

// CLI rápido: node scripts/lib/read-fresh.mjs <path> [ttlHours]
if (process.argv[1] && process.argv[1].endsWith('read-fresh.mjs') && process.argv[2]) {
  const target = process.argv[2];
  const ttlHours = process.argv[3] ? Number(process.argv[3]) : 24;
  const res = readFreshJson(target, { ttlHours });
  console.log(JSON.stringify({
    path: target,
    status: res.status,
    updatedAt: res.updatedAt,
    ageHours: res.ageHours,
    reason: res.reason,
    refreshed: res.refreshed,
  }, null, 2));
  process.exit(res.status === 'fresh' ? 0 : 1);
}
