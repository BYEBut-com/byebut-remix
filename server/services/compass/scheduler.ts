/**
 * Compass Scheduler — sweep programado del motor de navegación.
 *
 * Hoy el Compass solo barre on-demand (GET /state con state >60s).
 * Eso deja history.jsonl dependiente de que alguien mire el dashboard
 * — y sin historia no hay forecast. Este scheduler garantiza una
 * cadencia mínima de sweeps para que scores, forecasts y outcomes
 * tengan serie temporal real.
 *
 * Orden por tick: ESCUADRA primero, Compass después — collectSquare()
 * lee .agents/data/square/state-latest.json de disco, así que un
 * square sweep fresco le da al Compass el squareness del momento en
 * vez del de hace horas.
 *
 * Config:
 *   BYEBUT_COMPASS_SWEEP_INTERVAL_MIN  minutos entre sweeps (default 15)
 *   BYEBUT_COMPASS_SCHEDULER=off       desactiva el scheduler
 *
 * Los sweeps respetan el modo de autonomía vigente (observe = cero
 * side-effects) — el scheduler no cambia el modo, solo la cadencia.
 */

import logger from '../logger.js';
import { runSweep as runCompassSweep } from './engine.js';
import { runSweep as runSquareSweep } from '../square/engine.js';
import { refreshReports } from '../square/producers.js';

let timer: NodeJS.Timeout | null = null;
let bootTimer: NodeJS.Timeout | null = null;
let inFlight = false;
let producerRefreshInFlight = false;
let lastProducerRefresh = 0;
let lastHeavyRefresh = 0;

function intervalMinutes(): number {
  const raw = process.env.BYEBUT_COMPASS_SWEEP_INTERVAL_MIN?.trim();
  if (raw === 'off' || raw === '0') return 0;
  const n = raw ? parseInt(raw, 10) : 15;
  return Number.isFinite(n) && n > 0 ? n : 15;
}

// ─── Refresh de producers (reportes que alimentan los checks) ──────────
//
// El sweep lee reports/*.json ya escritos — sin esto la Escuadra puntúa
// data vieja. Cada BYEBUT_SQUARE_PRODUCER_REFRESH_MIN (default 60, 0=off)
// corre los producers baratos (wiring-audit, wiring-contract, mock-audit,
// EnvMeshAgent, DocFreshnessAgent). El heavy (ground-truth collect) corre
// como mucho cada BYEBUT_SQUARE_HEAVY_REFRESH_HOURS (default 24, 0=off).
// Fire-and-forget: los producers tardan minutos y no deben frenar el tick;
// su efecto se ve en el PRÓXIMO sweep (honesto, no bloquea la cadencia).

function producerRefreshMinutes(): number {
  const raw = process.env.BYEBUT_SQUARE_PRODUCER_REFRESH_MIN?.trim();
  if (raw === 'off') return 0;
  const n = raw ? parseInt(raw, 10) : 60;
  return Number.isFinite(n) && n >= 0 ? n : 60;
}

function heavyRefreshHours(): number {
  const raw = process.env.BYEBUT_SQUARE_HEAVY_REFRESH_HOURS?.trim();
  if (raw === 'off') return 0;
  const n = raw ? parseInt(raw, 10) : 24;
  return Number.isFinite(n) && n >= 0 ? n : 24;
}

async function maybeRefreshProducers(): Promise<void> {
  if (producerRefreshInFlight) return;
  const now = Date.now();
  const min = producerRefreshMinutes();
  const hours = heavyRefreshHours();
  const needLight = min > 0 && now - lastProducerRefresh >= min * 60_000;
  const needHeavy = hours > 0 && now - lastHeavyRefresh >= hours * 3_600_000;
  if (!needLight && !needHeavy) return;
  if (!needHeavy) {
    // Solo light: actualizar el reloj liviano; el heavy tiene el suyo.
    lastProducerRefresh = now;
  } else {
    lastProducerRefresh = now;
    lastHeavyRefresh = now;
  }
  producerRefreshInFlight = true;
  try {
    const results = await refreshReports({ includeHeavy: needHeavy });
    const failed = results.filter((r) => r.status === 'failed');
    if (failed.length) {
      logger.warn('square producer refresh: algunos fallaron', {
        failed: failed.map((f) => `${f.check_id}:${f.detail.slice(0, 120)}`),
      });
    } else {
      logger.info('square producer refresh ok', {
        ran: results.length,
        heavy: needHeavy,
      });
    }
  } catch (e) {
    logger.warn('square producer refresh failed', { error: String(e) });
  } finally {
    producerRefreshInFlight = false;
  }
}

async function tick(): Promise<void> {
  if (inFlight) return; // un sweep lento no debe encolar ticks
  inFlight = true;
  // Producers en background — no await: un refresh puede tardar minutos
  // y el sweep no debe esperarlo (el próximo tick ya ve los reportes).
  void maybeRefreshProducers();
  try {
    // Escuadra primero: su state alimenta la signal square_score del
    // Compass vía disco. Si falla, el Compass igual corre con el
    // último state disponible (collectSquare es tolerante a stale).
    await runSquareSweep().catch((e) =>
      logger.warn('square scheduled sweep failed', { error: String(e) })
    );
    await runCompassSweep(true).catch((e) =>
      logger.warn('compass scheduled sweep failed', { error: String(e) })
    );
  } finally {
    inFlight = false;
  }
}

/**
 * Arranca el scheduler. Idempotente — llamadas repetidas no duplican
 * timers. Devuelve false si está desactivado por env.
 */
export function startCompassScheduler(): boolean {
  if (process.env.BYEBUT_COMPASS_SCHEDULER === 'off') return false;
  const minutes = intervalMinutes();
  if (minutes === 0 || timer) return timer !== null;

  // Primer tick diferido 60s: deja terminar el boot sin sumar probes.
  bootTimer = setTimeout(() => {
    bootTimer = null;
    void tick();
  }, 60_000);
  bootTimer.unref?.();

  timer = setInterval(() => void tick(), minutes * 60_000);
  timer.unref?.();

  logger.info('🧭 Compass scheduler started', {
    interval_minutes: minutes,
    note: 'square → compass cada tick; BYEBUT_COMPASS_SCHEDULER=off para desactivar',
  });
  return true;
}

export function stopCompassScheduler(): void {
  if (bootTimer) {
    clearTimeout(bootTimer);
    bootTimer = null;
  }
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
