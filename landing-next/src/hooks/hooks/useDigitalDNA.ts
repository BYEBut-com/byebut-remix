/**
 * useDigitalDNA - Hook para análisis de Digital DNA Wellness
 * 
 * Analiza 5 segmentos de wellness digital único para cada usuario:
 * 1. Patrones de consumo
 * 2. Respuesta a estímulos
 * 3. Ciclos circadianos digitales
 * 4. Relación con dispositivos
 * 5. Resiliencia digital
 */

import { useState, useEffect, useCallback } from 'react';

interface DigitalDNAProfile {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  
  // Segmento 1: Patrones de Consumo
  consumptionPatterns: {
    screenTimeByCategory: Record<string, number>;
    bingeWatchingRisk: number; // 0-1
    appSwitchingFrequency: number;
    notificationResponseTime: number;
    peakUsageHours: number[];
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
  };
  
  // Segmento 2: Respuesta a Estímulos
  stimulusResponse: {
    complianceWithLimits: number; // 0-1
    workaroundAttempts: number;
    interventionResponse: number; // 0-1
    compulsiveUseCycles: number;
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
  };
  
  // Segmento 3: Ciclos Circadianos Digitales
  digitalCircadian: {
    peakUsageTime: string;
    lateNightUsage: number; // horas después de 10pm
    curfewCompliance: number; // 0-1
    sleepDisruption: number; // 0-1
    disrupted: boolean;
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
  };
  
  // Segmento 4: Relación con Dispositivos
  deviceRelationship: {
    attachmentLevel: number; // 0-1
    separationAnxiety: number; // 0-1
    deviceDiversity: number;
    preferredPlatforms: string[];
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
  };
  
  // Segmento 5: Resiliencia Digital
  digitalResilience: {
    selfRegulationAbility: number; // 0-1
    stressResponse: number; // 0-1
    recoveryPatterns: number; // 0-1
    copingMechanisms: string[];
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
  };
  
  // Wellness Score global
  overallWellnessScore: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  vulnerabilities: Vulnerability[];
  recommendations: Recommendation[];
}

interface Vulnerability {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  probability: number;
  segment: string;
  description: string;
}

interface Recommendation {
  type: 'intervention' | 'monitoring' | 'education' | 'lifestyle';
  urgency: 'immediate' | 'this_week' | 'this_month' | 'ongoing';
  action: string;
  reason: string;
  expectedImpact: string;
}

interface UseDigitalDNAResult {
  profile: DigitalDNAProfile | null;
  loading: boolean;
  error: string | null;
  
  // Acciones
  analyzeDNA: (userId: string) => Promise<void>;
  generateRecommendations: (profile: DigitalDNAProfile) => Recommendation[];
  trackEvolution: (userId: string) => Promise<DigitalDNAProfile[]>;
  refresh: () => Promise<void>;
}

