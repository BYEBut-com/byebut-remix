/**
 * useLandingAnalytics - Telemetría + A/B + métricas de la landing.
 *
 * Consume endpoints de Express:
 * - POST /api/v1/landing/intelligence/track       (eventos de comportamiento)
 * - GET  /api/v1/landing/intelligence/metrics     (solo admin)
 * - GET  /api/v1/landing/intelligence/recommendations?segment= (público)
 * - POST /api/v1/landing/intelligence/ab/assign   (variante server-side)
 * - POST /api/v1/landing/intelligence/ab/convert  (conversión)
 *
 * Privacidad: la home envía un UUID de sesión seudónimo y metadatos de
 * navegación; no adjunta userId en el evento de tracking. No implica que el
 * dato sea anónimo. El envío es fire-and-forget para no bloquear la UI.
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { buildApiUrl } from '@/lib/api';

const SESSION_KEY = 'byebut_landing_session';
const SUBJECT_KEY = 'byebut_ab_subject';

function anonPost(path: string, body: unknown): Promise<Response> {
  return fetch(buildApiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
    keepalive: true,
  });
}

function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function getSubjectId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(SUBJECT_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SUBJECT_KEY, id);
  }
  return id;
}

/** Session id compartido con el Landing Concierge (misma key de sessionStorage). */
export function getLandingSessionId(): string {
  return getSessionId();
}

export type LandingEventAction = 'view' | 'scroll' | 'click' | 'hover' | 'form_submit' | 'abandon';

export interface LandingMetrics {
  total_visitors: number;
  total_sessions: number;
  total_events: number;
  segment_distribution: Record<string, number>;
  avg_scroll_depth: number;
  avg_time_on_page_seconds: number;
  top_sections: { section: string; views: number; clicks: number }[];
  conversion_funnel: {
    sessions: number;
    engaged_sessions: number;
    form_submits: number;
    converted_sessions: number;
  };
  data_since: string | null;
}

export interface PublicRecommendation {
  section: string;
  action: string;
  priority: string;
  confidence: number | null;
  reasoning: string;
  estimated_impact: string;
  views: number;
  clicks: number;
}

/**
 * Última recomendación servida por el predictor (sessionStorage, escrita por
 * useLandingPredictor). Se adjunta a los eventos para que el backend pueda
 * correlacionar recomendación → click → conversión (ground truth del loop).
 */
function readLastRecommendations(): Record<string, unknown> {
  try {
    const raw = sessionStorage.getItem('byebut_last_recommendations');
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      ts?: number;
      basis?: string;
      top?: { section?: string; action?: string; priority?: string } | null;
      hero_cta?: string | null;
    };
    // Ignorar recomendaciones de hace más de 30 min (sesión larga stale).
    if (!parsed.ts || Date.now() - parsed.ts > 30 * 60 * 1000) return {};
    return {
      rec_basis: parsed.basis,
      rec_top_section: parsed.top?.section,
      rec_top_action: parsed.top?.action,
      rec_hero_cta: parsed.hero_cta,
    };
  } catch {
    return {};
  }
}

/**
 * Hook principal: trackea eventos de la landing contra el intelligence
 * service de Express. `track` es estable (useCallback) para usar en
 * listeners sin re-suscripciones.
 */
