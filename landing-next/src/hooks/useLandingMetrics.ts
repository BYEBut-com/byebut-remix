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
 * Fallback: Si HTTP falla, usa simulación local
 */
export function useLandingMetrics() {
  const [metrics, setMetrics] = useState<LandingMetrics | null>(null);
  const [gamification, setGamification] = useState<GamificationPreview | null>(null);
  const [isRealTime, setIsRealTime] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';
  const API_URL = `${RUST_SIDECAR_URL}/api/landing`;

  /**
   * Fetch metrics from Rust sidecar
   */
  const fetchMetrics = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/metrics`, {
        timeout: 3000,
      });
      setMetrics(response.data);
      setIsRealTime(true);
      setConnectionError(null);
    } catch (error) {
      console.error('[useLandingMetrics] Failed to fetch metrics:', error);
      // Fallback to estimated data
      const now = Date.now();
      setMetrics({
        co2_kg: 18420 + (now % 1000) / 100,
        families: 2418,
        hours_off: 341200 + Math.floor((now % 10000) / 10),
        brotes: 89600 + Math.floor((now % 5000) / 5),
        timestamp: new Date().toISOString(),
      });
      setConnectionError('Usando datos estimados (servidor no disponible)');
    }
  }, [API_URL]);

  /**
   * Fetch gamification preview from Rust sidecar
   */
  const fetchGamification = useCallback(async () => {
    try {
      const response = await axios.post(`${API_URL}/gamification`, {
        family_size: 4,
        region: 'latam',
      }, {
        timeout: 3000,
      });
      setGamification(response.data);
    } catch (error) {
      console.error('[useLandingMetrics] Failed to fetch gamification:', error);
      // Fallback to estimated data
      setGamification({
        current_xp: 1250,
        current_level: 3,
        streak_days: 7,
        habits_completed_today: 3,
        potential_co2_savings: 0.34,
      });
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