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

let timer: NodeJS.Timeout | null = null;
let bootTimer: NodeJS.Timeout | null = null;
let inFlight = false;

function intervalMinutes(): number {
  const raw = process.env.BYEBUT_COMPASS_SWEEP_INTERVAL_MIN?.trim();
  if (raw === 'off' || raw === '0') return 0;
  const n = raw ? parseInt(raw, 10) : 15;
  return Number.isFinite(n) && n > 0 ? n : 15;
}

async function tick(): Promise<void> {
  if (inFlight) return; // un sweep lento no debe encolar ticks
  inFlight = true;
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
