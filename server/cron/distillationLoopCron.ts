/**
 * ByeBut Backend - Distillation Loop Cron Job
 *
 * Ejecuta el loop de distillation de conocimiento público (harvest + gate + promote)
 * en cadencia programada. Wireado a la infraestructura de monitoreo (Square, Compass).
 *
 * Estrategia:
 * - Harvest: cosecha metadata pública de múltiples fuentes (arXiv, RSS, npm, GitHub, etc.)
 * - Gate: aplica scoring de calidad (relevancia, credibilidad, recencia, densidad técnica, verificabilidad, licencia)
 * - Promote: escribe registros promovidos a la battery canónica (distilled_*.jsonl)
 * - Producer: genera métricas para la Escuadra (distill-loop.json)
 *
 * Env vars:
 *   BYEBUT_DISTILL_LOOP_ENABLED=false desactiva el cron
 *   BYEBUT_DISTILL_INTERVAL_HOURS=12 (default: cada 12 horas)
 *   BYEBUT_DISTILL_DOMAINS=all (default: todos los 14 dominios; comma-separated para subset)
 *
 * Wireado:
 *   - Square check 'distill_loop' lee reports/distill-loop.json
 *   - Compass puede usar las métricas para forecast de calidad de conocimiento
 */

import nodeCron, { type ScheduledTask } from 'node-cron';
import { logger } from '../services/logger.js';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { repoRoot } from '../services/batteryStats.js';

const ENABLED = process.env.BYEBUT_DISTILL_LOOP_ENABLED !== 'false';
const INTERVAL_HOURS = parseInt(process.env.BYEBUT_DISTILL_INTERVAL_HOURS || '12', 10);
const DOMAINS = process.env.BYEBUT_DISTILL_DOMAINS || 'all';

// Validar intervalo (mínimo 1 hora)
const interval = Math.max(1, INTERVAL_HOURS);
const cronPattern = `0 */${interval} * * *`; // Cada N horas en la hora 0

/**
 * Ejecuta el harvest de Zona 1 (metadata pública)
 */
async function runHarvest(): Promise<{
  success: boolean;
  duration_ms: number;
  candidates: number;
}> {
  const started = Date.now();
  return new Promise((resolve) => {
    const script = path.join(repoRoot(), 'scripts', 'research', 'distill-harvest.mjs');
    const args = DOMAINS === 'all' ? [] : ['--domains', DOMAINS];
    const child = spawn(process.execPath, [script, ...args], {
      cwd: repoRoot(),
      timeout: 600_000, // 10 min timeout para harvest
      windowsHide: true,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      logger.error('[DistillLoop] Harvest spawn error', { error: e.message });
      resolve({ success: false, duration_ms: Date.now() - started, candidates: 0 });
    });
    child.on('close', (code) => {
      const success = code === 0;
      const duration = Date.now() - started;
      // Extraer número de candidatos del output si es posible
      const candidatesMatch = out.match(/total:\s*(\d+)/);
      const candidates = candidatesMatch ? parseInt(candidatesMatch[1] ?? '0', 10) : 0;
      if (success) {
        logger.info('[DistillLoop] Harvest completed', { duration_ms: duration, candidates });
      } else {
        logger.warn('[DistillLoop] Harvest failed', { code, error: err.slice(0, 500) });
      }
      resolve({ success, duration_ms: duration, candidates });
    });
  });
}

/**
 * Ejecuta el gate de calidad y promoción a Zona 2
 */
async function runGate(
  promote = true
): Promise<{ success: boolean; duration_ms: number; promoted: number }> {
  const started = Date.now();
  return new Promise((resolve) => {
    const script = path.join(repoRoot(), 'scripts', 'research', 'distill-gate.mjs');
    const args = promote ? ['--promote'] : ['--dry-run'];
    const child = spawn(process.execPath, [script, ...args], {
      cwd: repoRoot(),
      timeout: 300_000, // 5 min timeout para gate
      windowsHide: true,
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      logger.error('[DistillLoop] Gate spawn error', { error: e.message });
      resolve({ success: false, duration_ms: Date.now() - started, promoted: 0 });
    });
    child.on('close', (code) => {
      const success = code === 0;
      const duration = Date.now() - started;
      // Extraer número de promovidos del output si es posible
      const promotedMatch = out.match(/promoted_written:\s*(\d+)/);
      const promoted = promotedMatch ? parseInt(promotedMatch[1] ?? '0', 10) : 0;
      if (success) {
        logger.info('[DistillLoop] Gate completed', { duration_ms: duration, promoted });
      } else {
        logger.warn('[DistillLoop] Gate failed', { code, error: err.slice(0, 500) });
      }
      resolve({ success, duration_ms: duration, promoted });
    });
  });
}

