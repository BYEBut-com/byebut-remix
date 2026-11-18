/**
 * Landing Intelligence Service - Learning de Comportamiento en Tiempo Real
 *
 * Universo 1: Conversión en Tiempo Real
 *
 * Purpose:
 * - Aprender patrones de navegación en landing
 * - Segmentación dinámica durante navegación
 * - Personalización predictiva por visitante
 * - Predicción de conversión basada en comportamiento
 *
 * COHESIÓN/DISREGACIÓN/INTUICIÓN:
 * - Solo datos reales de navegación, no mocks
 * - Aprende de ambigüedades en el flujo de conversión
 * - Detecta inconsistencias entre comportamiento esperado y real
 * - Learning continuo para mejorar predicciones
 */

import { pool } from './dbPool.js';
import logger from './logger.js';
import { ALL_SEGMENTS, type Segment } from '../config/segments.js';

// ═════════════════════════════════════════════════════════════════════════════
// TYPES
// ═════════════════════════════════════════════════════════════════════════════

export interface NavigationEvent {
  id: string;
  sessionId: string;
  userId?: string;
  timestamp: Date;
  section: string;
  action: 'view' | 'scroll' | 'click' | 'hover' | 'form_submit' | 'abandon';
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

export interface SessionProfile {
  sessionId: string;
  userId?: string;
  startedAt: Date;
  lastActivity: Date;
  sectionsVisited: string[];
  timePerSection: Record<string, number>; // section -> total time in ms
  scrollDepth: number; // 0-100
  clicksCount: number;
  formInteractions: number;
  predictedSegment: Segment | 'unknown';
  segmentConfidence: number; // 0-1
  conversionProbability: number; // 0-1
  conversionFactors: {
    timeOnPage: number;
    sectionEngagement: number;
    scrollDepth: number;
    interactionRate: number;
  };
}

export interface SegmentPattern {
  segment: Segment;
  typicalPath: string[];
  avgTimeToConversion: number;
  conversionRate: number;
  keySections: string[];
  abandonmentPoints: string[];
}

export interface ConversionPrediction {
  sessionId: string;
  predictedAction: 'signup' | 'trial' | 'contact_sales' | 'abandon';
  confidence: number;
  estimatedTimeToAction: number; // seconds
  recommendedIntervention?: string;
}

export interface AbVariantStat {
  variant: string;
  assignments: number;
  conversions: number;
  conversion_rate: number;
}

export interface AbTestEvidence {
  test_name: string;
  variants: AbVariantStat[];
  total_assignments: number;
  best_variant: AbVariantStat;
  has_signal: boolean;
}

/** Mínimo de assignments totales por test para hablar de "señal" A/B. */
const MIN_AB_SAMPLE = 30;

// ═════════════════════════════════════════════════════════════════════════════
// LANDING INTELLIGENCE SERVICE
// ═════════════════════════════════════════════════════════════════════════════

class LandingIntelligenceService {
  private sessionProfiles = new Map<string, SessionProfile>();
  private segmentPatterns: Map<string, SegmentPattern> = new Map();
  private readonly SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos

  /**
   * Registrar evento de navegación
   */
  async trackNavigationEvent(event: NavigationEvent): Promise<void> {
    try {
      // Obtener o crear perfil de sesión
      let profile = this.sessionProfiles.get(event.sessionId);
      
      if (!profile) {
        profile = this.createSessionProfile(event.sessionId, event.userId);
        this.sessionProfiles.set(event.sessionId, profile);
      }

      // Actualizar perfil con el evento
      this.updateProfile(profile, event);

      // Persistir evento
      await this.persistEvent(event);

      // Si hay usuario, actualizar segmento final
      if (event.userId) {
        await this.updateUserSegment(event.userId, profile);
      }

      logger.debug('[LandingIntelligence] Navigation event tracked', {
        sessionId: event.sessionId,
        section: event.section,
        action: event.action,
      });
    } catch (error) {
      logger.error('[LandingIntelligence] Failed to track navigation event', { error });
    }
  }

