/**
 * usePointerTelemetry - Métricas agregadas de interacción (puntero + scroll).
 *
 * Capa de datos para "La Mano" (concierge gestual de la landing) y para el
 * dataset propietario de comportamiento: SOLO agregados — nunca coordenadas
 * crudas, nunca texto tecleado, nunca contenido de página.
 *
 * Qué mide:
 * - Recorrido del puntero (distancia total, velocidad media/máx)
 * - Inversión de dirección del puntero y del scroll ("ping-pong" = usuario perdido)
 * - Clicks por botón (izq/medio/der) y doble click
 * - Distancia y velocidad de scroll, profundidad máxima, dwell por sección
 * - Tiempo visible vs oculto (pestaña en background)
 * - Coarse pointer (touch) y prefers-reduced-motion
 *
 * Privacidad:
 * - Opt-out: localStorage 'byebut_telemetry_optout'='1' o navigator.doNotTrack='1'
 * - Se envía vía useLandingAnalytics.track() → POST /api/v1/landing/intelligence/track
 *   con sessionId seudónimo (UUID por sesión, ya existente) y metadata libre.
 * - Fire-and-forget: la UI nunca se rompe si el backend cae.
 */

'use client';

import { useEffect, useRef } from 'react';
import type { LandingEventAction } from './useLandingAnalytics';

export interface PointerTelemetryOptions {
  track: (
    section: string,
    action: LandingEventAction,
    extra?: { durationMs?: number; metadata?: Record<string, unknown> }
  ) => void;
  /** Getter de la sección actual (ej: metrics.current_section de useBehaviorTracking). */
  getSection?: () => string;
  /** Intervalo de flush en ms (default 15s). */
  flushIntervalMs?: number;
}

interface Accumulators {
  distancePx: number;
  speedSum: number;
  speedSamples: number;
  maxSpeed: number;
  reversals: number;
  idleMs: number;
  clicks: { left: number; middle: number; right: number; dblclick: number };
  scrollDistancePx: number;
  scrollMaxDepth: number;
  scrollReversals: number;
  scrollSpeedSum: number;
  scrollSpeedSamples: number;
  scrollMaxSpeed: number;
  visibleMs: number;
  hiddenMs: number;
  sectionDwell: Map<string, number>;
}

const OPT_OUT_KEY = 'byebut_telemetry_optout';
const FLUSH_SECTION = 'telemetry:pointer';
const IDLE_GAP_MS = 2000;
const MIN_MOVE_PX = 2;

