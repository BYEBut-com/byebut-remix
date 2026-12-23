'use client';

import { useEffect, useState } from 'react';

export interface MotionObservabilitySnapshot {
  lcpMs: number | null;
  cls: number;
  inpMs: number | null;
  reducedMotion: boolean;
  activeAnimations: number;
  nonGpuAnimations: number;
}

const GPU_SAFE_PROPS = new Set(['transform', 'opacity', 'filter', 'clip-path']);

/**
 * Hook liviano de observabilidad UI & Motion:
 * - Mide LCP, CLS e INP con PerformanceObserver nativo (sin dependencias externas).
 * - Audita animaciones activas vía `document.getAnimations()` para detectar propiedades no-GPU.
 */
export function useMotionObservability(enabled = true): MotionObservabilitySnapshot {
  const [snapshot, setSnapshot] = useState<MotionObservabilitySnapshot>({
    lcpMs: null,
    cls: 0,
    inpMs: null,
    reducedMotion: false,
    activeAnimations: 0,
    nonGpuAnimations: 0,
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateReduced = () => setSnapshot((prev) => ({ ...prev, reducedMotion: media.matches }));
    updateReduced();
    media.addEventListener('change', updateReduced);

    const observers: PerformanceObserver[] = [];

    if ('PerformanceObserver' in window) {
      try {
        const lcpObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) {
            setSnapshot((prev) => ({ ...prev, lcpMs: Math.round(last.startTime) }));
          }
        });
        lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
        observers.push(lcpObs);
      } catch {
        // Navegador sin soporte LCP
      }

      try {
        let clsTotal = 0;
        const clsObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { value?: number; hadRecentInput?: boolean }
          >) {
            if (!entry.hadRecentInput && typeof entry.value === 'number') {
              clsTotal += entry.value;
            }
          }
          setSnapshot((prev) => ({ ...prev, cls: Number(clsTotal.toFixed(4)) }));
        });
        clsObs.observe({ type: 'layout-shift', buffered: true });
        observers.push(clsObs);
      } catch {
        // Navegador sin soporte CLS
      }

      try {
        const inpObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { duration?: number }
          >) {
            if (typeof entry.duration === 'number') {
              setSnapshot((prev) => ({
                ...prev,
                inpMs: Math.max(prev.inpMs ?? 0, Math.round(entry.duration ?? 0)),
              }));
            }
          }
        });
        inpObs.observe({ type: 'event', buffered: true });
        observers.push(inpObs);
      } catch {
        // Navegador sin soporte Event Timing
      }
    }

    const auditTimer = window.setInterval(() => {
      if (typeof document.getAnimations !== 'function') return;
      const anims = document.getAnimations();
      let nonGpu = 0;
      for (const anim of anims) {
        const effect = anim.effect as KeyframeEffect | null;
        if (!effect || typeof effect.getKeyframes !== 'function') continue;
        for (const kf of effect.getKeyframes()) {
          for (const key of Object.keys(kf)) {
            if (
              key !== 'offset' &&
              key !== 'easing' &&
              key !== 'composite' &&
              key !== 'computedOffset' &&
              !GPU_SAFE_PROPS.has(key)
            ) {
              nonGpu += 1;
              break;
            }
          }
        }
      }
      setSnapshot((prev) => ({
        ...prev,
        activeAnimations: anims.length,
        nonGpuAnimations: nonGpu,
      }));
    }, 2000);

    return () => {
      media.removeEventListener('change', updateReduced);
      for (const obs of observers) obs.disconnect();
      window.clearInterval(auditTimer);
    };
  }, [enabled]);

  return snapshot;
}