  /**
   * Predicción de segmento basada en comportamiento actual
   */
  async predictSegment(sessionId: string): Promise<SessionProfile | null> {
    const profile = this.sessionProfiles.get(sessionId);
    if (!profile) return null;

    // Calcular factores de segmentación
    const factors = this.calculateSegmentFactors(profile);

    // Aplicar modelo ML simplificado (en producción, usar modelo real)
    const prediction = this.applySegmentModel(factors);

    profile.predictedSegment = prediction.segment;
    profile.segmentConfidence = prediction.confidence;

    return profile;
  }

  /**
   * Predicción de conversión
   */
  async predictConversion(sessionId: string): Promise<ConversionPrediction | null> {
    const profile = this.sessionProfiles.get(sessionId);
    if (!profile) return null;

    // Calcular factores de conversión
    const factors = this.calculateConversionFactors(profile);

    // Aplicar modelo de conversión
    const prediction = this.applyConversionModel(factors);

    return {
      sessionId,
      predictedAction: prediction.action,
      confidence: prediction.confidence,
      estimatedTimeToAction: prediction.timeToAction,
      recommendedIntervention: prediction.intervention,
    };
  }

  /**
   * Obtener insights de segmentación — datos reales de Postgres
   * (antes consultaba columnas inexistentes: action/started_at en
   * landing_sessions; ahora usa landing_navigation_events + landing_sessions).
   */
  async getSegmentInsights(segment: Segment): Promise<{
    conversionRate: number;
    avgTimeToConversion: number;
    topPaths: string[][];
    abandonmentPoints: string[];
    sessions: number;
    avgScrollDepth: number;
  }> {
    try {
      const sessionsResult = await pool.query(
        `SELECT COUNT(*)::int AS sessions,
                AVG(scroll_depth) AS avg_scroll,
                COUNT(*) FILTER (WHERE converted)::int AS conversions
         FROM landing_sessions
         WHERE predicted_segment = $1`,
        [segment]
      );

      const row = sessionsResult.rows[0] || {};
      const sessions = row.sessions || 0;
      const conversions = row.conversions || 0;

      // Secciones más visitadas por sesiones de este segmento
      const sectionsResult = await pool.query(
        `SELECT section, COUNT(DISTINCT session_id)::int AS visits
         FROM landing_navigation_events
         WHERE segment = $1 AND action = 'view'
         GROUP BY section
         ORDER BY visits DESC
         LIMIT 5`,
        [segment]
      );

      // Última sección vista antes de abandonar (sin form_submit posterior)
      const abandonmentResult = await pool.query(
        `SELECT section, COUNT(*)::int AS abandons
         FROM (
           SELECT DISTINCT ON (session_id) session_id, section
           FROM landing_navigation_events
           WHERE segment = $1
           ORDER BY session_id, created_at DESC
         ) last_seen
         WHERE NOT EXISTS (
           SELECT 1 FROM landing_navigation_events e2
           WHERE e2.session_id = last_seen.session_id
             AND e2.action = 'form_submit'
         )
         GROUP BY section
         ORDER BY abandons DESC
         LIMIT 5`,
        [segment]
      );

      return {
        conversionRate: sessions > 0 ? conversions / sessions : 0,
        avgTimeToConversion: 0,
        topPaths: sectionsResult.rows.map((r: any) => [r.section]),
        abandonmentPoints: abandonmentResult.rows.map((r: any) => r.section),
        sessions,
        avgScrollDepth: row.avg_scroll || 0,
      };
    } catch (error) {
      logger.error('[LandingIntelligence] Failed to get segment insights', { error });
      throw error;
    }
  }