export function useDigitalDNA(userId?: string): UseDigitalDNAResult {
  const [profile, setProfile] = useState<DigitalDNAProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Analizar Digital DNA del usuario
  const analyzeDNA = useCallback(async (uid: string) => {
    setLoading(true);
    setError(null);
    
    try {
      // En producción, esto llamaría al backend
      // Por ahora, simulamos el análisis
      const response = await fetch(`/api/digital-dna/analyze/${uid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      
      if (response.ok) {
        const data = await response.json();
        setProfile(data.profile);
      } else {
        // Fallback: análisis local si backend no está disponible
        const localProfile = await analyzeDigitalDNALocal(uid);
        setProfile(localProfile);
      }
    } catch (err) {
      // Fallback a análisis local
      const localProfile = await analyzeDigitalDNALocal(uid);
      setProfile(localProfile);
    } finally {
      setLoading(false);
    }
  }, []);

  // Análisis local (fallback)
  const analyzeDigitalDNALocal = async (uid: string): Promise<DigitalDNAProfile> => {
    // Simular análisis de datos de uso
    // En producción, esto vendría de datos reales
    
    return {
      id: `dna_${uid}_${Date.now()}`,
      userId: uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      
      consumptionPatterns: {
        screenTimeByCategory: {
          entertainment: 4.5,
          social: 2.3,
          education: 1.2,
          productivity: 0.8,
        },
        bingeWatchingRisk: 0.85,
        appSwitchingFrequency: 15, // por hora
        notificationResponseTime: 30, // segundos
        peakUsageHours: [19, 20, 21],
        overallRisk: 'high',
      },
      
      stimulusResponse: {
        complianceWithLimits: 0.65,
        workaroundAttempts: 3,
        interventionResponse: 0.72,
        compulsiveUseCycles: 2,
        overallRisk: 'medium',
      },
      
      digitalCircadian: {
        peakUsageTime: '21:00',
        lateNightUsage: 2.5,
        curfewCompliance: 0.58,
        sleepDisruption: 0.72,
        disrupted: true,
        overallRisk: 'high',
      },
      
      deviceRelationship: {
        attachmentLevel: 0.88,
        separationAnxiety: 0.65,
        deviceDiversity: 3,
        preferredPlatforms: ['mobile', 'tablet'],
        overallRisk: 'high',
      },
      
      digitalResilience: {
        selfRegulationAbility: 0.45,
        stressResponse: 0.52,
        recoveryPatterns: 0.38,
        copingMechanisms: ['gaming', 'social_media'],
        overallRisk: 'high',
      },
      
      overallWellnessScore: 42,
      riskLevel: 'high',
      vulnerabilities: [
        {
          type: 'binge_watching',
          severity: 'high',
          probability: 0.85,
          segment: 'consumptionPatterns',
          description: 'Alto riesgo de binge-watching con patrones compulsivos',
        },
        {
          type: 'sleep_disruption',
          severity: 'high',
          probability: 0.72,
          segment: 'digitalCircadian',
          description: 'Ciclos circadianos digitales disruptos afectando sueño',
        },
        {
          type: 'low_self_regulation',
          severity: 'medium',
          probability: 0.55,
          segment: 'digitalResilience',
          description: 'Capacidad de autorregulación digital reducida',
        },
      ],
      recommendations: [
        {
          type: 'intervention',
          urgency: 'immediate',
          action: 'Implementar límites de pantalla más estrictos',
          reason: 'Binge-watching risk alto (85%) requiere intervención inmediata',
          expectedImpact: 'Reducción de 30-40% en binge-watching patterns',
        },
        {
          type: 'lifestyle',
          urgency: 'this_week',
          action: 'Establecer "digital sunset" 1 hora antes de dormir',
          reason: 'Sleep disruption alto (72%) requiere normalización de ciclos',
          expectedImpact: 'Mejora de 25-35% en calidad de sueño',
        },
        {
          type: 'education',
          urgency: 'this_month',
          action: 'Enseñar técnicas de autorregulación digital',
          reason: 'Low self-regulation (45%) requiere educación continua',
          expectedImpact: 'Mejora de 20-30% en capacidad de autorregulación',
        },
      ],
    };
  };

  // Generar recomendaciones personalizadas
  const generateRecommendations = useCallback((prof: DigitalDNAProfile): Recommendation[] => {
    const recommendations: Recommendation[] = [];
    
    // Basado en riesgo de binge-watching
    if (prof.consumptionPatterns.bingeWatchingRisk > 0.7) {
      recommendations.push({
        type: 'intervention',
        urgency: prof.consumptionPatterns.bingeWatchingRisk > 0.85 ? 'immediate' : 'this_week',
        action: 'Implementar límites de sesión con pausas obligatorias',
        reason: `Binge-watching risk alto (${Math.round(prof.consumptionPatterns.bingeWatchingRisk * 100)}%)`,
        expectedImpact: 'Reducción de 30-50% en binge-watching',
      });
    }
    
    // Basado en disruptión de sueño
    if (prof.digitalCircadian.disrupted) {
      recommendations.push({
        type: 'lifestyle',
        urgency: 'this_week',
        action: 'Establecer curfew digital 1 hora antes de dormir',
        reason: 'Ciclos circadianos disruptos afectando calidad de sueño',
        expectedImpact: 'Mejora de 25-40% en sueño',
      });
    }
    
    // Basado en baja autorregulación
    if (prof.digitalResilience.selfRegulationAbility < 0.5) {
      recommendations.push({
        type: 'education',
        urgency: 'this_month',
        action: 'Implementar programa de autorregulación digital',
        reason: `Self-regulation ability baja (${Math.round(prof.digitalResilience.selfRegulationAbility * 100)}%)`,
        expectedImpact: 'Mejora de 20-35% en autorregulación',
      });
    }
    
    // Basado en attachment alto
    if (prof.deviceRelationship.attachmentLevel > 0.8) {
      recommendations.push({
        type: 'lifestyle',
        urgency: 'this_month',
        action: 'Introducir "digital detox" periods',
        reason: `Device attachment alto (${Math.round(prof.deviceRelationship.attachmentLevel * 100)}%)`,
        expectedImpact: 'Reducción de 20-30% en attachment',
      });
    }
    
    return recommendations;
  }, []);

  // Track evolución del perfil
  const trackEvolution = useCallback(async (uid: string): Promise<DigitalDNAProfile[]> => {
    try {
      const response = await fetch(`/api/digital-dna/evolution/${uid}`);
      if (response.ok) {
        const data = await response.json();
        return data.profiles;
      }
      return [];
    } catch (err) {
      console.error('Error tracking evolution:', err);
      return [];
    }
  }, []);

  const refresh = useCallback(async () => {
    if (userId) {
      await analyzeDNA(userId);
    }
  }, [userId, analyzeDNA]);

  // Analizar al montar si hay userId
  useEffect(() => {
    if (userId) {
      analyzeDNA(userId);
    }
  }, [userId, analyzeDNA]);

  return {
    profile,
    loading,
    error,
    analyzeDNA,
    generateRecommendations,
    trackEvolution,
    refresh,
  };
}