/**
 * Ejecuta el producer de métricas para la Escuadra
 */
async function runProducer(): Promise<{ success: boolean; duration_ms: number }> {
  const started = Date.now();
  return new Promise((resolve) => {
    const script = path.join(repoRoot(), 'scripts', 'research', 'distill-metrics-producer.mjs');
    const child = spawn(process.execPath, [script], {
      cwd: repoRoot(),
      timeout: 30_000, // 30 sec timeout para producer
      windowsHide: true,
    });
    let err = '';
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      logger.error('[DistillLoop] Producer spawn error', { error: e.message });
      resolve({ success: false, duration_ms: Date.now() - started });
    });
    child.on('close', (code) => {
      const success = code === 0;
      const duration = Date.now() - started;
      if (success) {
        logger.info('[DistillLoop] Producer completed', { duration_ms: duration });
      } else {
        logger.warn('[DistillLoop] Producer failed', { code, error: err.slice(0, 500) });
      }
      resolve({ success, duration_ms: duration });
    });
  });
}

/**
 * Loop completo: harvest → gate → producer
 */
async function runDistillationLoop(): Promise<void> {
  const loopStarted = Date.now();
  logger.info('[DistillLoop] Starting distillation loop', {
    domains: DOMAINS,
    interval_hours: interval,
  });

  try {
    // 1. Harvest Zona 1
    const harvestResult = await runHarvest();
    if (!harvestResult.success) {
      logger.warn('[DistillLoop] Harvest failed, aborting loop');
      return;
    }

    // 2. Gate + Promote Zona 2
    const gateResult = await runGate(true);
    if (!gateResult.success) {
      logger.warn('[DistillLoop] Gate failed, running producer anyway');
    }

    // 3. Producer para Square (siempre correr para actualizar métricas)
    const producerResult = await runProducer();
    if (!producerResult.success) {
      logger.warn('[DistillLoop] Producer failed');
    }

    const totalDuration = Date.now() - loopStarted;
    logger.info('[DistillLoop] Loop completed', {
      harvest_candidates: harvestResult.candidates,
      gate_promoted: gateResult.promoted,
      total_duration_ms: totalDuration,
    });
  } catch (e) {
    logger.error('[DistillLoop] Loop error', { error: e instanceof Error ? e.message : String(e) });
  }
}

// ─── Scheduler ─────────────────────────────────────────────────────

let cronTask: ScheduledTask | null = null;

export function startDistillationCron(): void {
  if (!ENABLED) {
    logger.info('[DistillLoop] Cron disabled via BYEBUT_DISTILL_LOOP_ENABLED');
    return;
  }

  if (cronTask) {
    logger.warn('[DistillLoop] Cron already running');
    return;
  }

  logger.info('[DistillLoop] Starting cron', { pattern: cronPattern, interval_hours: interval });
  cronTask = nodeCron.schedule(cronPattern, () => {
    logger.info('[DistillLoop] Cron tick');
    runDistillationLoop().catch((e) => {
      logger.error('[DistillLoop] Cron tick error', {
        error: e instanceof Error ? e.message : String(e),
      });
    });
  });

  // Ejecutar una corrida inmediata al arrancar (si hace más de 1 hora del último)
  // Opcional: descomentar para boot-time run
  // runDistillationLoop().catch((e) => logger.error('[DistillLoop] Boot run error', { error: e.message }));
}

export function stopDistillationCron(): void {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
    logger.info('[DistillLoop] Cron stopped');
  }
}

// ─── CLI (para correr manualmente desde npm script) ─────────────────

if (import.meta.url === `file://${process.argv[1]}`) {
  logger.info('[DistillLoop] Running manual distillation loop');
  runDistillationLoop()
    .then(() => {
      logger.info('[DistillLoop] Manual run completed');
      process.exit(0);
    })
    .catch((e) => {
      logger.error('[DistillLoop] Manual run failed', {
        error: e instanceof Error ? e.message : String(e),
      });
      process.exit(1);
    });
}