  /**
   * Métricas agregadas de la landing para el predictor/frontend.
   * Reemplaza el endpoint Rust que devolvía 503 LANDING_ANALYTICS_UNAVAILABLE.
   */
  async getLandingMetrics(): Promise<{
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
  }> {
    const [totals, segments, sections, funnel, firstEvent] = await Promise.all([
      pool.query(
        `SELECT COUNT(DISTINCT session_id)::int AS visitors,
                COUNT(*)::int AS events,
                COALESCE(AVG(NULLIF((metadata->>'scroll_depth')::float, -1)), 0) AS avg_scroll
         FROM landing_navigation_events`
      ),
      pool.query(
        `SELECT COALESCE(segment, 'unknown') AS segment, COUNT(DISTINCT session_id)::int AS n
         FROM landing_navigation_events
         GROUP BY segment`
      ),
      pool.query(
        `SELECT section,
                COUNT(*) FILTER (WHERE action = 'view')::int AS views,
                COUNT(*) FILTER (WHERE action = 'click')::int AS clicks
         FROM landing_navigation_events
         GROUP BY section
         ORDER BY views DESC
         LIMIT 10`
      ),
      pool.query(
        `SELECT COUNT(*)::int AS sessions,
                COUNT(DISTINCT session_id) FILTER (WHERE action = 'scroll')::int AS engaged,
                COUNT(*) FILTER (WHERE action = 'form_submit')::int AS submits
         FROM landing_navigation_events`
      ),
      pool.query(`SELECT MIN(created_at) AS first_event FROM landing_navigation_events`),
    ]);

    const convertedResult = await pool.query(
      `SELECT COUNT(*)::int AS n FROM landing_sessions WHERE converted = TRUE`
    );

    const t = totals.rows[0] || {};
    const f = funnel.rows[0] || {};

    // Tiempo promedio estimado: suma de duration_ms / sesiones con eventos
    const durationResult = await pool.query(
      `SELECT COALESCE(SUM(duration_ms), 0)::float / NULLIF(COUNT(DISTINCT session_id), 0) AS avg_ms
       FROM landing_navigation_events WHERE duration_ms IS NOT NULL`
    );

    return {
      total_visitors: t.visitors || 0,
      total_sessions: (f.sessions ? Math.min(f.sessions, t.visitors || 0) : 0) || t.visitors || 0,
      total_events: t.events || 0,
      segment_distribution: Object.fromEntries(
        segments.rows.map((r: any) => [r.segment, r.n])
      ),
      avg_scroll_depth: t.avg_scroll || 0,
      avg_time_on_page_seconds: ((durationResult.rows[0]?.avg_ms || 0) / 1000),
      top_sections: sections.rows.map((r: any) => ({
        section: r.section,
        views: r.views,
        clicks: r.clicks,
      })),
      conversion_funnel: {
        sessions: t.visitors || 0,
        engaged_sessions: f.engaged || 0,
        form_submits: f.submits || 0,
        converted_sessions: convertedResult.rows[0]?.n || 0,
      },
      data_since: firstEvent.rows[0]?.first_event
        ? new Date(firstEvent.rows[0].first_event).toISOString()
        : null,
    };
  }