export function useLandingAnalytics(segment?: string | null) {
  const segmentRef = useRef(segment);
  useEffect(() => {
    segmentRef.current = segment;
  }, [segment]);

  // Throttle: máximo 1 evento por (section,action) cada 4s para no inundar
  const lastSentRef = useRef<Map<string, number>>(new Map());

  const track = useCallback(
    (
      section: string,
      action: LandingEventAction,
      extra?: { durationMs?: number; metadata?: Record<string, unknown> }
    ) => {
      if (typeof window === 'undefined') return;
      const key = `${section}:${action}`;
      const now = Date.now();
      const last = lastSentRef.current.get(key) || 0;
      // 'click' y 'form_submit' siempre pasan; el resto se throttlea
      if (action !== 'click' && action !== 'form_submit' && now - last < 4000) return;
      lastSentRef.current.set(key, now);

      const sessionId = getSessionId();
      if (!sessionId) return;

      anonPost('/api/v1/landing/intelligence/track', {
        sessionId,
        section,
        action,
        durationMs: extra?.durationMs,
        metadata: {
          ...(extra?.metadata || {}),
          segment: segmentRef.current || undefined,
          path: window.location.pathname,
          ...readLastRecommendations(),
        },
      }).catch(() => {
        // Fire-and-forget: telemetría nunca rompe la UX
      });
    },
    []
  );

  /** Registra un evento de comportamiento agregado (desde useBehaviorTracking). */
  const trackBehavior = useCallback(
    (metrics: {
      scroll_depth: number;
      time_on_page: number;
      click_count: number;
      current_section: string;
    }) => {
      track(metrics.current_section || 'hero', 'scroll', {
        durationMs: Math.round(metrics.time_on_page * 1000),
        metadata: {
          scroll_depth: metrics.scroll_depth,
          time_on_page: metrics.time_on_page,
          click_count: metrics.click_count,
        },
      });
    },
    [track]
  );

  /** Vista de sección (al hacer scroll a una nueva). */
  const trackSectionView = useCallback((section: string) => track(section, 'view'), [track]);

  /** Click en CTA/botón — siempre se envía (conversiones importan). */
  const trackClick = useCallback(
    (section: string, target?: string) => track(section, 'click', { metadata: { target } }),
    [track]
  );

  const trackFormSubmit = useCallback(
    (section: string, form?: string) => track(section, 'form_submit', { metadata: { form } }),
    [track]
  );

  /** Métricas agregadas reales (para dashboards/admin, no crítico en landing). */
  const [metrics, setMetrics] = useState<LandingMetrics | null>(null);
  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch(buildApiUrl('/api/v1/landing/intelligence/metrics'), {
        credentials: 'include',
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.success && data.metrics) {
        setMetrics(data.metrics as LandingMetrics);
        return data.metrics as LandingMetrics;
      }
    } catch {
      // silencioso
    }
    return null;
  }, []);

  /** Recomendaciones data-driven por engagement real. */
  const [recommendations, setRecommendations] = useState<PublicRecommendation[]>([]);
  const fetchRecommendations = useCallback(async (seg?: string | null) => {
    try {
      const qs = seg ? `?segment=${encodeURIComponent(seg)}` : '';
      const res = await fetch(buildApiUrl(`/api/v1/landing/intelligence/recommendations${qs}`), {
        credentials: 'include',
      });
      if (!res.ok) return [];
      const data = await res.json();
      if (data?.success && Array.isArray(data.recommendations)) {
        setRecommendations(data.recommendations as PublicRecommendation[]);
        return data.recommendations as PublicRecommendation[];
      }
    } catch {
      // silencioso
    }
    return [];
  }, []);

  /** Variante A/B server-side (persistente por subject_id). */
  const getAbVariant = useCallback(
    async (testName: string, variants: string[]): Promise<string | null> => {
      try {
        const res = await anonPost('/api/v1/landing/intelligence/ab/assign', {
          test_name: testName,
          subject_id: getSubjectId(),
          variants,
        });
        if (!res.ok) return null;
        const data = await res.json();
        return data?.success ? (data.variant as string) : null;
      } catch {
        return null;
      }
    },
    []
  );

  /** Conversión A/B (ej: click en CTA del hero). */
  const trackAbConversion = useCallback(async (testName: string) => {
    try {
      await anonPost('/api/v1/landing/intelligence/ab/convert', {
        test_name: testName,
        subject_id: getSubjectId(),
      });
    } catch {
      // silencioso
    }
  }, []);

  return {
    track,
    trackBehavior,
    trackSectionView,
    trackClick,
    trackFormSubmit,
    metrics,
    fetchMetrics,
    recommendations,
    fetchRecommendations,
    getAbVariant,
    trackAbConversion,
  };
}
