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
   * Obtener insights de segmentación
   */
  async getSegmentInsights(segment: Segment): Promise<{
    conversionRate: number;
    avgTimeToConversion: number;
    topPaths: string[][];
    abandonmentPoints: string[];
  }> {
    try {
      const query = `
        SELECT 
          COUNT(*) FILTER (action = 'signup') as conversions,
          AVG(EXTRACT(EPOCH FROM (last_activity - started_at))/60) as avg_time_minutes
        FROM landing_sessions
        WHERE predicted_segment = $1
        GROUP BY predicted_segment;
      `;

      const result = await pool.query(query, [segment]);
      
      if (result.rows.length === 0) {
        return {
          conversionRate: 0,
          avgTimeToConversion: 0,
          topPaths: [],
          abandonmentPoints: [],
        };
      }

      const row = result.rows[0];
      
      return {
        conversionRate: row.conversions > 0 ? (row.avg_time_minutes || 0) : 0,
        avgTimeToConversion: row.avg_time_minutes || 0,
        topPaths: [], // TODO: Implementar path analysis
        abandonmentPoints: [], // TODO: Implementar abandonment analysis
      };
    } catch (error) {
      logger.error('[LandingIntelligence] Failed to get segment insights', { error });
      throw error;
    }
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // PRIVATE METHODS
  // ═════════════════════════════════════════════════════════════════════════════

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
    const query = `
      INSERT INTO landing_navigation_events 
      (session_id, user_id, section, action, duration_ms, metadata, timestamp)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
    `;

    await pool.query(query, [
      event.sessionId,
      event.userId || null,
      event.section,
      event.action,
      event.durationMs || null,
      JSON.stringify(event.metadata || {}),
    ]);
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
