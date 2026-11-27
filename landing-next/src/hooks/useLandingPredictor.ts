/**
 * useLandingPredictor - Hook de recomendaciones predictivas para Landing Page
 *
 * Este hook delega al predictor Rust (rust-prediction-sidecar) para:
 * - Obtener recomendaciones personalizadas por segmento
 * - Personalizar contenido en tiempo real
 * - Analizar métricas de landing
 * - Optimizar el funnel de conversión
 *
 * Integration with: rust-prediction-sidecar (puerto 8087)
 * Endpoints:
 * - POST /api/v1/predictions/landing/recommendations
 * - POST /api/v1/predictions/landing/personalize
 * - GET /api/v1/predictions/landing/metrics
 */

'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import type { Segment } from '@/lib/segments';

/**
 * Fetch anónimo para rutas públicas de landing — no requiere sesión.
 * Usa la misma baseUrl que authenticatedFetch pero sin Authorization header.
 */
async function anonFetch(path: string, options: RequestInit = {}): Promise<Response> {
  return fetch(buildApiUrl(path), {
    ...options,
    credentials: 'include',
  });
}

export interface LandingRecommendationRequest {
  user_id?: string;
  segment?: string;
  page_context?: Record<string, any>;
  previous_actions?: string[];
}

export interface LandingRecommendation {
  section: string;
  action: string;
  priority: string;
  confidence: number | null;
  reasoning: string;
  estimated_impact: string;
}

export interface PersonalizedHero {
  headline: string;
  subheadline: string;
  cta_text: string;
  cta_action: string;
  visual_theme: string;
}

export interface LandingRecommendationsResponse {
  recommendations: LandingRecommendation[];
  personalized_hero: PersonalizedHero | null;
  next_best_action: string;
  recommendation_basis: string;
  timestamp: string;
}

export interface LandingPersonalizeRequest {
  user_id?: string;
  segment?: string;
  current_section: string;
  scroll_depth?: number;
  time_on_page?: number;
}

export interface LandingPersonalizeResponse {
  next_section: string;
  hero_adjustment: any;
  suggested_content: string[];
  confidence: number;
  timestamp: string;
}

export interface LandingMetricsResponse {
  total_visitors: number;
  segment_distribution: Record<string, number>;
  avg_scroll_depth: number;
  avg_time_on_page: number;
  conversion_funnel: Record<string, number>;
  top_performing_sections: string[];
  predictions_accuracy: number;
}

export interface LandingFeedbackRequest {
  engine: string;
  was_helpful: boolean;
  actual_impact?: number;
  context?: Record<string, any>;
  // Loop completo opcional: si el caller tiene el id de la predicción
  // que está evaluando, puede cerrar el ciclo tracked (actualize_tracked).
  prediction_id?: string;
  predicted_impact?: number;
  predicted_cost?: number;
  predicted_time_hours?: number;
  actual_cost?: number;
  actual_time_hours?: number;
  was_successful?: boolean;
  confidence_pct?: number;
}

export interface LandingFeedbackResponse {
  feedback_id: string;
  acknowledged: boolean;
  model_updated: boolean;
  timestamp: string;
}

