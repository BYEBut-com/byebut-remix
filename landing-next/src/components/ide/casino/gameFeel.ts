'use client';

/**
 * gameFeel — coreografía temporal compartida de los juegos del casino.
 *
 * Regla de oro: el fetch puede resolver en ms, pero la UI espacia la
 * revelación con estas fases (NO MORE BETS → animación → win). Todas
 * las duraciones son "casino premium": nada se siente instantáneo.
 */

import { useEffect, useRef, useState } from 'react';

/** Duraciones del pacing cinematográfico (ms). */
export const PACING = {
  /** Pausa "NO MORE BETS" entre click y fetch/reveal (slots/dice/crash/baccarat base). */
  bettingClosedMs: 450,
  /** Pausa "NO MORE BETS" en ruleta antes de largar la bolilla. */
  rouletteClosedMs: 600,
  /** Vuelo de la bolilla de ruleta con números pasando rápido. */
  rouletteBallMs: 1900,
  /** Ventana dealing→result de baccarat (flips escalonados adentro). */
  baccaratResultMs: 1500,
  /** "Apuntando" breve antes de que arranque el roll del dado. */
  diceAimMs: 380,
} as const;

/** true si el usuario pidió menos movimiento (media query del SO). */
export function reducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Sleep cancelable a nivel de uso (los callers guardan el token/promise). */
export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Count-up animado: devuelve un número que interpola de `from` a `target`
 * con ease-out cúbico. Soporta `delay` previo al arranque.
 */
export function useCountUp(
  target: number,
  opts: { duration?: number; delay?: number } = {}
): number {
  const { duration = 900, delay = 0 } = opts;
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);
  const rafRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = target;
    if (from === target) {
      setDisplay(target);
      return;
    }
    const start = () => {
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / duration);
        const e = 1 - Math.pow(1 - t, 3);
        setDisplay(Math.round(from + (target - from) * e));
        if (t < 1) rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    };
    if (delay > 0) {
      timerRef.current = setTimeout(start, delay);
    } else {
      start();
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration, delay]);

  return display;
}