function isOptedOut(): boolean {
  try {
    if (typeof navigator !== 'undefined' && navigator.doNotTrack === '1') return true;
    return localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

function emptyAcc(): Accumulators {
  return {
    distancePx: 0,
    speedSum: 0,
    speedSamples: 0,
    maxSpeed: 0,
    reversals: 0,
    idleMs: 0,
    clicks: { left: 0, middle: 0, right: 0, dblclick: 0 },
    scrollDistancePx: 0,
    scrollMaxDepth: 0,
    scrollReversals: 0,
    scrollSpeedSum: 0,
    scrollSpeedSamples: 0,
    scrollMaxSpeed: 0,
    visibleMs: 0,
    hiddenMs: 0,
    sectionDwell: new Map(),
  };
}

export function usePointerTelemetry(options: PointerTelemetryOptions) {
  const { track, getSection, flushIntervalMs = 15000 } = options;
  const accRef = useRef<Accumulators>(emptyAcc());
  const lastMoveRef = useRef<{ x: number; y: number; t: number; dx: number; dy: number } | null>(
    null
  );
  const lastScrollRef = useRef<{ y: number; t: number; dir: number } | null>(null);
  const lastFlushRef = useRef(Date.now());
  const sectionSinceRef = useRef<{ section: string; since: number }>({
    section: 'hero',
    since: Date.now(),
  });
  const hiddenSinceRef = useRef<number | null>(null);
  const visibleSinceRef = useRef<number>(Date.now());
  const trackRef = useRef(track);
  const getSectionRef = useRef(getSection);

  useEffect(() => {
    trackRef.current = track;
    getSectionRef.current = getSection;
  }, [track, getSection]);

  useEffect(() => {
    if (isOptedOut()) return;
    if (typeof window === 'undefined') return;

    const acc = accRef.current;

    const flush = (reason: 'interval' | 'hidden' | 'pagehide') => {
      const now = Date.now();
      const windowMs = now - lastFlushRef.current;
      if (windowMs < 1000) return; // flushes demasiado juntos no aportan
      lastFlushRef.current = now;

      // Cerrar dwell de la sección actual antes de serializar
      const current = getSectionRef.current?.() || sectionSinceRef.current.section;
      const dwell = new Map(acc.sectionDwell);
      dwell.set(current, (dwell.get(current) || 0) + (now - sectionSinceRef.current.since));
      sectionSinceRef.current = { section: current, since: now };

      const topSections = [...dwell.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([section, ms]) => ({ section, dwell_ms: Math.round(ms) }));

      const meanSpeed = acc.speedSamples > 0 ? acc.speedSum / acc.speedSamples : 0;
      const meanScrollSpeed =
        acc.scrollSpeedSamples > 0 ? acc.scrollSpeedSum / acc.scrollSpeedSamples : 0;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const scrollDepth = docHeight > 0 ? window.scrollY / docHeight : 0;

      trackRef.current(FLUSH_SECTION, 'scroll', {
        durationMs: windowMs,
        metadata: {
          kind: 'pointer_session',
          flush_reason: reason,
          window_ms: windowMs,
          // puntero
          pointer_distance_px: Math.round(acc.distancePx),
          pointer_mean_speed_px_s: Math.round(meanSpeed),
          pointer_max_speed_px_s: Math.round(acc.maxSpeed),
          pointer_reversals: acc.reversals,
          pointer_idle_ms: Math.round(acc.idleMs),
          clicks: { ...acc.clicks },
          // scroll
          scroll_distance_px: Math.round(acc.scrollDistancePx),
          scroll_max_depth: Number(scrollDepth.toFixed(3)),
          scroll_reversals: acc.scrollReversals,
          scroll_mean_speed_px_s: Math.round(meanScrollSpeed),
          scroll_max_speed_px_s: Math.round(acc.scrollMaxSpeed),
          // visibilidad y contexto (sin coordenadas ni contenido)
          visible_ms: Math.round(
            acc.visibleMs + (hiddenSinceRef.current === null ? now - visibleSinceRef.current : 0)
          ),
          hidden_ms: Math.round(acc.hiddenMs),
          top_sections: topSections,
          viewport: { w: window.innerWidth, h: window.innerHeight },
          coarse_pointer: window.matchMedia?.('(pointer: coarse)').matches ?? false,
          reduced_motion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
        },
      });

      // Reset de acumuladores de ventana (los totales de sesión viven server-side)
      accRef.current = emptyAcc();
      lastMoveRef.current = null;
      lastScrollRef.current = null;
    };

    const onPointerMove = (e: MouseEvent) => {
      const now = performance.now();
      const prev = lastMoveRef.current;
      if (prev) {
        const dt = now - prev.t;
        if (dt > 0) {
          const dx = e.clientX - prev.x;
          const dy = e.clientY - prev.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= MIN_MOVE_PX) {
            acc.distancePx += dist;
            const speed = (dist / dt) * 1000; // px/s
            acc.speedSum += speed;
            acc.speedSamples += 1;
            if (speed > acc.maxSpeed) acc.maxSpeed = speed;
            // Reversión: cambio de signo en el eje dominante
            const domPrev =
              Math.abs(prev.dx) >= Math.abs(prev.dy) ? Math.sign(prev.dx) : Math.sign(prev.dy);
            const domNow = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy);
            if (
              domPrev !== 0 &&
              domNow !== 0 &&
              domPrev !== domNow &&
              Math.abs(dx) + Math.abs(dy) >= MIN_MOVE_PX * 2
            ) {
              acc.reversals += 1;
            }
            prev.dx = dx;
            prev.dy = dy;
          }
          if (dt > IDLE_GAP_MS) acc.idleMs += dt;
        }
      }
      lastMoveRef.current = { x: e.clientX, y: e.clientY, t: now, dx: 0, dy: 0 };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 0) acc.clicks.left += 1;
      else if (e.button === 1) acc.clicks.middle += 1;
      else if (e.button === 2) acc.clicks.right += 1;
    };

    const onDoubleClick = () => {
      acc.clicks.dblclick += 1;
    };

    const onScroll = () => {
      const now = performance.now();
      const y = window.scrollY;
      const prev = lastScrollRef.current;
      if (prev) {
        const dy = y - prev.y;
        const dt = now - prev.t;
        if (dt > 0 && dy !== 0) {
          acc.scrollDistancePx += Math.abs(dy);
          const speed = (Math.abs(dy) / dt) * 1000;
          acc.scrollSpeedSum += speed;
          acc.scrollSpeedSamples += 1;
          if (speed > acc.scrollMaxSpeed) acc.scrollMaxSpeed = speed;
          const dir = Math.sign(dy);
          if (prev.dir !== 0 && dir !== prev.dir) acc.scrollReversals += 1;
          prev.dir = dir;
        }
      }
      lastScrollRef.current = { y, t: now, dir: lastScrollRef.current?.dir ?? 0 };
    };

    const onVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        if (hiddenSinceRef.current === null) {
          acc.visibleMs += now - visibleSinceRef.current;
          hiddenSinceRef.current = now;
        }
      } else {
        if (hiddenSinceRef.current !== null) {
          acc.hiddenMs += now - hiddenSinceRef.current;
          hiddenSinceRef.current = null;
          visibleSinceRef.current = now;
        }
      }
    };

    // Dwell por sección: se acumula en flush() comparando getSection()
    const interval = setInterval(() => flush('interval'), flushIntervalMs);
    const onPageHide = () => flush('pagehide');

    window.addEventListener('mousemove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('dblclick', onDoubleClick, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      clearInterval(interval);
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      // Flush final al desmontar (navegación SPA)
      flush('pagehide');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flushIntervalMs]);
}