export function useLandingPredictor() {
  const [recommendations, setRecommendations] = useState<LandingRecommendation[]>([]);
  const [personalizedHero, setPersonalizedHero] = useState<PersonalizedHero | null>(null);
  const [nextBestAction, setNextBestAction] = useState<string>('');
  const [recommendationBasis, setRecommendationBasis] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<LandingMetricsResponse | null>(null);
  const [personalization, setPersonalization] = useState<LandingPersonalizeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);
  // Circuit breaker: si el backend rechaza/auth-falla una vez, no reintentar
  // en lo que queda de la sesión — los endpoints son opcionales para la landing.
  const backendUnavailableRef = useRef(false);

  /**
   * Fallback recommendations when predictor is unavailable
   */
  const getFallbackRecommendations = (segment?: string): LandingRecommendation[] => {
    const segmentRecommendations: Record<string, LandingRecommendation[]> = {
      families: [
        {
          section: 'hero',
          action: 'highlight_family_benefits',
          priority: 'high',
          confidence: null,
          reasoning: 'Segmento families detectado - enfocar en control parental y bienestar',
          estimated_impact: 'Hipótesis cualitativa sin validación con datos de conversión',
        },
      ],
      enterprise: [
        {
          section: 'hero',
          action: 'highlight_esg_reporting',
          priority: 'high',
          confidence: null,
          reasoning: 'Segmento enterprise detectado - enfocar en ESG y productividad',
          estimated_impact: 'Hipótesis cualitativa sin validación con datos de leads',
        },
      ],
      schools: [
        {
          section: 'hero',
          action: 'highlight_student_safety',
          priority: 'high',
          confidence: null,
          reasoning: 'Segmento schools detectado - enfocar en seguridad estudiantil',
          estimated_impact: 'Hipótesis cualitativa sin validación con datos de pilotos',
        },
      ],
    };

    const knownRecommendations = segmentRecommendations[segment ?? ''];
    if (knownRecommendations) return knownRecommendations;

    return [
      {
        section: segment ? 'contacto' : 'hero',
        action: segment ? 'consult_segment_availability' : 'present_general_value',
        priority: 'medium',
        confidence: null,
        reasoning: segment
          ? 'No hay una regla de recomendación validada para este segmento.'
          : 'No se seleccionó un segmento; mostrar una propuesta general.',
        estimated_impact: 'No se dispone de datos históricos para estimar el impacto',
      },
    ];
  };

  /**
   * Fallback personalized hero when predictor is unavailable
   */
  const getFallbackHero = (segment?: string): PersonalizedHero => {
    const segmentHeroes: Record<string, PersonalizedHero> = {
      families: {
        headline: 'Bienestar digital para el hogar.',
        subheadline: 'Explora opciones para acompañar hábitos digitales en familia.',
        cta_text: 'Consultar la propuesta familiar',
        cta_action: '/contact?type=families',
        visual_theme: 'emerald',
      },
      enterprise: {
        headline: 'Bienestar digital para equipos.',
        subheadline: 'Conoce las opciones disponibles para organizaciones y equipos de trabajo.',
        cta_text: 'Consultar la propuesta empresarial',
        cta_action: '/contact?type=enterprise',
        visual_theme: 'purple',
      },
      schools: {
        headline: 'Bienestar digital para escuelas.',
        subheadline: 'Consulta las herramientas disponibles para comunidades educativas.',
        cta_text: 'Consultar la propuesta educativa',
        cta_action: '/contact?type=schools',
        visual_theme: 'blue',
      },
    };

    return (
      segmentHeroes[segment ?? ''] ?? {
        headline: 'Bienestar digital para cada espacio.',
        subheadline: 'Explora las soluciones disponibles y elige la que corresponde a tu contexto.',
        cta_text: 'Explorar soluciones',
        cta_action: '/#segmentos',
        visual_theme: 'emerald',
      }
    );
  };

  /**
   * Obtener recomendaciones de landing del predictor Rust
   */
  const applyFallbackRecommendations = useCallback((segment?: string) => {
    setUsingFallback(true);
    const fallbackRecs = getFallbackRecommendations(segment);
    const fallbackHero = getFallbackHero(segment);
    setRecommendations(fallbackRecs);
    setPersonalizedHero(fallbackHero);
    setNextBestAction('Explorar la plataforma');
    setRecommendationBasis('local_fallback_unvalidated');
    setError(null); // Don't show error to user, fallback handles it
  }, []);

  const fetchRecommendations = useCallback(
    async (request: LandingRecommendationRequest) => {
      setIsLoading(true);
      setError(null);

      if (backendUnavailableRef.current) {
        applyFallbackRecommendations(request.segment);
        setIsLoading(false);
        return;
      }

      try {
        const res = await anonFetch('/api/v1/predictions/landing/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data: LandingRecommendationsResponse = await res.json();
        setRecommendations(data.recommendations);
        setPersonalizedHero(data.personalized_hero);
        setNextBestAction(data.next_best_action);
        setRecommendationBasis(data.recommendation_basis);

        // Ground truth para el loop de predicción: persistir qué se sirvió
        // para que los eventos de conversión (click/form_submit) puedan
        // atribuirse a la recomendación que los precedió.
        try {
          sessionStorage.setItem(
            'byebut_last_recommendations',
            JSON.stringify({
              ts: Date.now(),
              basis: data.recommendation_basis,
              top: data.recommendations?.[0] ?? null,
              hero_cta: data.personalized_hero?.cta_action ?? null,
            })
          );
        } catch {
          /* sessionStorage lleno/bloqueado — telemetría best-effort */
        }
      } catch (err) {
        backendUnavailableRef.current = true;
        console.warn('[LandingPredictor] Predictor unavailable; using local fallback:', err);
        applyFallbackRecommendations(request.segment);
      } finally {
        setIsLoading(false);
      }
    },
    [applyFallbackRecommendations]
  );

  /**
   * Personalizar contenido basado en comportamiento del usuario
   */
  const personalize = useCallback(async (request: LandingPersonalizeRequest) => {
    if (backendUnavailableRef.current) return null;

    setIsLoading(true);
    setError(null);

    try {
      const res = await anonFetch('/api/v1/predictions/landing/personalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: LandingPersonalizeResponse = await res.json();
      setPersonalization(data);
      return data;
    } catch (err) {
      backendUnavailableRef.current = true;
      setError(err instanceof Error ? err.message : 'Failed to personalize landing');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Obtener métricas de landing
   */
  const fetchMetrics = useCallback(async () => {
    if (backendUnavailableRef.current) return null;

    setIsLoading(true);
    setError(null);

    try {
      const res = await anonFetch('/api/v1/predictions/landing/metrics');
      if (!res.ok) {
        const details = await res.json().catch(() => null);
        const message =
          details && typeof details.message === 'string' ? details.message : `HTTP ${res.status}`;
        throw new Error(message);
      }

      const data: LandingMetricsResponse = await res.json();
      setMetrics(data);
      return data;
    } catch (err) {
      backendUnavailableRef.current = true;
      setError(err instanceof Error ? err.message : 'Failed to fetch landing metrics');
      console.warn('[LandingPredictor] Analytics unavailable; no metrics displayed:', err);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Convenience method: fetch recommendations for a segment
   */
  const fetchForSegment = useCallback(
    async (segment: Segment | null) => {
      await fetchRecommendations({
        segment: segment || undefined,
        page_context: {
          current_page: 'landing',
          timestamp: new Date().toISOString(),
        },
      });
    },
    [fetchRecommendations]
  );

  /**
   * Send feedback to predictor for learning
   */
  const sendFeedback = useCallback(async (request: LandingFeedbackRequest) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await authenticatedFetch('/api/v1/predictions/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data: LandingFeedbackResponse = await res.json();
      console.log('[LandingPredictor] Feedback sent:', data);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send feedback');
      console.error('[LandingPredictor] Feedback error:', err);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    recommendations,
    personalizedHero,
    nextBestAction,
    recommendationBasis,
    metrics,
    personalization,
    isLoading,
    error,
    usingFallback,
    fetchRecommendations,
    personalize,
    fetchMetrics,
    fetchForSegment,
    sendFeedback,
  };
}