  /**
   * Recomendaciones data-driven: rankea secciones por engagement real.
   * Misma shape que LandingRecommendation del predictor Rust para que el
   * frontend pueda consumir cualquiera de las dos fuentes.
   */
  async getSectionRecommendations(segment?: string): Promise<{
    recommendations: {
      section: string;
      action: string;
      priority: string;
      confidence: number | null;
      reasoning: string;
      estimated_impact: string;
      views: number;
      clicks: number;
      ab_evidence?: AbTestEvidence[];
    }[];
    ab_summary: AbTestEvidence[];
  }> {
    const params: any[] = [];
    const segmentFilter = segment && segment !== 'general' ? `AND segment = $1` : '';
    if (segmentFilter) params.push(segment);

    const [result, abRows] = await Promise.all([
      pool.query(
        `SELECT section,
              COUNT(*) FILTER (WHERE action = 'view')::int AS views,
              COUNT(*) FILTER (WHERE action = 'click')::int AS clicks
       FROM landing_navigation_events
       WHERE 1=1 ${segmentFilter}
       GROUP BY section
       ORDER BY views DESC
       LIMIT 5`,
      params
      ),
      pool.query(
        `SELECT test_name, variant,
                COUNT(*)::int AS assignments,
                COALESCE(SUM(conversions), 0)::int AS conversions
         FROM landing_ab_assignments
         GROUP BY test_name, variant`
      ),
    ]);

    const abSummary = this.buildAbEvidence(abRows.rows);

    const recommendations = result.rows.map((r: any, i: number) => {
      const evidence = abSummary.filter((t) =>
        this.sectionMatchesTest(r.section, t.test_name)
      );
      const signal = evidence.find((t) => t.has_signal);

      let confidence: number | null = null;
      let reasoning = `Sección entre las más vistas${segment ? ` para ${segment}` : ''} según eventos reales de navegación`;
      let estimatedImpact = 'Basado en engagement observado; no es causalidad de conversión';

      if (signal?.best_variant) {
        confidence = signal.best_variant.conversion_rate;
        reasoning += `; test A/B "${signal.test_name}" sugiere variante "${signal.best_variant.variant}" (correlación observacional)`;
        estimatedImpact = 'Engagement real + correlación A/B observacional; no es causalidad probada';
      } else if (evidence.length > 0) {
        reasoning += '; hay tests A/B asociados pero con muestra insuficiente para concluir';
      }

      return {
        section: r.section,
        action: `highlight_${r.section}`,
        priority: i === 0 ? 'high' : i < 3 ? 'medium' : 'low',
        confidence,
        reasoning,
        estimated_impact: estimatedImpact,
        views: r.views,
        clicks: r.clicks,
        ...(evidence.length > 0 ? { ab_evidence: evidence } : {}),
      };
    });

    return { recommendations, ab_summary: abSummary };
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // PRIVATE METHODS
  // ═════════════════════════════════════════════════════════════════════════════

  /**
   * Evidencia A/B agregada por test: asignaciones y conversiones por
   * variante, mejor variante por tasa y flag de muestra suficiente.
   */
  private buildAbEvidence(rows: any[]): AbTestEvidence[] {
    const byTest = new Map<string, Map<string, { assignments: number; conversions: number }>>();
    for (const row of rows) {
      if (!byTest.has(row.test_name)) byTest.set(row.test_name, new Map());
      byTest.get(row.test_name)!.set(row.variant, {
        assignments: row.assignments,
        conversions: row.conversions,
      });
    }

    const out: AbTestEvidence[] = [];
    for (const [test_name, variantsMap] of byTest) {
      const variants: AbVariantStat[] = [...variantsMap.entries()].map(([variant, s]) => ({
        variant,
        assignments: s.assignments,
        conversions: s.conversions,
        conversion_rate:
          s.assignments > 0
            ? Math.round((s.conversions / s.assignments) * 10000) / 10000
            : 0,
      }));
      const totalAssignments = variants.reduce((a, v) => a + v.assignments, 0);
      const best = [...variants].sort(
        (a, b) =>
          b.conversion_rate - a.conversion_rate || b.assignments - a.assignments
      )[0];
      if (!best) continue;
      out.push({
        test_name,
        variants,
        total_assignments: totalAssignments,
        best_variant: best,
        has_signal:
          totalAssignments >= MIN_AB_SAMPLE && variants.length >= 2,
      });
    }
    return out.sort((a, b) => b.total_assignments - a.total_assignments);
  }

  /** Match laxo sección ↔ test_name: normaliza case/guiones/underscores. */
  private sectionMatchesTest(section: string, testName: string): boolean {
    const norm = (s: string) => s.toLowerCase().replace(/[_\-\s]/g, '');
    const s = norm(section);
    const t = norm(testName);
    return s.length > 0 && (t.includes(s) || s.includes(t));
  }

  private createSessionProfile(sessionId: string, userId?: string): SessionProfile {
    return {
      sessionId,
      userId,
      startedAt: new Date(),
      lastActivity: new Date(),
      sectionsVisited: [],
      timePerSection: {},
      scrollDepth: 0,
      clicksCount: 0,
      formInteractions: 0,
      predictedSegment: 'unknown',
      segmentConfidence: 0,
      conversionProbability: 0,
      conversionFactors: {
        timeOnPage: 0,
        sectionEngagement: 0,
        scrollDepth: 0,
        interactionRate: 0,
      },
    };
  }

  private updateProfile(profile: SessionProfile, event: NavigationEvent): void {
    profile.lastActivity = new Date();

    // Registrar sección visitada
    if (!profile.sectionsVisited.includes(event.section)) {
      profile.sectionsVisited.push(event.section);
    }

    // Acumular tiempo en sección
    if (event.durationMs) {
      profile.timePerSection[event.section] = (profile.timePerSection[event.section] || 0) + event.durationMs;
    }

    // Contar interacciones
    if (event.action === 'click') {
      profile.clicksCount++;
    } else if (event.action === 'form_submit') {
      profile.formInteractions++;
    } else if (event.action === 'scroll') {
      profile.scrollDepth = Math.max(profile.scrollDepth, event.metadata?.scrollDepth as number || 0);
    }

    // Recalcular factores de conversión
    profile.conversionFactors = this.calculateConversionFactors(profile);
  }

  private calculateSegmentFactors(profile: SessionProfile): Record<string, number> {
    const totalTime = Object.values(profile.timePerSection).reduce((a, b) => a + b, 0);
    const sectionsCount = profile.sectionsVisited.length;
    const interactionRate = totalTime > 0 ? (profile.clicksCount + profile.formInteractions) / (totalTime / 1000) : 0;

    return {
      totalTime,
      sectionsCount,
      interactionRate,
      scrollDepth: profile.scrollDepth,
      familySignals: profile.sectionsVisited.filter(s => s.includes('family') || s.includes('menor')).length,
      enterpriseSignals: profile.sectionsVisited.filter(s => s.includes('enterprise') || s.includes('business')).length,
      schoolSignals: profile.sectionsVisited.filter(s => s.includes('school') || s.includes('education')).length,
    };
  }

  private applySegmentModel(factors: Record<string, number>): {
    segment: Segment,
    confidence: number,
  } {
    // Modelo simplificado - en producción usar ML real
    // Inicializar scores para todos los segmentos
    const scores: Record<Segment, number> = {
      families: (factors.familySignals ?? 0) * 0.7 + ((factors.interactionRate ?? 0) > 0.5 ? 0.3 : 0),
      enterprise: (factors.enterpriseSignals ?? 0) * 0.7 + ((factors.interactionRate ?? 0) > 0.3 ? 0.3 : 0),
      schools: (factors.schoolSignals ?? 0) * 0.7 + ((factors.interactionRate ?? 0) > 0.4 ? 0.3 : 0),
      government: 0, // Por ahora 0, se calcularía con signals específicos
      healthcare: 0,
      casino: 0,
      retail: 0,
      office: 0,
      'video-studio': 0,
      'tech-startups': 0,
      web3: 0,
      esg: 0,
    };

    const maxScore = Math.max(...Object.values(scores));
    const segment = Object.keys(scores).reduce((a, b) => scores[a as Segment] > scores[b as Segment] ? a : b) as Segment;

    return {
      segment,
      confidence: maxScore,
    };
  }

  private calculateConversionFactors(profile: SessionProfile): SessionProfile['conversionFactors'] {
    const totalTime = Object.values(profile.timePerSection).reduce((a, b) => a + b, 0);
    const sectionsCount = profile.sectionsVisited.length;
    const interactionRate = totalTime > 0 ? (profile.clicksCount + profile.formInteractions) / (totalTime / 1000) : 0;

    return {
      timeOnPage: Math.min(totalTime / 60000, 1), // Normalizado a 0-1 (60 minutos = 1)
      sectionEngagement: Math.min(sectionsCount / 10, 1), // 10 secciones = 1
      scrollDepth: profile.scrollDepth / 100,
      interactionRate: Math.min(interactionRate / 10, 1), // 10 interacciones/min = 1
    };
  }

  private applyConversionModel(factors: SessionProfile['conversionFactors']): {
    action: 'signup' | 'trial' | 'contact_sales' | 'abandon',
    confidence: number,
    timeToAction: number,
    intervention?: string,
  } {
    const score = (factors.timeOnPage * 0.3) + 
                   (factors.sectionEngagement * 0.3) + 
                   (factors.scrollDepth * 0.2) + 
                   (factors.interactionRate * 0.2);

    if (score > 0.7) {
      return {
        action: 'signup',
        confidence: score,
        timeToAction: 60, // 1 minuto estimado
      };
    } else if (score > 0.5) {
      return {
        action: 'trial',
        confidence: score,
        timeToAction: 300, // 5 minutos estimado
        intervention: 'Highlight trial benefits',
      };
    } else if (score > 0.3) {
      return {
        action: 'contact_sales',
        confidence: score,
        timeToAction: 600, // 10 minutos estimado
        intervention: 'Show demo request CTA',
      };
    } else {
      return {
        action: 'abandon',
        confidence: 1 - score,
        timeToAction: 0,
        intervention: 'Show exit intent modal',
      };
    }
  }

  private async persistEvent(event: NavigationEvent): Promise<void> {
    const segment = (event.metadata?.segment as string) || null;

    await pool.query(
      `INSERT INTO landing_navigation_events
       (session_id, user_id, section, action, duration_ms, metadata, segment, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        event.sessionId,
        event.userId || null,
        event.section,
        event.action,
        event.durationMs || null,
        JSON.stringify(event.metadata || {}),
        segment,
      ]
    );

    // Rollup por sesión: upsert en landing_sessions para métricas agregadas.
    // Best-effort: si falla, el evento ya quedó persistido arriba.
    try {
      await pool.query(
        `INSERT INTO landing_sessions
           (session_id, user_id, started_at, last_activity, predicted_segment,
            scroll_depth, clicks_count, sections_visited)
         VALUES ($1, $2, NOW(), NOW(), $3,
                 COALESCE(($4::jsonb->>'scroll_depth')::float, 0),
                 CASE WHEN $5 = 'click' THEN 1 ELSE 0 END,
                 ARRAY[$6]::text[])
         ON CONFLICT (session_id) DO UPDATE SET
           last_activity = NOW(),
           user_id = COALESCE(EXCLUDED.user_id, landing_sessions.user_id),
           predicted_segment = CASE WHEN EXCLUDED.predicted_segment <> 'unknown'
                                    THEN EXCLUDED.predicted_segment
                                    ELSE landing_sessions.predicted_segment END,
           scroll_depth = GREATEST(landing_sessions.scroll_depth, EXCLUDED.scroll_depth),
           clicks_count = landing_sessions.clicks_count + EXCLUDED.clicks_count,
           sections_visited = CASE
             WHEN $6 = ANY(landing_sessions.sections_visited) THEN landing_sessions.sections_visited
             ELSE array_append(landing_sessions.sections_visited, $6)
           END`,
        [
          event.sessionId,
          event.userId || null,
          (event.metadata?.segment as string) || 'unknown',
          JSON.stringify(event.metadata || {}),
          event.action,
          event.section,
        ]
      );
    } catch (rollupError) {
      logger.warn('[LandingIntelligence] Session rollup failed (event persisted)', {
        error: rollupError,
      });
    }
  }

  private async updateUserSegment(userId: string, profile: SessionProfile): Promise<void> {
    const query = `
      UPDATE user_segmentation
      SET predicted_segment = $1,
          segment_confidence = $2,
          last_updated = NOW()
      WHERE user_id = $3
    `;

    await pool.query(query, [profile.predictedSegment, profile.segmentConfidence, userId]);
  }

  /**
   * Limpiar sesiones expiradas
   */
  async cleanupExpiredSessions(): Promise<number> {
    const now = Date.now();
    let cleaned = 0;

    for (const [sessionId, profile] of this.sessionProfiles.entries()) {
      if (now - profile.lastActivity.getTime() > this.SESSION_TIMEOUT_MS) {
        this.sessionProfiles.delete(sessionId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.info(`[LandingIntelligence] Cleaned up ${cleaned} expired sessions`);
    }

    return cleaned;
  }
}

export const landingIntelligenceService = new LandingIntelligenceService();
