'use client';

import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';

/**
 * Landing metrics from Rust sidecar (real-time data contract)
 */
export interface LandingMetrics {
  co2_kg: number;           // CO₂ evitado en kg
  families: number;         // Familias activas
  hours_off: number;        // Horas desconectadas acumuladas
  brotes: number;           // Brotes generados por menores
  timestamp: string;        // ISO timestamp del dato
}

/**
 * Gamification preview data
 */
export interface GamificationPreview {
  current_xp: number;
  current_level: number;
  streak_days: number;
  habits_completed_today: number;
  potential_co2_savings: number; // kg CO₂ mensual estimado para visitante
}

/**
 * Hook para conectar landing al Rust sidecar vía HTTP polling
 * 
 * Obtiene métricas en tiempo real del sistema:
 * - Contadores de impacto (CO₂, familias, horas, brotes)
 * - Vista previa de gamificación (XP, levels, streaks)
 * 
 * Si HTTP falla, conserva el estado vacío para no presentar métricas ficticias.
 */
export function useLandingMetrics() {
  const [metrics, setMetrics] = useState<LandingMetrics | null>(null);
  const [gamification, setGamification] = useState<GamificationPreview | null>(null);
  const [isRealTime, setIsRealTime] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const configuredSidecarUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL;
  const API_URL = configuredSidecarUrl ? `${configuredSidecarUrl}/api/landing` : null;

  /**
   * Fetch metrics from Rust sidecar
   */
  const fetchMetrics = useCallback(async () => {
    if (!API_URL) {
      setMetrics(null);
      setIsRealTime(false);
      setConnectionError('Métricas no disponibles');
      return;
    }

    try {
      const response = await axios.get(`${API_URL}/metrics`, {
        timeout: 3000,
      });
      setMetrics(response.data);
      setIsRealTime(true);
      setConnectionError(null);
    } catch (error) {
      console.warn('[useLandingMetrics] Sidecar unavailable; metrics unavailable');
      setMetrics(null);
      setIsRealTime(false);
      setConnectionError('Métricas no disponibles');
    }
  }, [API_URL]);

  /**
   * Fetch gamification preview from Rust sidecar
   */
  const fetchGamification = useCallback(async () => {
    if (!API_URL) {
      setGamification(null);
      return;
    }

    try {
      const response = await axios.post(`${API_URL}/gamification`, {
        family_size: 4,
        region: 'latam',
      }, {
        timeout: 3000,
      });
      setGamification(response.data);
    } catch (error) {
      console.warn('[useLandingMetrics] Sidecar unavailable; gamification unavailable');
      setGamification(null);
    }
  }, [API_URL]);

  /**
   * Calcular potencial de ahorro de CO₂ para visitante
   */
  const calculatePotentialSavings = useCallback(() => {
    const avgScreenHoursPerDay = 2;
    const familySize = 4;
    const hoursPerMonth = avgScreenHoursPerDay * 30 * familySize;
    const kwhPerHour = 0.005;
    const co2PerKwh = 0.28;
    
    const potentialKg = hoursPerMonth * kwhPerHour * co2PerKwh;
    return potentialKg;
  }, []);

  /**
   * Solicitar vista previa de gamificación
   */
  const requestGamificationPreview = useCallback(() => {
    fetchGamification();
  }, [fetchGamification]);

  // Fetch initial data and set up polling
  useEffect(() => {
    fetchMetrics();
    fetchGamification();

    // Poll every 5 seconds for real-time updates
    const interval = setInterval(() => {
      fetchMetrics();
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchMetrics, fetchGamification]);

  return {
    metrics,
    gamification,
    isRealTime,
    connectionStatus: isRealTime ? 'connected' : 'disconnected',
    connectionError,
    requestGamificationPreview,
  };
}