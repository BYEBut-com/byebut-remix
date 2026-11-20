'use client';

/**
 * A/B Testing para ByeBut Landing — asignación SERVER-SIDE.
 *
 * Antes: aleatorio en localStorage (mock, sin datos reales).
 * Ahora: POST /api/v1/landing/intelligence/ab/assign — el servidor decide
 * la variante de forma determinista por subject_id (UUID en localStorage)
 * y la persiste en landing_ab_assignments. La conversión se registra con
 * /ab/convert y los resultados agregados viven en /ab/results.
 *
 * Fallback offline: si el backend no responde, asignación determinista
 * local por hash(subject_id + test_name) — nunca Math.random(), así el
 * usuario ve siempre la misma variante aunque el server esté caído.
 */

import { useState, useEffect, useRef } from 'react';
import { useLandingAnalytics } from '@/hooks/useLandingAnalytics';

const SUBJECT_KEY = 'byebut_ab_subject';

function getSubjectId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(SUBJECT_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SUBJECT_KEY, id);
  }
  return id;
}

/** Hash determinista (FNV-1a) — fallback offline estable por sujeto+test. */
function deterministicVariant(testName: string, keys: string[]): string {
  const input = `${getSubjectId()}:${testName}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return keys[Math.abs(hash) % keys.length];
}

interface ABTestProps {
  testName: string;
  variants: {
    [key: string]: React.ReactNode;
  };
  children?: React.ReactNode;
}

export function ABTest({ testName, variants, children }: ABTestProps) {
  const { getAbVariant } = useLandingAnalytics();
  const [variant, setVariant] = useState<string | null>(null);
  const keysKey = Object.keys(variants).join('|');
  const getAbVariantRef = useRef(getAbVariant);
  getAbVariantRef.current = getAbVariant;

  useEffect(() => {
    let cancelled = false;
    const variantKeys = keysKey.split('|').filter(Boolean);
    if (variantKeys.length === 0) return;

    const cacheKey = `ab_test_${testName}`;
    const cached =
      typeof window !== 'undefined' ? localStorage.getItem(cacheKey) : null;

    (async () => {
      let resolved: string | null = null;

      // Cache local primero: el server es determinista, así que una variante
      // cacheada válida sigue siendo la misma que devolvería /ab/assign.
      if (cached && variantKeys.includes(cached)) {
        resolved = cached;
      } else {
        resolved = await getAbVariantRef.current(testName, variantKeys);
      }

      if (cancelled) return;

      if (!resolved || !variantKeys.includes(resolved)) {
        resolved = deterministicVariant(testName, variantKeys);
      }

      setVariant(resolved);
      try {
        localStorage.setItem(cacheKey, resolved);
      } catch {
        // storage lleno/bloqueado — no crítico
      }

      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'ab_test_assignment', {
          test_name: testName,
          variant: resolved,
          source: cached ? 'cache' : 'server',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testName, keysKey]);

  // Mientras resuelve la variante mostramos children (contenido default) —
  // mismo comportamiento que antes, sin flash de variante incorrecta.
  if (!variant) return <>{children}</>;
  return <>{variants[variant] || children}</>;
}

/**
 * Hook para trackear conversiones de A/B tests.
 * La conversión se registra server-side contra el subject_id — el server
 * sabe qué variante le tocó, no hace falta pasarla.
 */
export function useABTesting() {
  const { trackAbConversion } = useLandingAnalytics();

  const trackConversion = (testName: string, _variant?: string) => {
    void trackAbConversion(testName);
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'ab_test_conversion', {
        test_name: testName,
      });
    }
  };

  const trackGoal = (goalName: string, value?: number) => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', goalName, {
        value: value,
      });
    }
  };

  return { trackConversion, trackGoal };
}
