/**
 * useConcierge - Capa cliente del Landing Concierge ("el mozo").
 *
 * Consulta GET /api/v1/landing/intelligence/next-action cada 20s (y al
 * volver a la pestaña) y expone la intervención vigente. Reporta el
 * resultado (shown/dismissed/clicked/converted) a POST .../intervention
 * para cerrar el loop de aprendizaje.
 *
 * Todo fire-and-forget: si el backend está caído, la landing funciona
 * igual — el concierge simplemente no aparece.
 */

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { buildApiUrl } from '@/lib/api';
import { getLandingSessionId } from './useLandingAnalytics';

export type ConciergeActionType =
  'none' | 'highlight_cta' | 'suggest_section' | 'offer_help' | 'preempt_exit';

export interface ConciergeAction {
  type: ConciergeActionType;
  intervention_id: string | null;
  section?: string;
  href?: string;
  headline: string;
  body: string;
  cta_label?: string;
  reason: string;
  confidence: number;
  expires_at: string | null;
}

const POLL_MS = 20_000;
const MAX_BACKOFF_MS = 5 * 60_000;
const NONE_ACTION: ConciergeAction = {
  type: 'none',
  intervention_id: null,
  headline: '',
  body: '',
  reason: '',
  confidence: 0,
  expires_at: null,
};

export function useConcierge(enabled = true) {
  const [action, setAction] = useState<ConciergeAction>(NONE_ACTION);
  const shownRef = useRef<string | null>(null);
  // 404 = endpoint no existe en el backend deployado → dejar de pollear.
  // Otros fallos → backoff exponencial hasta MAX_BACKOFF_MS.
  const deadRef = useRef(false);
  const retryAtRef = useRef(0);
  const failsRef = useRef(0);

  const reportOutcome = useCallback(
    (interventionId: string, outcome: 'shown' | 'dismissed' | 'clicked' | 'converted') => {
      if (typeof window === 'undefined') return;
      const sessionId = getLandingSessionId();
      if (!sessionId || !interventionId) return;
      fetch(buildApiUrl('/api/v1/landing/intelligence/intervention'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId, intervention_id: interventionId, outcome }),
        keepalive: true,
      }).catch(() => {});
    },
    []
  );

  const dismiss = useCallback(() => {
    if (action.intervention_id) {
      reportOutcome(action.intervention_id, 'dismissed');
    }
    setAction(NONE_ACTION);
  }, [action.intervention_id, reportOutcome]);

  const click = useCallback(() => {
    if (action.intervention_id) {
      reportOutcome(action.intervention_id, 'clicked');
    }
  }, [action.intervention_id, reportOutcome]);

  const poll = useCallback(async () => {
    if (typeof window === 'undefined' || !enabled || deadRef.current) return;
    if (Date.now() < retryAtRef.current) return;
    const sessionId = getLandingSessionId();
    if (!sessionId) return;
    try {
      const res = await fetch(
        buildApiUrl(`/api/v1/landing/intelligence/next-action?sessionId=${sessionId}`),
        { credentials: 'include' }
      );
      if (res.status === 404 || res.status === 501) {
        deadRef.current = true;
        return;
      }
      if (!res.ok) {
        failsRef.current += 1;
        retryAtRef.current =
          Date.now() + Math.min(POLL_MS * 2 ** failsRef.current, MAX_BACKOFF_MS);
        return;
      }
      failsRef.current = 0;
      retryAtRef.current = 0;
      const data = await res.json();
      if (!data?.success || !data.action) return;
      const next = data.action as ConciergeAction;
      setAction((prev) => {
        // Misma intervención ya visible: no re-disparar 'shown'
        if (next.intervention_id && next.intervention_id !== prev.intervention_id) {
          reportOutcome(next.intervention_id, 'shown');
          shownRef.current = next.intervention_id;
        }
        if (next.type === 'none') return NONE_ACTION;
        return next;
      });
    } catch {
      failsRef.current += 1;
      retryAtRef.current =
        Date.now() + Math.min(POLL_MS * 2 ** failsRef.current, MAX_BACKOFF_MS);
    }
  }, [enabled, reportOutcome]);

  useEffect(() => {
    if (!enabled) return;
    void poll();
    const interval = setInterval(() => void poll(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, poll]);

  return { action, dismiss, click };
}
